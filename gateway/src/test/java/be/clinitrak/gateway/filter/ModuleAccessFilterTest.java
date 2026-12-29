package be.clinitrak.gateway.filter;

import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.core.env.PropertySource;
import org.springframework.core.io.ClassPathResource;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.mock.http.server.reactive.MockServerHttpRequest;
import org.springframework.mock.web.server.MockServerWebExchange;
import org.springframework.test.util.ReflectionTestUtils;
import reactor.core.publisher.Mono;

import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Set;
import java.util.concurrent.atomic.AtomicBoolean;

import static org.assertj.core.api.Assertions.assertThat;

@DisplayName("Contrôle des modules au gateway")
class ModuleAccessFilterTest {

    private static final String SECRET = Base64.getEncoder()
        .encodeToString("0123456789abcdef0123456789abcdef0123456789abcdef".getBytes());

    private ModuleAccessFilter filter;
    private final AtomicBoolean passed = new AtomicBoolean();
    private final GatewayFilterChain chain = ex -> {
        passed.set(true);
        return Mono.empty();
    };

    /** Charge les règles réelles de application.yml pour tester la configuration livrée. */
    @BeforeEach
    void setUp() throws Exception {
        List<PropertySource<?>> sources = new YamlPropertySourceLoader()
            .load("application", new ClassPathResource("application.yml"));
        org.springframework.core.env.StandardEnvironment env = new org.springframework.core.env.StandardEnvironment();
        sources.forEach(env.getPropertySources()::addLast);
        ModuleAccessProperties props = Binder.get(env)
            .bind("clinitrak.gateway.modules", ModuleAccessProperties.class).get();
        filter = new ModuleAccessFilter(props);
        passed.set(false);
    }

    private MockServerWebExchange call(String path, Set<String> modules) {
        return call(HttpMethod.GET, path, modules);
    }

    private MockServerWebExchange call(HttpMethod method, String path, Set<String> modules) {
        MockServerWebExchange ex = MockServerWebExchange.from(MockServerHttpRequest.method(method, path));
        if (modules != null) {
            ex.getAttributes().put(ModuleAccessFilter.MODULES_ATTRIBUTE, modules);
        }
        filter.filter(ex, chain).block();
        return ex;
    }

    @Test
    @DisplayName("module souscrit : la requête passe")
    void allowed() {
        call("/api/v1/ethics/reviews", Set.of("ETHICS"));
        assertThat(passed).isTrue();
    }

