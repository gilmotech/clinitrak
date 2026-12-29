package be.clinitrak.billing.export;

import be.clinitrak.billing.domain.ExportSchedule;
import be.clinitrak.billing.domain.ExportScheduleRepository;
import be.clinitrak.billing.dto.ExportDeliveryResponse;
import be.clinitrak.billing.dto.ExportDestinationResponse;
import be.clinitrak.billing.dto.ExportProfileResponse;
import be.clinitrak.billing.dto.ExportScheduleRequest;
import be.clinitrak.billing.dto.ScheduleRunResult;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.service.ExportDeliveryService;
import be.clinitrak.billing.service.ExportDestinationService;
import be.clinitrak.billing.service.ExportProfileService;
import be.clinitrak.billing.service.ExportScheduleService;
import be.clinitrak.billing.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@DisplayName("Billing — envois d'export planifiés")
class ExportScheduleTest {

    ExportScheduleRepository repo = mock(ExportScheduleRepository.class);
    ExportProfileService profiles = mock(ExportProfileService.class);
    ExportDestinationService destinations = mock(ExportDestinationService.class);
    ExportDeliveryService deliveries = mock(ExportDeliveryService.class);
    UUID profileId = UUID.randomUUID(), destId = UUID.randomUUID();

    private ExportScheduleService service(String today) {
        Clock clock = Clock.fixed(Instant.parse(today + "T08:00:00Z"), ZoneOffset.UTC);
        when(profiles.list()).thenReturn(List.of(new ExportProfileResponse(profileId, "SAP", null, "csv", "LINE", ";", ".", true, List.of())));
        when(destinations.list()).thenReturn(List.of(new ExportDestinationResponse(destId, "ERP", "https://x", "Authorization", true, false)));
        when(repo.save(any())).thenAnswer(i -> {
            ExportSchedule s = i.getArgument(0);
            if (s.getId() == null) {
                try {
                    var f = be.clinitrak.billing.domain.BaseEntity.class.getDeclaredField("id");
                    f.setAccessible(true);
                    f.set(s, UUID.randomUUID());
                } catch (ReflectiveOperationException e) {
                    throw new IllegalStateException(e);
                }
            }
            return s;
        });
        return new ExportScheduleService(repo, profiles, destinations, deliveries, clock);
    }

