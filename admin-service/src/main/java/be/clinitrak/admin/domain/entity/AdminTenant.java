package be.clinitrak.admin.domain.entity;

import be.clinitrak.admin.domain.enums.SubscriptionType;
import be.clinitrak.admin.domain.enums.TenantStatus;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.LocalDateTime;

/**
 * Tenant de la plateforme CliniTrak.
 *
 * <p>Représente un établissement hospitalier ou une institution de recherche
 * utilisant la plateforme. Chaque tenant est isolé des autres (multi-tenancy).
 *
 * <p>La configuration libre du tenant est stockée en JSON dans la colonne
 * {@code configuration} de type JSONB.
 */
@Getter
@Setter
@Entity
@Table(name = "admin_tenants")
public class AdminTenant extends BaseEntity {

    /** Nom complet de l'établissement. */
    @Column(name = "name", nullable = false, length = 255)
    private String name;

    /** Slug unique utilisé dans les URLs et comme identifiant tenant (ex: saintluc). */
    @Column(name = "slug", nullable = false, unique = true, length = 100)
    private String slug;

    /** Domaine web de l'établissement (facultatif). */
    @Column(name = "domain", length = 255)
    private String domain;

    /** URL du logo de l'établissement. */
    @Column(name = "logo_url", length = 500)
    private String logoUrl;

    /** Identifiant du tenant dans auth-service (propriétaire des tenants et des modules). */
    @Column(name = "auth_tenant_id")
    private java.util.UUID authTenantId;

    /**
     * Configuration JSON libre du tenant (stockée en JSONB PostgreSQL).
     *
     * <p>Contient les préférences avancées : format des numéros CE, timezone,
     * langue par défaut, quotas, fonctionnalités activées.
     */
    @org.hibernate.annotations.ColumnTransformer(write = "?::jsonb")
    @Column(name = "configuration", columnDefinition = "jsonb")
    private String configuration;

    /** Type d'abonnement du tenant. */
    @Enumerated(EnumType.STRING)
    @Column(name = "subscription_type", nullable = false, length = 50)
    private SubscriptionType subscriptionType = SubscriptionType.BASIC;

    /** Statut courant du tenant. */
    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 50)
    private TenantStatus status = TenantStatus.ACTIVE;

    /** Date de création du tenant (colonne locale, distinct de BaseEntity.createdAt). */
    @Column(name = "created_at_local")
    private LocalDateTime createdAtLocal;
}
