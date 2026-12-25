package be.clinitrak.billing.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;

/** Trace d'un envoi d'export : qui, quoi, vers où, résultat. Ne contient ni le fichier, ni le jeton, ni la réponse distante. */
@Entity
@Table(name = "export_deliveries")
@Getter
@Setter
@NoArgsConstructor
public class ExportDelivery extends BaseEntity {

    @Column(name = "tenant_id", nullable = false, length = 64, updatable = false)
    private String tenantId;

    @Column(name = "profile_name", nullable = false, length = 100)
    private String profileName;

    @Column(name = "destination_name", nullable = false, length = 100)
    private String destinationName;

    @Column(name = "period_from", nullable = false)
    private LocalDate periodFrom;

    @Column(name = "period_to", nullable = false)
    private LocalDate periodTo;

    /** SENT ou FAILED. */
    @Column(name = "status", nullable = false, length = 10)
    private String status;

    @Column(name = "http_status")
    private Integer httpStatus;

    @Column(name = "bytes_sent", nullable = false)
    private long bytesSent;

    @Column(name = "error", length = 300)
    private String error;

    @Column(name = "sent_by")
    private String sentBy;

    /** Nombre de tentatives HTTP effectuées. */
    @Column(name = "attempts", nullable = false)
    private int attempts = 1;

    /** MANUAL (bouton) ou SCHEDULED (envoi planifié). */
    @Column(name = "trigger_type", nullable = false, length = 10)
    private String triggerType = "MANUAL";
}
