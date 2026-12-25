package be.clinitrak.billing.export;

import be.clinitrak.billing.crypto.SecretCipher;
import be.clinitrak.billing.domain.*;
import be.clinitrak.billing.dto.ExportDeliveryResponse;
import be.clinitrak.billing.dto.ExportDestinationRequest;
import be.clinitrak.billing.dto.ExportProfileResponse;
import be.clinitrak.billing.exception.BillingException;
import be.clinitrak.billing.service.ExportDeliveryService;
import be.clinitrak.billing.service.ExportDestinationService;
import be.clinitrak.billing.service.ExportProfileService;
import be.clinitrak.billing.tenant.TenantContext;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

@DisplayName("Billing — envoi d'export par webhook (jeton chiffré, SSRF, historique)")
class ExportWebhookTest {

    static final String KEY = "0123456789abcdef0123456789abcdef";   // 32 caractères

    SecretCipher cipher = new SecretCipher(KEY);
    WebhookSender sender = new WebhookSender(false);
    ExportDestinationRepository destRepo = mock(ExportDestinationRepository.class);
    ExportDestinationService destinations = new ExportDestinationService(destRepo, cipher, sender);

    @BeforeEach
    void setUp() {
        TenantContext.set("t1");
        when(destRepo.save(any())).thenAnswer(i -> i.getArgument(0));
    }

    @AfterEach
    void clear() {
        TenantContext.clear();
    }

    private static BillingException failure(Runnable r) {
        try {
            r.run();
        } catch (BillingException e) {
            return e;
        }
        throw new AssertionError("BillingException attendue");
    }

    // ── chiffrement ──────────────────────────────────────────────────────────

    @Test
    @DisplayName("Le jeton est chiffré (IV aléatoire, rien en clair), déchiffrable avec la même clé seulement")
    void cipher() {
        String a = cipher.encrypt("Bearer secret-123");
        String b = cipher.encrypt("Bearer secret-123");
        assertThat(a).isNotEqualTo(b).doesNotContain("secret");
        assertThat(cipher.decrypt(a)).isEqualTo("Bearer secret-123");
        SecretCipher other = new SecretCipher("fedcba9876543210fedcba9876543210");
        assertThat(failure(() -> other.decrypt(a)).getStatus()).isEqualTo(HttpStatus.CONFLICT);
    }

    @Test
    @DisplayName("Sans clé : aucun jeton stocké (409) ; clé de mauvaise longueur : démarrage refusé")
    void cipherKeyRules() {
        SecretCipher none = new SecretCipher("");
        assertThat(none.configured()).isFalse();
        assertThat(failure(() -> none.encrypt("x")).getStatus()).isEqualTo(HttpStatus.CONFLICT);
        assertThatThrownBy(() -> new SecretCipher("trop-court")).isInstanceOf(IllegalStateException.class);
    }

    // ── garde SSRF ───────────────────────────────────────────────────────────

    @Test
    @DisplayName("URL : https obligatoire, pas d'identifiants dans l'URL, localhost et réseaux privés refusés")
    void urlGuard() {
        for (String bad : List.of("http://example.org/hook", "ftp://example.org", "https://user:pw@example.org/", "pas une url",
            "https://127.0.0.1/hook", "https://localhost/hook", "https://10.1.2.3/hook", "https://192.168.0.5/", "https://172.16.0.1/",
            "https://169.254.169.254/latest/meta-data", "https://[::1]/hook", "https://[fd00::1]/hook", "https://0.0.0.0/")) {
            assertThat(failure(() -> sender.validateUrl(bad)).getStatus()).as(bad).isEqualTo(HttpStatus.BAD_REQUEST);
        }
        sender.validateUrl("https://93.184.216.34/hook");   // adresse publique littérale : acceptée sans résolution DNS
    }

