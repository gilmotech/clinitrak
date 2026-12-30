package be.clinitrak.auth.tenant;

import be.clinitrak.auth.license.DeploymentProperties;
import be.clinitrak.auth.license.License;
import be.clinitrak.auth.license.LicenseService;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.StringUtils;

/**
 * Stratégies de résolution du tenant depuis l'URL.
 *
 * <p>Supporte la résolution via sous-domaine :
 * {@code saintluc.clinitrak.be} → slug {@code saintluc}.
 */
@Component
public class TenantResolver {

    private static final String TENANT_HEADER = "X-Tenant-ID";

    private final String rootDomain;
    private final DeploymentProperties deployment;
    private final LicenseService licenseService;

    /**
     * @param rootDomain     domaine racine des sous-domaines de tenant
     * @param deployment     mode de déploiement (SAAS / ON_PREMISE)
     * @param licenseService licence courante (tenant fixe en ON_PREMISE)
     */
    public TenantResolver(@Value("${clinitrak.tenant.root-domain:clinitrak.be}") String rootDomain,
                          DeploymentProperties deployment, LicenseService licenseService) {
        this.rootDomain = rootDomain;
        this.deployment = deployment;
        this.licenseService = licenseService;
    }

    /**
     * Résout le slug du tenant de la requête.
     *
     * <p>SAAS : header {@code X-Tenant-ID} puis sous-domaine (inchangé). ON_PREMISE : le tenant est celui de la
     * licence ; si aucun tenant n'est fourni on retient celui-ci, et un tenant explicite (header ou sous-domaine)
     * différent est refusé. Sans licence chargée, le comportement SAAS s'applique (aucun tenant imposé).
     *
     * @param headerValue valeur du header {@code X-Tenant-ID} (peut être null)
     * @param serverName  hostname de la requête
     * @return slug en minuscules, ou null si non résolu
     * @throws TenantMismatchException en ON_PREMISE si le tenant demandé n'est pas celui de la licence
     */
    public String resolve(String headerValue, String serverName) {
        String requested = StringUtils.hasText(headerValue)
            ? headerValue.trim().toLowerCase()
            : resolveFromHost(serverName);
        if (!deployment.onPremise()) {
            return requested;
        }
        String fixed = licenseService.current().map(License::tenantSlug).map(String::toLowerCase).orElse(null);
        if (fixed == null) {
            return requested;
        }
        if (requested != null && !requested.equals(fixed)) {
            throw new TenantMismatchException(
                "Installation locale : le tenant demandé (" + TENANT_HEADER + ") n'est pas celui de la licence");
        }
        return fixed;
    }

    /**
     * Extrait le slug du tenant depuis le hostname.
     *
     * <p>Ex : {@code saintluc.clinitrak.be} avec rootDomain {@code clinitrak.be} → {@code saintluc}.
     *
     * @param hostname hostname complet de la requête
     * @return slug du tenant ou null si hostname ne correspond pas à la convention
     */
    public String resolveFromHost(String hostname) {
        if (!StringUtils.hasText(hostname)) {
            return null;
        }

        String suffix = "." + rootDomain;
        if (hostname.endsWith(suffix)) {
            String subdomain = hostname.substring(0, hostname.length() - suffix.length());
            // On ne prend que le premier niveau de sous-domaine
            if (!subdomain.contains(".") && StringUtils.hasText(subdomain)) {
                return subdomain.toLowerCase();
            }
        }

        return null;
    }
}