    @Test
    @DisplayName("module absent : 403 ProblemDetail avec le code du module")
    void forbidden() throws Exception {
        MockServerWebExchange ex = call("/api/v1/pharmacy/drugs", Set.of("ETHICS", "CTC"));
        assertThat(passed).isFalse();
        assertThat(ex.getResponse().getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(ex.getResponse().getBodyAsString().block())
            .contains("module-not-licensed").contains("\"module\":\"PHARMACY\"");
    }

    @Test
    @DisplayName("claim absente (token ancien) = aucun module vendable")
    void emptyModules() {
        call("/api/v1/studies/123", Set.of());
        assertThat(passed).isFalse();
    }

    @Test
    @DisplayName("sous-modules : la règle précise l'emporte sur CTC")
    void subModules() {
        call("/api/v1/studies/abc/patients", Set.of("CTC"));
        assertThat(passed).isFalse();
        call("/api/v1/studies/abc/patients", Set.of("CTC", "CTC_PATIENTS"));
        assertThat(passed).isTrue();

        passed.set(false);
        call("/api/v1/ctc/financial-contracts", Set.of("CTC"));
        assertThat(passed).isFalse();
        call("/api/v1/ctc/financial-contracts/9", Set.of("CTC", "CTC_FINANCE"));
        assertThat(passed).isTrue();

        passed.set(false);
        call("/api/v1/ctc/quality-events", Set.of("CTC_QUALITY"));
        assertThat(passed).isTrue();   // le gateway lit la claim ; la dépendance au parent est déjà résolue par auth-service

        passed.set(false);
        call("/api/v1/ctc/dashboard", Set.of("CTC"));
        assertThat(passed).isTrue();
        passed.set(false);
        call("/api/v1/studies", Set.of("ETHICS"));
        assertThat(passed).isFalse();
    }

    @Test
    @DisplayName("valeurs des champs configurables : lecture selon le module de l'objet, modification = option CUSTOM_FIELDS")
    void customValuesOption() {
        call("/api/v1/billing/custom-values/INVOICE/abc", Set.of("BILLING"));
        assertThat(passed).isTrue();

        passed.set(false);
        call(HttpMethod.PUT, "/api/v1/billing/custom-values/INVOICE/abc", Set.of("BILLING"));
        assertThat(passed).isFalse();
        call(HttpMethod.PUT, "/api/v1/billing/custom-values/INVOICE/abc", Set.of("BILLING", "CUSTOM_FIELDS"));
        assertThat(passed).isTrue();
    }

    @Test
    @DisplayName("champs configurables : lecture selon le module de l'objet, modification = option CUSTOM_FIELDS")
    void customFieldsOption() {
        call("/api/v1/ethics/field-definitions", Set.of("ETHICS"));
        assertThat(passed).isTrue();

        passed.set(false);
        call(HttpMethod.POST, "/api/v1/ethics/field-definitions", Set.of("ETHICS"));
        assertThat(passed).isFalse();
        call(HttpMethod.POST, "/api/v1/ethics/field-definitions", Set.of("ETHICS", "CUSTOM_FIELDS"));
        assertThat(passed).isTrue();

        passed.set(false);
        call(HttpMethod.DELETE, "/api/v1/studies/field-definitions/abc", Set.of("CTC"));
        assertThat(passed).isFalse();
        call(HttpMethod.PUT, "/api/v1/pharmacy/field-definitions/abc", Set.of("CUSTOM_FIELDS"));
        assertThat(passed).isTrue();   // l'option seule ne donne pas accès aux objets, mais la règle d'écriture est satisfaite

        passed.set(false);
        call("/api/v1/studies/field-definitions", Set.of("ETHICS"));
        assertThat(passed).isFalse();  // la lecture exige toujours le module de l'objet (CTC)

        // règle générique : un module futur qui branche ses champs configurables est protégé sans nouvelle règle
        passed.set(false);
        call(HttpMethod.POST, "/api/v1/billing/field-definitions", Set.of("BILLING"));
        assertThat(passed).isFalse();
        call(HttpMethod.POST, "/api/v1/billing/field-definitions", Set.of("BILLING", "CUSTOM_FIELDS"));
        assertThat(passed).isTrue();
    }

    @Test
    @DisplayName("socle (auth, modules, tenants, admin, notifications, batch) toujours accessible")
    void core() {
        for (String p : List.of("/api/v1/modules/me", "/api/v1/tenants/x/modules", "/api/v1/admin/tenants",
            "/api/v1/notifications", "/api/v1/batch/jobs", "/api/v1/auth/refresh")) {
            passed.set(false);
            call(p, Set.of());
            assertThat(passed).as(p).isTrue();
        }
    }

    @Test
    @DisplayName("requête sans JWT validé (chemin public) : non filtrée")
    void noJwtAttribute() {
        call("/api/v1/exchange/register", null);
        assertThat(passed).isTrue();
    }

    @Test
    @DisplayName("exchange : définitions et valeurs de champs configurables = option CUSTOM_FIELDS en écriture ; chemins externes non concernés")
    void exchangeCustomFields() {
        call(HttpMethod.POST, "/api/v1/exchange/field-definitions", Set.of());
        assertThat(passed).isFalse();
        call(HttpMethod.POST, "/api/v1/exchange/field-definitions", Set.of("CUSTOM_FIELDS"));
        assertThat(passed).isTrue();

        passed.set(false);
        call(HttpMethod.PUT, "/api/v1/exchange/custom-values/EXCHANGE_REQUEST/abc", Set.of("EXCHANGE"));
        assertThat(passed).isFalse();
        call(HttpMethod.PUT, "/api/v1/exchange/custom-values/EXCHANGE_REQUEST/abc", Set.of("CUSTOM_FIELDS"));
        assertThat(passed).isTrue();

        // lecture : régie par le service (EXCHANGE non appliqué par la passerelle, ADR-002)
        passed.set(false);
        call("/api/v1/exchange/custom-values/EXCHANGE_REQUEST/abc", Set.of());
        assertThat(passed).isTrue();

        // écriture par un externe (propriétaire) : chemin sous /requests, hors règle CUSTOM_FIELDS
        passed.set(false);
        call(HttpMethod.PUT, "/api/v1/exchange/requests/abc/custom-values", Set.of());
        assertThat(passed).isTrue();
    }

    @Test
    @DisplayName("exchange : règle non appliquée tant que sa claim n'existe pas")
    void exchangeNotEnforced() {
        call("/api/v1/exchange/requests", Set.of());
        assertThat(passed).isTrue();
    }

    @Test
    @DisplayName("interrupteur global : désactivé = tout passe")
    void disabled() {
        ReflectionTestUtils.setField(filter, "enabled", false);
        call("/api/v1/pharmacy/drugs", Set.of());
        assertThat(passed).isTrue();
    }

    @Test
    @DisplayName("GlobalJwtFilter : la claim modules alimente l'attribut et le header X-User-Modules")
    void jwtFilterPropagatesModules() {
        GlobalJwtFilter jwtFilter = new GlobalJwtFilter();
        ReflectionTestUtils.setField(jwtFilter, "jwtSecret", SECRET);
        String token = Jwts.builder().subject("a@b.be").claim("userId", "u").claim("tenantId", "t")
            .claim("roles", List.of("ROLE_X")).claim("modules", List.of("CTC", "ETHICS"))
            .expiration(new Date(System.currentTimeMillis() + 60_000))
            .signWith(Keys.hmacShaKeyFor(Decoders.BASE64.decode(SECRET))).compact();
        MockServerWebExchange ex = MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/ethics/reviews")
            .header("Authorization", "Bearer " + token));
        AtomicBoolean headerOk = new AtomicBoolean();
        jwtFilter.filter(ex, e -> {
            headerOk.set("CTC,ETHICS".equals(e.getRequest().getHeaders().getFirst("X-User-Modules")));
            return Mono.empty();
        }).block();
        assertThat(headerOk).isTrue();
        assertThat(ex.<Set<String>>getAttribute(ModuleAccessFilter.MODULES_ATTRIBUTE)).containsExactlyInAnyOrder("CTC", "ETHICS");
    }

    @Test
    @DisplayName("licence en lecture seule : GET passe, écriture refusée (403 license-read-only)")
    void readOnlyLicense() throws Exception {
        MockServerWebExchange get = MockServerWebExchange.from(MockServerHttpRequest.get("/api/v1/ethics/reviews"));
        get.getAttributes().put(ModuleAccessFilter.MODULES_ATTRIBUTE, Set.of("ETHICS"));
        get.getAttributes().put(ModuleAccessFilter.READ_ONLY_ATTRIBUTE, true);
        filter.filter(get, chain).block();
        assertThat(passed).isTrue();

        passed.set(false);
        MockServerWebExchange post = MockServerWebExchange.from(MockServerHttpRequest.post("/api/v1/ethics/reviews"));
        post.getAttributes().put(ModuleAccessFilter.MODULES_ATTRIBUTE, Set.of("ETHICS"));
        post.getAttributes().put(ModuleAccessFilter.READ_ONLY_ATTRIBUTE, true);
        filter.filter(post, chain).block();
        assertThat(passed).isFalse();
        assertThat(post.getResponse().getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(post.getResponse().getBodyAsString().block()).contains("license-read-only");
    }
}
