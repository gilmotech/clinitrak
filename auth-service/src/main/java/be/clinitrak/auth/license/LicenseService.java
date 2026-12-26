package be.clinitrak.auth.license;

import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.security.PublicKey;
import java.time.Clock;
import java.time.LocalDate;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

/**
 * Détient la licence courante (mode ON_PREMISE), la charge depuis le fichier configuré et en calcule l'état.
 *
 * <p>Cycle : {@code validUntil} (ACTIVE, inclus) → {@code graceDays} (GRACE : fonctionnement normal) →
 * {@code readOnlyDays} (READ_ONLY : plus aucune écriture, les données restent consultables et exportables)
 * → EXPIRED.
 */
@Slf4j
@Service
public class LicenseService {

    private final DeploymentProperties properties;
    private final Clock clock;
    private final AtomicReference<License> current = new AtomicReference<>();

    /**
     * Charge la licence du fichier si le mode est ON_PREMISE et que le fichier existe.
     *
     * @param properties propriétés de déploiement
     * @param clock      horloge applicative
     */
    public LicenseService(DeploymentProperties properties, Clock clock) {
        this.properties = properties;
        this.clock = clock;
        if (properties.onPremise()) {
            loadFromFile();
        }
    }

    /** @return la licence courante, si chargée */
    public Optional<License> current() {
        return Optional.ofNullable(current.get());
    }

    /** @return l'état de la licence aujourd'hui */
    public LicenseState state() {
        return stateOn(LocalDate.now(clock));
    }

    /**
     * @param today date de référence
     * @return l'état de la licence à cette date
     */
    public LicenseState stateOn(LocalDate today) {
        License l = current.get();
        if (l == null) {
            return LicenseState.MISSING;
        }
        if (today.isBefore(l.validFrom())) {
            return LicenseState.NOT_STARTED;
        }
        if (!today.isAfter(l.validUntil())) {
            return LicenseState.ACTIVE;
        }
        if (!today.isAfter(l.validUntil().plusDays(properties.graceDays()))) {
            return LicenseState.GRACE;
        }
        if (!today.isAfter(l.validUntil().plusDays((long) properties.graceDays() + properties.readOnlyDays()))) {
            return LicenseState.READ_ONLY;
        }
        return LicenseState.EXPIRED;
    }

    /** @return true si les écritures doivent être refusées (période de lecture seule, mode ON_PREMISE) */
    public boolean isReadOnly() {
        return properties.onPremise() && state() == LicenseState.READ_ONLY;
    }

    /**
     * Dernier jour où un module de la licence reste effectif : fin propre au module, sinon fin de licence
     * prolongée de la grâce et de la lecture seule.
     *
     * @param license licence
     * @param module  module
     * @return dernier jour effectif
     */
    public LocalDate lastEffectiveDay(License license, License.Module module) {
        return module.validUntil() != null
            ? module.validUntil()
            : license.validUntil().plusDays((long) properties.graceDays() + properties.readOnlyDays());
    }

    /**
     * Vérifie, installe et persiste une nouvelle licence.
     *
     * @param jws licence (JWS compact)
     * @return la licence installée
     * @throws InvalidLicenseException si elle est invalide, ou concerne un autre tenant que la licence en place
     */
    public License importLicense(String jws) {
        PublicKey key = LicenseVerifier.parsePublicKey(properties.publicKey());
        License license = LicenseVerifier.verify(jws, key);
        License previous = current.get();
        if (previous != null && !previous.tenantSlug().equals(license.tenantSlug())) {
            throw new InvalidLicenseException("La licence concerne le tenant '" + license.tenantSlug()
                + "' alors que l'installation est liée à '" + previous.tenantSlug() + "'");
        }
        writeAtomically(jws.trim());
        current.set(license);
        log.info("Licence {} installée pour {} (valide jusqu'au {})",
            license.licenseId(), license.customer(), license.validUntil());
        return license;
    }

    private void loadFromFile() {
        Path path = Path.of(properties.licenseFile());
        if (!Files.exists(path)) {
            log.warn("Aucun fichier de licence : {}", path.toAbsolutePath());
            return;
        }
        try {
            String jws = Files.readString(path, StandardCharsets.UTF_8);
            current.set(LicenseVerifier.verify(jws, LicenseVerifier.parsePublicKey(properties.publicKey())));
            log.info("Licence chargée : {}", current.get().licenseId());
        } catch (IOException | InvalidLicenseException e) {
            log.error("Licence {} refusée : {}", path.toAbsolutePath(), e.getMessage());
        }
    }

    private void writeAtomically(String jws) {
        Path path = Path.of(properties.licenseFile());
        try {
            if (path.getParent() != null) {
                Files.createDirectories(path.getParent());
            }
            Path tmp = path.resolveSibling(path.getFileName() + ".tmp");
            Files.writeString(tmp, jws, StandardCharsets.UTF_8);
            Files.move(tmp, path, StandardCopyOption.REPLACE_EXISTING);
        } catch (IOException e) {
            throw new InvalidLicenseException("Impossible d'enregistrer la licence : " + e.getMessage(), e);
        }
    }
}
