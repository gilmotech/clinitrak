package be.clinitrak.exchange.domain.entity;

import be.clinitrak.exchange.domain.enums.OpinionVerdict;
import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;
import org.hibernate.annotations.Immutable;

import java.util.UUID;

/**
 * Avis officiel du comité d'éthique sur une demande d'échange. Immuable : un nouvel avis s'ajoute à l'historique (ordre
 * chronologique conservé), l'ancien n'est jamais modifié ni supprimé.
 */
@Getter
@Setter
@Entity
@Immutable
@Table(name = "exchange_request_opinions")
public class ExchangeRequestOpinion extends BaseEntity {

    /** Demande concernée. */
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "request_id", nullable = false)
    private ExchangeRequest request;

    /** Tenant (UUID canonique) de la demande. */
    @Column(name = "tenant_id", nullable = false, length = 255)
    private String tenantId;

    /** Auteur (utilisateur d'auth-service). */
    @Column(name = "author_id", nullable = false)
    private UUID authorId;

    /** Nom affichable de l'auteur, figé à la création (jamais son e-mail). */
    @Column(name = "author_name", length = 200)
    private String authorName;

    /** Sens de l'avis. */
    @Enumerated(EnumType.STRING)
    @Column(name = "verdict", nullable = false, length = 30)
    private OpinionVerdict verdict;

    /** Motivation de l'avis (obligatoire). Contenu sensible : jamais journalisé. */
    @Column(name = "comment", nullable = false, length = 4000)
    private String comment;
}
