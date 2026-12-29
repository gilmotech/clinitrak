package be.clinitrak.billing.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDate;
import java.util.UUID;

/**
 * Envoi planifié : chaque mois, à partir du {@code dayOfMonth}, le profil est envoyé à la destination pour le <b>mois précédent</b>.
 * {@code lastRunOn} (date du dernier envoi réussi) évite tout doublon ; un échec est rejoué le lendemain, dans le même mois.
 */
@Entity
@Table(name = "export_schedules")
@Getter
@Setter
@NoArgsConstructor
public class ExportSchedule extends BaseEntity {

    @Column(name = "tenant_id", nullable = false, length = 64, updatable = false)
    private String tenantId;

    @Column(name = "profile_id", nullable = false)
    private UUID profileId;

    @Column(name = "destination_id", nullable = false)
    private UUID destinationId;

    @Column(name = "day_of_month", nullable = false)
    private int dayOfMonth;

    @Column(name = "enabled", nullable = false)
    private boolean enabled = true;

    @Column(name = "last_run_on")
    private LocalDate lastRunOn;

    @Column(name = "created_by")
    private String createdBy;

    /**
     * @param today jour courant
     * @return vrai si l'envoi du mois en cours est dû : le jour prévu est atteint et aucun envoi réussi depuis
     */
    public boolean dueOn(LocalDate today) {
        LocalDate planned = today.withDayOfMonth(dayOfMonth);
        return enabled && !today.isBefore(planned) && (lastRunOn == null || lastRunOn.isBefore(planned));
    }
}
