package be.clinitrak.billing.service;

import be.clinitrak.billing.domain.InvoiceOrigin;
import be.clinitrak.billing.exception.BillingException;
import org.springframework.http.HttpStatus;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.Set;

/**
 * Profil de l'appelant. Les rôles <b>financiers</b> (CTC_COFI, CTC_PM, CTC_MANAGER, CTC_COORDINATOR, ADMIN_TENANT, SUPER_ADMIN, et le service batch pour la
 * génération d'échéances) voient et gèrent tout. Les rôles <b>pharmacie</b> et <b>comité d'éthique</b> sont <i>restreints</i> :
 * ils ne créent, voient, modifient et suppriment que leurs propres brouillons (et suivent leur statut) ; l'émission, le
 * paiement, l'annulation, les notes de crédit, le PDF, l'export et les paramètres restent financiers. Un appelant restreint qui
 * cumulerait pharmacie et éthique est rattaché à la pharmacie. Sans authentification (appels internes, tests) : non restreint ;
 * l'API exige toujours une authentification.
 */
public final class Caller {

    private static final Set<String> FINANCIAL = Set.of("ROLE_CTC_COFI", "ROLE_CTC_PM", "ROLE_CTC_MANAGER", "ROLE_CTC_COORDINATOR", "ROLE_ADMIN_TENANT", "ROLE_SUPER_ADMIN",
        "ROLE_SERVICE_BATCH");

    private Caller() {
    }

    /** @return l'origine imposée à un appelant restreint, ou null s'il n'est pas restreint */
    public static InvoiceOrigin restrictedOrigin() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated()) {
            return null;
        }
        Set<String> roles = new java.util.HashSet<>();
        for (GrantedAuthority a : auth.getAuthorities()) {
            roles.add(a.getAuthority());
        }
        if (roles.stream().anyMatch(FINANCIAL::contains)) {
            return null;
        }
        if (roles.contains("ROLE_PHARMACIST")) {
            return InvoiceOrigin.PHARMACY;
        }
        if (roles.contains("ROLE_CE_SECRETARY") || roles.contains("ROLE_CE_COORDINATOR")) {
            return InvoiceOrigin.ETHICS;
        }
        return null;
    }

    /** @return identifiant de l'appelant (sujet du JWT) ou null */
    public static String name() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? null : auth.getName();
    }

    /** @throws BillingException 403 si l'appelant est restreint (pharmacie, éthique) */
    public static void requireFinancial() {
        if (restrictedOrigin() != null) {
            throw new BillingException("Réservé à la comptabilité", HttpStatus.FORBIDDEN);
        }
    }
}