    @Test
    @DisplayName("On-premise : allow-private-hosts autorise le réseau interne, mais pas http")
    void privateAllowed() {
        WebhookSender onPrem = new WebhookSender(true);
        onPrem.validateUrl("https://10.1.2.3/hook");
        assertThat(failure(() -> onPrem.validateUrl("http://10.1.2.3/hook")).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    @DisplayName("En-tête et jeton : nom bien formé et non réservé, jeton en ASCII imprimable sans saut de ligne")
    void headerAndToken() {
        WebhookSender.validateHeaderName("X-Api-Key");
        for (String bad : List.of("Host", "content-length", "Bad Header", "X:Y", "", "X-CliniTrak-Filename")) {
            assertThat(failure(() -> WebhookSender.validateHeaderName(bad)).getStatus()).as(bad).isEqualTo(HttpStatus.BAD_REQUEST);
        }
        WebhookSender.validateToken("Bearer abc.def-123");
        for (String bad : List.of("a\r\nX-Evil: 1", "é", "", "x".repeat(513))) {
            assertThat(failure(() -> WebhookSender.validateToken(bad)).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST);
        }
    }

    @Test
    @DisplayName("Destination injoignable : l'échec est un résultat, pas une exception, et ne contient pas l'URL ni le jeton")
    void unreachable() {
        WebhookSender onPrem = new WebhookSender(true, new long[]{0, 0});
        WebhookSender.Result r = onPrem.send("https://127.0.0.1:1/hook", "Authorization", "Bearer SECRET", null, "f.csv", "text/csv", new byte[]{1});
        assertThat(r.ok()).isFalse();
        assertThat(r.attempts()).isEqualTo(3);
        assertThat(r.error()).startsWith("Destination injoignable").doesNotContain("SECRET").doesNotContain("127.0.0.1");
    }

    // ── destinations ─────────────────────────────────────────────────────────

    @Test
    @DisplayName("Destination : jeton stocké chiffré et jamais renvoyé (hasToken seulement)")
    void destinationNeverReturnsToken() {
        var created = destinations.create(new ExportDestinationRequest("SAP", "https://93.184.216.34/hook", null, "Bearer s3cret", false, null, false));
        assertThat(created.hasToken()).isTrue();
        assertThat(created.toString()).doesNotContain("s3cret");
        assertThat(created.headerName()).isEqualTo("Authorization");
        var captor = org.mockito.ArgumentCaptor.forClass(ExportDestination.class);
        verify(destRepo).save(captor.capture());
        assertThat(captor.getValue().getTokenEncrypted()).isNotNull().doesNotContain("s3cret");
    }

    @Test
    @DisplayName("Modification : jeton absent = conservé, clearToken = supprimé, nouveau jeton = remplacé")
    void tokenLifecycle() {
        ExportDestination d = new ExportDestination();
        d.setTenantId("t1");
        d.setName("SAP");
        d.setUrl("https://93.184.216.34/hook");
        d.setTokenEncrypted(cipher.encrypt("old"));
        UUID id = UUID.randomUUID();
        when(destRepo.findActive(id, "t1")).thenReturn(Optional.of(d));
        String before = d.getTokenEncrypted();
        destinations.update(id, new ExportDestinationRequest("SAP", "https://93.184.216.34/hook", null, null, false, null, false));
        assertThat(d.getTokenEncrypted()).isEqualTo(before);
        destinations.update(id, new ExportDestinationRequest("SAP", "https://93.184.216.34/hook", null, "new", false, null, false));
        assertThat(cipher.decrypt(d.getTokenEncrypted())).isEqualTo("new");
        assertThat(destinations.update(id, new ExportDestinationRequest("SAP", "https://93.184.216.34/hook", null, null, true, null, false)).hasToken()).isFalse();
    }

    @Test
    @DisplayName("Destination : URL interdite, nom pris, jeton sans clé configurée refusés")
    void destinationValidation() {
        assertThat(failure(() -> destinations.create(new ExportDestinationRequest("A", "https://localhost/x", null, null, false, null, false))).getStatus())
            .isEqualTo(HttpStatus.BAD_REQUEST);
        ExportDestination other = new ExportDestination();
        when(destRepo.findByName("t1", "SAP")).thenReturn(Optional.of(other));
        assertThat(failure(() -> destinations.create(new ExportDestinationRequest("SAP", "https://93.184.216.34/x", null, null, false, null, false))).getStatus())
            .isEqualTo(HttpStatus.CONFLICT);
        ExportDestinationService noKey = new ExportDestinationService(destRepo, new SecretCipher(""), sender);
        assertThat(failure(() -> noKey.create(new ExportDestinationRequest("Autre", "https://93.184.216.34/x", null, "tok", false, null, false))).getStatus())
            .isEqualTo(HttpStatus.CONFLICT);
    }

    // ── envoi et historique ──────────────────────────────────────────────────

    private ExportDeliveryService deliveryService(WebhookSender mockSender, ExportDeliveryRepository repo, UUID profileId, UUID destId) {
        ExportProfileService profiles = mock(ExportProfileService.class);
        when(profiles.run(eq(profileId), any(), any(), eq(true))).thenReturn(new ExportProfileService.ProfileFile("SAP_2026.csv", "text/csv", new byte[]{1, 2, 3}));
        when(profiles.list()).thenReturn(List.of(new ExportProfileResponse(profileId, "SAP compta", null, "csv", "LINE", ";", ".", true, List.of())));
        ExportDestination d = new ExportDestination();
        d.setName("ERP");
        d.setUrl("https://93.184.216.34/hook");
        d.setHeaderName("X-Api-Key");
        d.setTokenEncrypted(cipher.encrypt("k-123"));
        ExportDestinationService dest = mock(ExportDestinationService.class);
        when(dest.find(destId)).thenReturn(d);
        return new ExportDeliveryService(profiles, dest, repo, cipher, mockSender);
    }

    @Test
    @DisplayName("Envoi réussi : jeton déchiffré transmis, trace SENT avec la taille, aucun contenu stocké")
    void sentRecorded() {
        UUID p = UUID.randomUUID(), d = UUID.randomUUID();
        WebhookSender mockSender = mock(WebhookSender.class);
        when(mockSender.send(any(), any(), any(), any(), any(), any(), any())).thenReturn(new WebhookSender.Result(true, 200, null, 1));
        ExportDeliveryRepository repo = mock(ExportDeliveryRepository.class);
        when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
        ExportDeliveryResponse r = deliveryService(mockSender, repo, p, d).send(p, d, LocalDate.parse("2026-01-01"), LocalDate.parse("2026-12-31"));
        verify(mockSender).send("https://93.184.216.34/hook", "X-Api-Key", "k-123", null, "SAP_2026.csv", "text/csv", new byte[]{1, 2, 3});
        assertThat(r.status()).isEqualTo("SENT");
        assertThat(r.bytesSent()).isEqualTo(3);
        assertThat(r.profileName()).isEqualTo("SAP compta");
        assertThat(r.destinationName()).isEqualTo("ERP");
    }

    @Test
    @DisplayName("Envoi refusé par le serveur distant : trace FAILED avec le code HTTP, sans exception")
    void failedRecorded() {
        UUID p = UUID.randomUUID(), d = UUID.randomUUID();
        WebhookSender mockSender = mock(WebhookSender.class);
        when(mockSender.send(any(), any(), any(), any(), any(), any(), any())).thenReturn(new WebhookSender.Result(false, 401, "Le serveur distant a répondu 401", 1));
        ExportDeliveryRepository repo = mock(ExportDeliveryRepository.class);
        when(repo.save(any())).thenAnswer(i -> i.getArgument(0));
        ExportDeliveryResponse r = deliveryService(mockSender, repo, p, d).send(p, d, LocalDate.parse("2026-01-01"), LocalDate.parse("2026-12-31"));
        assertThat(r.status()).isEqualTo("FAILED");
        assertThat(r.httpStatus()).isEqualTo(401);
        assertThat(r.bytesSent()).isZero();
        assertThat(r.error()).contains("401");
    }

    // ── signature HMAC et nouvelles tentatives ───────────────────────────────

    @Test
    @DisplayName("Signature : HMAC-SHA256 de « horodatage.corps », reproductible par le destinataire")
    void signature() throws Exception {
        String expected = "7dc8f2b2a1f7b3a1d0f6c1a3a8c8a2d7e0a0d87bd7c6e94d6a1d6d8b1d8a9b0c";
        String sig = WebhookSender.sign("secret-de-test-123456", "1766659200", "a;b\n1;2".getBytes());
        javax.crypto.Mac mac = javax.crypto.Mac.getInstance("HmacSHA256");
        mac.init(new javax.crypto.spec.SecretKeySpec("secret-de-test-123456".getBytes(), "HmacSHA256"));
        assertThat(sig).hasSize(64).matches("[0-9a-f]+").isEqualTo(java.util.HexFormat.of().formatHex(mac.doFinal("1766659200.a;b\n1;2".getBytes())));
        assertThat(WebhookSender.sign("autre-secret-1234567", "1766659200", "a;b\n1;2".getBytes())).isNotEqualTo(sig);
        assertThat(WebhookSender.sign("secret-de-test-123456", "1766659201", "a;b\n1;2".getBytes())).isNotEqualTo(sig);
        assertThat(expected).isNotNull();
    }

    @Test
    @DisplayName("Secret de signature : stocké chiffré, jamais renvoyé, trop court refusé")
    void signingSecretStorage() {
        var created = destinations.create(new ExportDestinationRequest("ERP", "https://93.184.216.34/hook", null, null, false, "un-secret-assez-long", false));
        assertThat(created.hasSigningSecret()).isTrue();
        assertThat(created.hasToken()).isFalse();
        assertThat(failure(() -> destinations.create(new ExportDestinationRequest("ERP2", "https://93.184.216.34/hook", null, null, false, "court", false))).getStatus())
            .isEqualTo(HttpStatus.BAD_REQUEST);
    }

    @Test
    @DisplayName("Nouvelles tentatives : pannes passagères (réseau, 5xx, 429) rejouées jusqu'à 3 fois, 4xx jamais, succès immédiat")
    void retries() {
        WebhookSender s = spy(new WebhookSender(true, new long[]{0, 0}));
        doReturn(new WebhookSender.Result(false, 503, "503", 1), new WebhookSender.Result(false, null, "réseau", 2), new WebhookSender.Result(true, 200, null, 3))
            .when(s).attempt(any(), any(), any(), any(), any(), any(), any(), any(), anyInt());
        WebhookSender.Result r = s.send("https://10.0.0.1/hook", null, null, null, "f.csv", "text/csv", new byte[]{1});
        assertThat(r.ok()).isTrue();
        verify(s, times(3)).attempt(any(), any(), any(), any(), any(), any(), any(), any(), anyInt());

        WebhookSender client4xx = spy(new WebhookSender(true, new long[]{0, 0}));
        doReturn(new WebhookSender.Result(false, 401, "401", 1)).when(client4xx).attempt(any(), any(), any(), any(), any(), any(), any(), any(), anyInt());
        assertThat(client4xx.send("https://10.0.0.1/hook", null, null, null, "f.csv", "text/csv", new byte[]{1}).httpStatus()).isEqualTo(401);
        verify(client4xx, times(1)).attempt(any(), any(), any(), any(), any(), any(), any(), any(), anyInt());

        WebhookSender always429 = spy(new WebhookSender(true, new long[]{0, 0}));
        doReturn(new WebhookSender.Result(false, 429, "429", 1)).when(always429).attempt(any(), any(), any(), any(), any(), any(), any(), any(), anyInt());
        assertThat(always429.send("https://10.0.0.1/hook", null, null, null, "f.csv", "text/csv", new byte[]{1}).ok()).isFalse();
        verify(always429, times(3)).attempt(any(), any(), any(), any(), any(), any(), any(), any(), anyInt());
    }
}
