package be.clinitrak.billing.service;

import be.clinitrak.billing.domain.ExportSchedule;
import be.clinitrak.billing.domain.ExportScheduleRepository;
import be.clinitrak.billing.dto.ExportDeliveryResponse;
import be.clinitrak.billing.dto.ExportProfileResponse;
import be.clinitrak.billing.dto.ExportScheduleRequest;
import be.clinitrak.billing.dto.ExportScheduleResponse;
import be.clinitrak.billing.dto.ScheduleRunResult;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.tenant.TenantContext;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.time.Clock;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Envois d'export planifiés : chaque mois, à partir du jour choisi, un profil est envoyé à une destination pour le mois précédent.
 * L'exécution est déclenchée par le job quotidien du batch-service ({@link #runDue()}) ; un envoi réussi n'est jamais rejoué dans
 * le même mois, un échec est retenté le lendemain.
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class ExportScheduleService {

    private final ExportScheduleRepository schedules;
    private final ExportProfileService profiles;
    private final ExportDestinationService destinations;
    private final ExportDeliveryService deliveries;
    private final Clock clock;

    /** @return les envois planifiés de l'établissement */
    public List<ExportScheduleResponse> list() {
        Map<UUID, String> profileNames = profiles.list().stream().collect(Collectors.toMap(ExportProfileResponse::id, ExportProfileResponse::name));
        Map<UUID, String> destinationNames = destinations.list().stream().collect(Collectors.toMap(d -> d.id(), d -> d.name()));
        return schedules.findAllForTenant(tenant()).stream().map(s -> view(s, profileNames, destinationNames)).toList();
    }

    private ExportScheduleResponse view(ExportSchedule s) {
        return view(s, profiles.list().stream().collect(Collectors.toMap(ExportProfileResponse::id, ExportProfileResponse::name)),
            destinations.list().stream().collect(Collectors.toMap(d -> d.id(), d -> d.name())));
    }

    private static ExportScheduleResponse view(ExportSchedule s, Map<UUID, String> profileNames, Map<UUID, String> destinationNames) {
        return new ExportScheduleResponse(s.getId(), s.getProfileId(), profileNames.get(s.getProfileId()), s.getDestinationId(),
            destinationNames.get(s.getDestinationId()), s.getDayOfMonth(), s.isEnabled(), s.getLastRunOn());
    }

    /**
     * @param r envoi à planifier
     * @return l'envoi planifié ; s'il est créé après son jour du mois, le premier envoi a lieu le mois suivant
     */
    public ExportScheduleResponse create(ExportScheduleRequest r) {
        requireTargets(r);
        ExportSchedule s = new ExportSchedule();
        s.setTenantId(tenant());
        s.setCreatedBy(Caller.name());
        apply(s, r);
        LocalDate today = LocalDate.now(clock);
        if (!today.isBefore(today.withDayOfMonth(s.getDayOfMonth()))) {
            s.setLastRunOn(today);   // jour du mois déjà passé : pas d'envoi rétroactif, premier envoi le mois prochain
        }
        return view(schedules.save(s));
    }

    /**
     * @param id envoi planifié
     * @param r  nouvelles valeurs
     * @return l'envoi modifié
     */
    public ExportScheduleResponse update(UUID id, ExportScheduleRequest r) {
        requireTargets(r);
        ExportSchedule s = find(id);
        apply(s, r);
        return view(schedules.save(s));
    }

    /** @param id envoi planifié à supprimer (suppression logique) */
    public void delete(UUID id) {
        ExportSchedule s = find(id);
        s.softDelete();
        schedules.save(s);
    }

    /**
     * Exécute les envois dus pour l'établissement courant. Un envoi en échec n'arrête pas les autres ; une erreur de configuration
     * (profil ou destination supprimés) est rapportée comme échec.
     *
     * @return un résultat par envoi tenté
     */
    public List<ScheduleRunResult> runDue() {
        LocalDate today = LocalDate.now(clock);
        LocalDate from = today.withDayOfMonth(1).minusMonths(1);
        LocalDate to = today.withDayOfMonth(1).minusDays(1);
        List<ScheduleRunResult> out = new ArrayList<>();
        for (ExportSchedule s : schedules.findAllForTenant(tenant())) {
            if (!s.dueOn(today)) {
                continue;
            }
            try {
                ExportDeliveryResponse d = deliveries.send(s.getProfileId(), s.getDestinationId(), from, to, "SCHEDULED");
                if ("SENT".equals(d.status())) {
                    s.setLastRunOn(today);
                    schedules.save(s);
                }
                out.add(new ScheduleRunResult(s.getId(), d.profileName(), d.destinationName(), d.status(), d.error()));
            } catch (RuntimeException e) {
                log.error("Envoi planifié {} en échec : {}", s.getId(), e.getMessage());
                out.add(new ScheduleRunResult(s.getId(), names(profiles.list().stream().collect(Collectors.toMap(ExportProfileResponse::id, ExportProfileResponse::name)), s.getProfileId()),
                    names(destinations.list().stream().collect(Collectors.toMap(x -> x.id(), x -> x.name())), s.getDestinationId()),
                    "FAILED", e.getMessage() == null ? "Erreur de configuration" : e.getMessage()));
            }
        }
        return out;
    }

    private static String names(Map<UUID, String> byId, UUID id) {
        return byId.get(id);
    }

    private void requireTargets(ExportScheduleRequest r) {
        if (profiles.list().stream().noneMatch(p -> p.id().equals(r.profileId()))) {
            throw new BillingException("Profil d'export introuvable", HttpStatus.NOT_FOUND);
        }
        destinations.find(r.destinationId());
    }

    private static void apply(ExportSchedule s, ExportScheduleRequest r) {
        s.setProfileId(r.profileId());
        s.setDestinationId(r.destinationId());
        s.setDayOfMonth(r.dayOfMonth());
        s.setEnabled(r.enabled());
    }

    private ExportSchedule find(UUID id) {
        return schedules.findActive(id, tenant()).orElseThrow(() -> new BillingException("Envoi planifié introuvable", HttpStatus.NOT_FOUND));
    }

    private static String tenant() {
        String tenant = TenantContext.get();
        if (tenant == null || tenant.isBlank()) {
            throw new BillingException("Tenant non résolu", HttpStatus.FORBIDDEN);
        }
        return tenant;
    }
}
