package be.clinitrak.exchange.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.Setter;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Destination d'échange d'un tenant : une entité (CTC, comité d'éthique, pharmacie, facturation...) que des externes peuvent
 * joindre via le portail. Les utilisateurs dont un rôle figure dans {@code recipientRoles} forment la file commune de ses demandes.
 */
@Getter
@Setter
@Entity
@Table(name = "exchange_destinations")
public class ExchangeDestination extends BaseEntity {

    /** Tenant (UUID canonique). */
    @Column(name = "tenant_id", nullable = false, length = 255)
    private String tenantId;

    /** Code stable, unique par tenant (ex. {@code ETHICS_COMMITTEE}). */
    @Column(name = "code", nullable = false, length = 50, updatable = false)
    private String code;

    /** Libellé affiché au portail. */
    @Column(name = "label", nullable = false, length = 120)
    private String label;

    /** Description facultative. */
    @Column(name = "description", length = 500)
    private String description;

    /** Rôles internes destinataires (séparés par des virgules en base). */
    @Column(name = "recipient_roles", nullable = false, length = 500)
    private String recipientRolesCsv = "";

    /** Proposée au portail seulement si active ; une destination inactive reste traitable pour les demandes existantes. */
    @Column(name = "active", nullable = false)
    private boolean active = true;

    /** Ordre d'affichage. */
    @Column(name = "sort_order", nullable = false)
    private int sortOrder;

    /** @return rôles destinataires (ex. {@code ROLE_CE_SECRETARY}) */
    public List<String> getRecipientRoles() {
        return recipientRolesCsv == null || recipientRolesCsv.isBlank() ? new ArrayList<>()
            : new ArrayList<>(Arrays.stream(recipientRolesCsv.split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList());
    }

    /** @param roles rôles destinataires (dédoublonnés, ordre conservé) */
    public void setRecipientRoles(List<String> roles) {
        this.recipientRolesCsv = String.join(",", roles.stream().distinct().toList());
    }
}
