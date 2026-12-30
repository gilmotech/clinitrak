package be.clinitrak.ethics.domain.entity;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.util.UUID;

/**
 * Étude connue du module Éthique : saisie manuelle (module vendu sans CTC) ou copie lue dans study-service.
 *
 * <p>{@code studyId} est l'identifiant utilisé par les avis, rapports annuels et correspondances ;
 * pour une copie CTC c'est l'UUID de l'étude dans study-service.
 */
@Getter
@Setter
@Entity
@Table(
    name = "ethics_studies",
    uniqueConstraints = @UniqueConstraint(name = "uk_ethics_study_tenant", columnNames = {"tenant_id", "study_id"}),
    indexes = @Index(name = "idx_ethics_studies_tenant", columnList = "tenant_id")
)
public class StudyReference extends BaseEntity {

    /** Origine d'une étude du référentiel. */
    public enum Source { MANUAL, CTC }

    /** Tenant propriétaire. */
    @Column(name = "tenant_id", nullable = false)
    private UUID tenantId;

    /** Identifiant de l'étude référencé par les autres tables. */
    @Column(name = "study_id", nullable = false)
    private UUID studyId;

    /** Numéro d'étude. */
    @Column(name = "study_number", length = 100)
    private String studyNumber;

    /** Titre complet. */
    @Column(name = "title", nullable = false, length = 1000)
    private String title;

    /** Acronyme. */
    @Column(name = "acronym", length = 100)
    private String acronym;

    /** Investigateur principal. */
    @Column(name = "principal_investigator", length = 255)
    private String principalInvestigator;

    /** Promoteur. */
    @Column(name = "sponsor", length = 255)
    private String sponsor;

    /** Origine de la ligne. */
    @Enumerated(EnumType.STRING)
    @Column(name = "source", nullable = false, length = 20)
    private Source source = Source.MANUAL;
}
