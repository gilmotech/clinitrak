package be.clinitrak.billing.service;

import be.clinitrak.billing.crypto.SecretCipher;
import be.clinitrak.billing.domain.ExportDestination;
import be.clinitrak.billing.domain.ExportDestinationRepository;
import be.clinitrak.billing.dto.ExportDestinationRequest;
import be.clinitrak.billing.dto.ExportDestinationResponse;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.export.WebhookSender;
import be.clinitrak.billing.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.UUID;

/** Destinations webhook des exports : URL https contrôlée (SSRF), jeton chiffré, propres à l'établissement. */
@Service
@RequiredArgsConstructor
public class ExportDestinationService {

    private final ExportDestinationRepository destinations;
    private final SecretCipher cipher;
    private final WebhookSender sender;

    /** @return les destinations de l'établissement */
    @Transactional(readOnly = true)
    public List<ExportDestinationResponse> list() {
        return destinations.findAllForTenant(tenant()).stream().map(ExportDestinationService::view).toList();
    }

    /**
     * @param r destination à créer
     * @return la destination enregistrée
     */
    @Transactional
    public ExportDestinationResponse create(ExportDestinationRequest r) {
        ExportDestination d = new ExportDestination();
        d.setTenantId(tenant());
        apply(d, r, null);
        return view(destinations.save(d));
    }

    /**
     * @param id destination
     * @param r  nouvelles valeurs (jeton absent = inchangé)
     * @return la destination modifiée
     */
    @Transactional
    public ExportDestinationResponse update(UUID id, ExportDestinationRequest r) {
        ExportDestination d = find(id);
        apply(d, r, id);
        return view(destinations.save(d));
    }

    /** @param id destination à supprimer (suppression logique) */
    @Transactional
    public void delete(UUID id) {
        ExportDestination d = find(id);
        d.softDelete();
        destinations.save(d);
    }

    /**
     * @param id destination
     * @return la destination (entité, avec son jeton chiffré) ; usage interne à l'envoi
     */
    @Transactional(readOnly = true)
    public ExportDestination find(UUID id) {
        return destinations.findActive(id, tenant()).orElseThrow(() -> new BillingException("Destination introuvable", HttpStatus.NOT_FOUND));
    }

    private void apply(ExportDestination d, ExportDestinationRequest r, UUID selfId) {
        String name = r.name().trim();
        String url = r.url().trim();
        String header = r.headerName() == null || r.headerName().isBlank() ? "Authorization" : r.headerName().trim();
        if (name.isEmpty()) {
            throw new BillingException("Nom obligatoire", HttpStatus.BAD_REQUEST);
        }
        sender.validateUrl(url);
        WebhookSender.validateHeaderName(header);
        destinations.findByName(tenant(), name).ifPresent(other -> {
            if (selfId == null || !selfId.equals(other.getId())) {
                throw new BillingException("Une destination nommée « " + name + " » existe déjà", HttpStatus.CONFLICT);
            }
        });
        if (r.token() != null && !r.token().isBlank()) {
            WebhookSender.validateToken(r.token());
            d.setTokenEncrypted(cipher.encrypt(r.token()));
        } else if (r.clearToken()) {
            d.setTokenEncrypted(null);
        }
        if (r.signingSecret() != null && !r.signingSecret().isBlank()) {
            if (r.signingSecret().trim().length() < 16) {
                throw new BillingException("Secret de signature trop court (16 caractères minimum)", HttpStatus.BAD_REQUEST);
            }
            WebhookSender.validateToken(r.signingSecret().trim());
            d.setSigningSecretEncrypted(cipher.encrypt(r.signingSecret().trim()));
        } else if (r.clearSigningSecret()) {
            d.setSigningSecretEncrypted(null);
        }
        d.setName(name);
        d.setUrl(url);
        d.setHeaderName(header);
    }

    private static ExportDestinationResponse view(ExportDestination d) {
        return new ExportDestinationResponse(d.getId(), d.getName(), d.getUrl(), d.getHeaderName(), d.getTokenEncrypted() != null,
            d.getSigningSecretEncrypted() != null);
    }

    private static String tenant() {
        String tenant = TenantContext.get();
        if (tenant == null || tenant.isBlank()) {
            throw new BillingException("Tenant non résolu", HttpStatus.FORBIDDEN);
        }
        return tenant;
    }
}