    @BeforeEach
    void setUp() {
        TenantContext.set("t1");
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private ExportSchedule schedule(int day, LocalDate lastRun, boolean enabled) {
        ExportSchedule s = new ExportSchedule();
        s.setProfileId(profileId);
        s.setDestinationId(destId);
        s.setDayOfMonth(day);
        s.setLastRunOn(lastRun);
        s.setEnabled(enabled);
        return s;
    }

    @Test
    @DisplayName("Dû : jour atteint et rien d'envoyé ce mois-ci ; pas dû avant le jour, après un envoi réussi du mois, ou suspendu")
    void dueRules() {
        LocalDate d10 = LocalDate.parse("2026-12-10");
        assertThat(schedule(5, null, true).dueOn(d10)).isTrue();
        assertThat(schedule(5, LocalDate.parse("2026-11-06"), true).dueOn(d10)).isTrue();    // dernier envoi le mois dernier
        assertThat(schedule(5, LocalDate.parse("2026-12-06"), true).dueOn(d10)).isFalse();   // déjà envoyé ce mois-ci
        assertThat(schedule(15, null, true).dueOn(d10)).isFalse();                            // pas encore le jour
        assertThat(schedule(5, null, false).dueOn(d10)).isFalse();                            // suspendu
        assertThat(schedule(10, null, true).dueOn(d10)).isTrue();                             // le jour même
    }

    @Test
    @DisplayName("Exécution : envoie le mois précédent complet, enregistre la date en cas de succès, rejoue demain en cas d'échec")
    void runDue() {
        ExportScheduleService svc = service("2026-12-10");
        ExportSchedule ok = schedule(5, null, true);
        ExportSchedule ko = schedule(5, null, true);
        UUID failingDest = UUID.randomUUID();
        ko.setDestinationId(failingDest);
        ExportSchedule notDue = schedule(20, null, true);
        when(repo.findAllForTenant("t1")).thenReturn(List.of(ok, ko, notDue));
        LocalDate from = LocalDate.parse("2026-11-01"), to = LocalDate.parse("2026-11-30");
        ExportDeliveryResponse sent = new ExportDeliveryResponse(UUID.randomUUID(), "SAP", "ERP", from, to, "SENT", 200, 10, null, "svc", null, 1, "SCHEDULED");
        ExportDeliveryResponse failed = new ExportDeliveryResponse(UUID.randomUUID(), "SAP", "KO", from, to, "FAILED", 500, 0, "Le serveur distant a répondu 500", "svc", null, 3, "SCHEDULED");
        when(deliveries.send(profileId, destId, from, to, "SCHEDULED")).thenReturn(sent);
        when(deliveries.send(profileId, failingDest, from, to, "SCHEDULED")).thenReturn(failed);

        List<ScheduleRunResult> results = svc.runDue();

        assertThat(results).extracting(ScheduleRunResult::status).containsExactly("SENT", "FAILED");
        assertThat(ok.getLastRunOn()).isEqualTo(LocalDate.parse("2026-12-10"));
        assertThat(ko.getLastRunOn()).isNull();           // échec : sera rejoué demain
        assertThat(notDue.getLastRunOn()).isNull();
        verify(deliveries, never()).send(any(), any(), any(), any(), eq("MANUAL"));
    }

    @Test
    @DisplayName("Exécution : janvier envoie décembre de l'année précédente ; un profil supprimé est un échec rapporté, pas une exception")
    void yearBoundaryAndBrokenConfig() {
        ExportScheduleService svc = service("2027-01-08");
        ExportSchedule s = schedule(3, null, true);
        when(repo.findAllForTenant("t1")).thenReturn(List.of(s));
        when(deliveries.send(any(), any(), any(), any(), any())).thenThrow(new BillingException("Profil d'export introuvable", org.springframework.http.HttpStatus.NOT_FOUND));
        List<ScheduleRunResult> r = svc.runDue();
        assertThat(r).singleElement().satisfies(x -> {
            assertThat(x.status()).isEqualTo("FAILED");
            assertThat(x.error()).contains("introuvable");
        });
        verify(deliveries).send(profileId, destId, LocalDate.parse("2026-12-01"), LocalDate.parse("2026-12-31"), "SCHEDULED");
    }

    @Test
    @DisplayName("Création : après le jour du mois, pas d'envoi rétroactif (premier envoi le mois suivant) ; avant, envoi ce mois-ci")
    void creationNoRetroactiveSend() {
        ExportScheduleService svc = service("2026-12-10");
        when(repo.findAllForTenant("t1")).thenReturn(List.of());
        svc.create(new ExportScheduleRequest(profileId, destId, 5, true));
        var captor = org.mockito.ArgumentCaptor.forClass(ExportSchedule.class);
        verify(repo).save(captor.capture());
        assertThat(captor.getValue().getLastRunOn()).isEqualTo(LocalDate.parse("2026-12-10"));

        reset(repo);
        when(repo.findAllForTenant("t1")).thenReturn(List.of());
        when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
        svc.create(new ExportScheduleRequest(profileId, destId, 20, true));
        verify(repo).save(captor.capture());
        assertThat(captor.getValue().getLastRunOn()).isNull();
    }

    @Test
    @DisplayName("Création : profil inconnu refusé")
    void unknownProfile() {
        ExportScheduleService svc = service("2026-12-10");
        assertThatThrownBy(() -> svc.create(new ExportScheduleRequest(UUID.randomUUID(), destId, 5, true))).isInstanceOf(BillingException.class);
    }
}
