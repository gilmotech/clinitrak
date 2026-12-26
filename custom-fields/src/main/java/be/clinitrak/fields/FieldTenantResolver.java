package be.clinitrak.fields;

/** Fournit le tenant courant ; implémenté par chaque service (ex. {@code TenantContext::getTenantId}). */
@FunctionalInterface
public interface FieldTenantResolver {

    /** @return identifiant du tenant de la requête en cours */
    String tenantId();
}
