package be.clinitrak.auth.bootstrap;

import be.clinitrak.auth.domain.entity.Role;
import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.domain.repository.RoleRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.domain.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Set;

/**
 * Crée le premier SUPER_ADMIN au démarrage, sans endpoint public.
 *
 * <p>Actif uniquement si {@code clinitrak.bootstrap.admin-email} et {@code admin-password} sont fournis
 * <em>et</em> qu'aucun utilisateur {@code ROLE_SUPER_ADMIN} n'existe : l'opération est donc idempotente.
 * Le mot de passe n'est jamais journalisé.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class BootstrapAdminRunner implements ApplicationRunner {

    static final String ROLE_SUPER_ADMIN = "ROLE_SUPER_ADMIN";
    static final int MIN_PASSWORD_LENGTH = 8;

    private final BootstrapProperties properties;
    private final UserRepository userRepository;
    private final TenantRepository tenantRepository;
    private final RoleRepository roleRepository;
    private final PasswordEncoder passwordEncoder;

    /**
     * Crée le SUPER_ADMIN initial si nécessaire.
     *
     * @param args arguments de l'application (ignorés)
     * @throws IllegalStateException si le tenant d'accueil est ambigu/introuvable ou le mot de passe trop court
     */
    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!properties.enabled()) {
            return;
        }
        if (userRepository.existsByRoleName(ROLE_SUPER_ADMIN)) {
            log.debug("Amorçage ignoré : un SUPER_ADMIN existe déjà");
            return;
        }
        if (properties.adminPassword().length() < MIN_PASSWORD_LENGTH) {
            throw new IllegalStateException("clinitrak.bootstrap.admin-password : "
                + MIN_PASSWORD_LENGTH + " caractères minimum");
        }
        Tenant tenant = resolveTenant();
        Role role = roleRepository.findByNameAndTenantId(ROLE_SUPER_ADMIN, null)
            .orElseThrow(() -> new IllegalStateException("Rôle " + ROLE_SUPER_ADMIN + " absent (migrations non appliquées ?)"));
        String email = properties.adminEmail().trim().toLowerCase();
        User admin = User.builder()
            .email(email)
            .passwordHash(passwordEncoder.encode(properties.adminPassword()))
            .firstName("Super")
            .lastName("Admin")
            .tenantId(tenant.getId())
            .roles(Set.of(role))
            .enabled(true)
            .build();
        userRepository.save(admin);
        log.info("SUPER_ADMIN initial créé (amorçage) dans le tenant '{}'", tenant.getSlug());
    }

    private Tenant resolveTenant() {
        String slug = properties.tenantSlug() == null ? "" : properties.tenantSlug().trim().toLowerCase();
        if (!slug.isEmpty()) {
            return tenantRepository.findBySlugAndActiveTrue(slug).orElseThrow(() -> new IllegalStateException(
                "Amorçage : tenant '" + slug + "' (clinitrak.bootstrap.tenant-slug) introuvable ou inactif"));
        }
        List<Tenant> tenants = tenantRepository.findAll();
        if (tenants.size() != 1) {
            throw new IllegalStateException("Amorçage : " + tenants.size() + " tenants présents ; "
                + "renseigner clinitrak.bootstrap.tenant-slug (CLINITRAK_BOOTSTRAP_TENANT_SLUG)");
        }
        return tenants.get(0);
    }
}
