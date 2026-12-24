package be.clinitrak.pharmacy.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EntityListeners;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import lombok.Getter;
import lombok.Setter;
import org.springframework.data.jpa.domain.support.AuditingEntityListener;

/**
 * Étude connue du module Pharmacie (saisie locale quand le module CTC n'est pas souscrit).
 */
@Entity
@Table(name = "pharmacy_studies",
    uniqueConstraints = @UniqueConstraint(name = "uk_pharmacy_study_tenant", columnNames = {"tenant_id", "study_id"}))
@EntityListeners(AuditingEntityListener.class)
@Getter
@Setter
public class StudyReference extends BaseEntity {

    /** Tenant propriétaire. */
    @Column(name = "tenant_id", nullable = false)
    private String tenantId;

    /** Identifiant d'étude utilisé par médicaments, stocks et dispensations. */
    @Column(name = "study_id", nullable = false)
    private String studyId;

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
}
