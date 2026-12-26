package be.clinitrak.auth.license;

/** Mode de déploiement : origine des droits sur les modules. */
public enum DeploymentMode {
    /** Plateforme multi-tenant : droits dans la base ({@code tenant_modules}), gérés par le SUPER_ADMIN. */
    SAAS,
    /** Installation chez l'hôpital : droits issus d'un fichier de licence signé, non modifiable par API. */
    ON_PREMISE
}
