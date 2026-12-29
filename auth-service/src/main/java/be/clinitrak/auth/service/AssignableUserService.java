package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.Role;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.domain.repository.UserRepository;
import be.clinitrak.auth.dto.AssignableUserResponse;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;
import java.util.UUID;

/**
 * Liste des utilisateurs actifs d'un tenant que l'on peut désigner comme propriétaire d'un dossier. Lecture seule, bornée,
 * et strictement limitée au tenant fourni par l'appelant (celui de son jeton).
 */
@Service
@RequiredArgsConstructor
public class AssignableUserService {

    /** Nombre maximal d'utilisateurs renvoyés. */
    public static final int LIMIT = 200;

    private static final String ROLE_PREFIX = "ROLE_";

    private final UserRepository userRepository;

    /**
     * @param tenantId tenant courant
     * @param role     rôle recherché, avec ou sans préfixe {@code ROLE_} (ex. {@code CTC_COORDINATOR}) ; null ou vide pour tous
     * @return au plus {@value #LIMIT} utilisateurs actifs, triés par nom
     */
    @Transactional(readOnly = true)
    public List<AssignableUserResponse> list(UUID tenantId, String role) {
        String wanted = normalize(role);
        return userRepository.findActiveByTenant(tenantId, wanted, PageRequest.of(0, LIMIT)).stream()
            .map(u -> new AssignableUserResponse(u.getId(), displayName(u), wanted != null ? wanted : firstRole(u)))
            .toList();
    }

    private static String normalize(String role) {
        if (role == null || role.isBlank()) {
            return null;
        }
        String r = role.trim().toUpperCase();
        return r.startsWith(ROLE_PREFIX) ? r : ROLE_PREFIX + r;
    }

    private static String displayName(User u) {
        return (u.getFirstName() + " " + u.getLastName()).trim();
    }

    private static String firstRole(User u) {
        return u.getRoles().stream().map(Role::getName).min(Comparator.naturalOrder()).orElse(null);
    }
}
