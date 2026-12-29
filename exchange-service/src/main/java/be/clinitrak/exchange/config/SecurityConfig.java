package be.clinitrak.exchange.config;

import be.clinitrak.exchange.security.ExchangeJwtFilter;
import be.clinitrak.exchange.security.JwtAuthenticationFilter;
import lombok.RequiredArgsConstructor;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.util.List;

/**
 * Configuration Spring Security 6 pour le exchange-service.
 *
 * <ul>
 *   <li>JWT stateless (pas de session serveur)</li>
 *   <li>CSRF désactivé (API REST protégée par JWT)</li>
 *   <li>CORS configuré pour les origines Angular et le portail externe</li>
 *   <li>{@code @PreAuthorize} activé via {@code @EnableMethodSecurity}</li>
 *   <li>Endpoints publics : /api/v1/exchange/auth/**, /api/v1/exchange/public/**</li>
 *   <li>Endpoints internes : /api/v1/exchange/internal/** (JWT interne, rôles CTC_MANAGER/CTC_COORDINATOR/SUPER_ADMIN/CE_MEMBER, plus CE_SECRETARY/CE_COORDINATOR en lecture restreinte)</li>
 *   <li>Champs configurables (API générique) : /api/v1/exchange/field-definitions/** et /custom-values/** réservés aux rôles internes ; jamais aux externes</li>
 *   <li>Endpoints externes : /api/v1/exchange/requests/** (JWT externe via ExchangeJwtFilter)</li>
 * </ul>
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity(prePostEnabled = true)
@RequiredArgsConstructor
public class SecurityConfig {

    private static final String[] PUBLIC_ENDPOINTS = {
        "/actuator/health",
        "/actuator/info",
        "/v3/api-docs/**",
        "/swagger-ui/**",
        "/swagger-ui.html",
        "/api/v1/exchange/auth/**",
        "/api/v1/exchange/public/**"
    };

    private final JwtAuthenticationFilter jwtAuthenticationFilter;
    private final ExchangeJwtFilter exchangeJwtFilter;

    @Value("${clinitrak.cors.allowed-origins:http://localhost:4200}")
    private List<String> allowedOrigins;

    /**
     * Chaîne de filtres principale : stateless JWT, pas de CSRF, CORS activé.
     *
     * <p>Les deux filtres JWT sont appliqués : le filtre interne d'abord, puis le filtre externe.
     *
     * @param http configuration HttpSecurity
     * @return {@link SecurityFilterChain} configuré
     * @throws Exception en cas d'erreur de configuration
     */
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
            .csrf(AbstractHttpConfigurer::disable)
            .cors(cors -> cors.configurationSource(corsConfigurationSource()))
            .sessionManagement(session ->
                session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
            )
            // Requête non authentifiée (jeton absent, illisible ou d'une autre clé) : 401, pas le 403 par défaut
            .exceptionHandling(e -> e.authenticationEntryPoint(
                new org.springframework.security.web.authentication.HttpStatusEntryPoint(org.springframework.http.HttpStatus.UNAUTHORIZED)))
            .authorizeHttpRequests(auth -> auth
                .requestMatchers(PUBLIC_ENDPOINTS).permitAll()
                // CE_SECRETARY / CE_COORDINATOR : lecture et messagerie des demandes qui leur sont attribuées (contrôleur)
                .requestMatchers("/api/v1/exchange/internal/**")
                    .hasAnyRole("CTC_MANAGER", "CTC_COORDINATOR", "SUPER_ADMIN", "CE_MEMBER", "CE_SECRETARY", "CE_COORDINATOR",
                        "CTC_DESK", "CTC_CRA", "CTC_PM", "CTC_COFI", "PHARMACIST", "INVESTIGATOR")
                // Administration du rattachement des anciennes données (tenant du jeton de l'appelant uniquement)
                .requestMatchers("/api/v1/exchange/admin/**").hasAnyRole("SUPER_ADMIN", "ADMIN_TENANT")
                // API générique des champs configurables (définitions + valeurs) : personnel interne uniquement. Elle ne sait
                // pas limiter un appelant à ses propres demandes ; un externe passe par ExchangeRequestFieldsController.
                .requestMatchers("/api/v1/exchange/field-definitions/**", "/api/v1/exchange/custom-values/**")
                    .hasAnyRole("CTC_MANAGER", "CTC_COORDINATOR", "SUPER_ADMIN", "CE_MEMBER", "ADMIN_TENANT")
                .requestMatchers("/api/v1/exchange/requests/**").authenticated()
                .anyRequest().authenticated()
            )
            .addFilterBefore(jwtAuthenticationFilter, UsernamePasswordAuthenticationFilter.class)
            .addFilterBefore(exchangeJwtFilter, JwtAuthenticationFilter.class)
            .build();
    }

    /**
     * Encodeur BCrypt (force 12) pour les mots de passe des utilisateurs externes.
     *
     * @return {@link PasswordEncoder} BCrypt
     */
    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder(12);
    }

    /**
     * Configuration CORS : autorise les origines Angular configurées.
     *
     * @return source de configuration CORS
     */
    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(allowedOrigins);
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setExposedHeaders(List.of("Authorization", "X-Tenant-ID"));
        config.setAllowCredentials(true);
        config.setMaxAge(3600L);

        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }
}
