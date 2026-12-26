package be.clinitrak.billing.service;

import be.clinitrak.billing.domain.BillingSettings;
import be.clinitrak.billing.domain.BillingSettingsRepository;
import be.clinitrak.billing.dto.BillingSettingsRequest;
import be.clinitrak.billing.dto.BillingSettingsResponse;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;

/** Lecture et mise à jour des paramètres du vendeur du tenant courant. */
@Service
@RequiredArgsConstructor
public class BillingSettingsService {

    /** Rôles qu'on peut désigner comme destinataires de l'e-mail « brouillons créés » (la comptabilité). */
    public static final java.util.Set<String> NOTIFIABLE_ROLES = java.util.Set.of("ROLE_CTC_COFI", "ROLE_CTC_PM", "ROLE_ADMIN_TENANT");

    private final BillingSettingsRepository settings;

    /** @return les paramètres du tenant, ou vide s'ils ne sont pas encore renseignés */
    @Transactional(readOnly = true)
    public Optional<BillingSettingsResponse> get() {
        return settings.findForTenant(tenant()).map(BillingSettingsResponse::of);
    }

    /**
     * Crée ou remplace les paramètres du tenant.
     *
     * @param r nouvelles valeurs
     * @return les paramètres enregistrés
     */
    @Transactional
    public BillingSettingsResponse save(BillingSettingsRequest r) {
        String tenant = tenant();
        BillingSettings s = settings.findForTenant(tenant).orElseGet(() -> {
            BillingSettings n = new BillingSettings();
            n.setTenantId(tenant);
            return n;
        });
        s.setSellerName(r.sellerName().trim());
        s.setSellerAddress(r.sellerAddress().trim());
        s.setSellerVat(r.sellerVat().trim());
        s.setSellerIban(blankToNull(r.sellerIban()));
        s.setSellerBic(blankToNull(r.sellerBic()));
        s.setPaymentTerms(blankToNull(r.paymentTerms()));
        s.setVatExemptionNote(blankToNull(r.vatExemptionNote()));
        s.setFooterNote(blankToNull(r.footerNote()));
        s.setStructuredCommunication(r.structuredCommunication());
        String role = blankToNull(r.draftNotificationRole());
        if (role != null && !NOTIFIABLE_ROLES.contains(role)) {
            throw new be.clinitrak.billing.exception.BillingException("Rôle destinataire inconnu : " + role
                + " (autorisés : " + String.join(", ", NOTIFIABLE_ROLES) + ")", org.springframework.http.HttpStatus.BAD_REQUEST);
        }
        s.setDraftNotificationRole(role);
        return BillingSettingsResponse.of(settings.save(s));
    }

    private static String blankToNull(String v) {
        return v == null || v.isBlank() ? null : v.trim();
    }

    private static String tenant() {
        String tenant = TenantContext.get();
        if (tenant == null || tenant.isBlank()) {
            throw new BillingException("Tenant non résolu", HttpStatus.FORBIDDEN);
        }
        return tenant;
    }
}
