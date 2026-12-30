package be.clinitrak.exchange.tenant;

import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.module.TenantModuleDirectory;
import be.clinitrak.exchange.module.TenantModuleDirectory.TenantInfo;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Résolution du tenant d'une requête vers son identifiant canonique (UUID), clé de rattachement de toutes les données
 * d'exchange-service et clé sous laquelle l'API interne (jeton interne) et {@code custom-values} les interrogent.
 *
 * <p>Un utilisateur externe n'a pas de tenant dans son jeton (ADR-002) : il désigne son établissement par le slug de
 * {@code X-Tenant-ID}, qui est donc résolu ici dans l'annuaire d'auth-service. Il n'y a <b>jamais</b> de repli sur le
 * slug : tenant absent = 400, inconnu = 404, annuaire indisponible = 503.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class ExchangeTenants {

    private final TenantModuleDirectory directory;

    /**
     * Résout le tenant désigné par un appelant <b>externe</b> (slug ou UUID fourni par le client : toujours vérifié
     * dans l'annuaire).
     *
     * @param key valeur de {@code X-Tenant-ID} (ou sous-domaine)
     * @return identifiant canonique et identifiants acceptés
     * @throws ExchangeException 400 si absent, 404 si inconnu, 503 si l'annuaire est indisponible
     */
    public TenantScope external(String key) {
        return scopeOf(lookup(key));
    }

    /**
     * Résout le tenant d'une requête <b>interne</b>. Un UUID vient du jeton interne signé : il est repris tel quel (sans
     * appel réseau obligatoire) ; le slug éventuel est ajouté s'il est connu, sans jamais faire échouer l'appel. Une valeur
     * qui n'est pas un UUID est résolue comme pour un externe.
     *
     * @param key tenant du {@code TenantContext}
     * @return identifiant canonique et identifiants acceptés
     * @throws ExchangeException 400 si absent, 404 si un slug est inconnu, 503 si un slug ne peut pas être résolu
     */
    public TenantScope internal(String key) {
        UUID uuid = parse(key);
        if (uuid == null) {
            return external(key);
        }
        String canonical = uuid.toString();
        Set<String> accepted = new LinkedHashSet<>();
        accepted.add(canonical);
        try {
            directory.infoOf(canonical).ifPresent(t -> addSlug(accepted, t));
        } catch (IllegalStateException e) {
            log.warn("Annuaire indisponible : lecture limitée à l'UUID du tenant ({})", e.getMessage());
        }
        return new TenantScope(canonical, List.copyOf(accepted));
    }

    private TenantInfo lookup(String key) {
        if (key == null || key.isBlank()) {
            throw new ExchangeException("Tenant non identifié (en-tête X-Tenant-ID requis)", HttpStatus.BAD_REQUEST);
        }
        Optional<TenantInfo> info;
        try {
            info = directory.infoOf(key);
        } catch (IllegalStateException e) {
            log.error("Résolution du tenant impossible : {}", e.getMessage());
            throw new ExchangeException("Annuaire des établissements indisponible", HttpStatus.SERVICE_UNAVAILABLE);
        }
        return info.orElseThrow(() -> new ExchangeException("Établissement inconnu", HttpStatus.NOT_FOUND));
    }

    private static TenantScope scopeOf(TenantInfo tenant) {
        String canonical = tenant.id().toString();
        Set<String> accepted = new LinkedHashSet<>();
        accepted.add(canonical);
        addSlug(accepted, tenant);
        return new TenantScope(canonical, List.copyOf(accepted));
    }

    private static void addSlug(Set<String> accepted, TenantInfo tenant) {
        if (tenant.slug() != null && !tenant.slug().isBlank()) {
            accepted.add(tenant.slug());
            accepted.add(tenant.slug().toLowerCase());
        }
    }

    private static UUID parse(String key) {
        if (key == null || key.isBlank()) {
            return null;
        }
        try {
            return UUID.fromString(key.trim());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
