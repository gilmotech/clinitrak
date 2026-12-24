package be.clinitrak.notification.config;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.JwtParser;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.annotation.web.configurers.AbstractHttpConfigurer;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Configuration de la sécurité Spring Security pour le notification-service.
 * L'endpoint SSE est accessible sans authentification lourde (le userId est passé en param).
 * Tous les autres endpoints requièrent un JWT valide.
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    @Value("${clinitrak.security.jwt.secret:}")
    private String jwtSecret;

    /** Clé publique Ed25519 (X.509 DER Base64) ; si non vide, seule la signature EdDSA est acceptée. */
    @Value("${clinitrak.security.jwt.public-key:}")
    private String jwtPublicKey;

    /**
     * Configure la chaîne de filtres de sécurité.
     *
     * @param http configuration HttpSecurity
     * @return SecurityFilterChain configuré
     * @throws Exception en cas d'erreur de configuration
     */
    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        return http
                .csrf(AbstractHttpConfigurer::disable)
                .sessionManagement(sm -> sm.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers("/api-docs/**", "/swagger-ui/**", "/swagger-ui.html").permitAll()
                        .requestMatchers("/actuator/health", "/actuator/info").permitAll()
                        .anyRequest().authenticated())
                .addFilterBefore(new JwtAuthFilter(JwtVerifierFactory.parser(jwtSecret, jwtPublicKey)), UsernamePasswordAuthenticationFilter.class)
                .build();
    }

    /**
     * Filtre JWT interne qui valide le token Bearer et peuple le SecurityContext.
     */
    @Slf4j
    @RequiredArgsConstructor
    static class JwtAuthFilter extends OncePerRequestFilter {

        private final JwtParser parser;

        @Override
        protected void doFilterInternal(HttpServletRequest request,
                                        HttpServletResponse response,
                                        FilterChain filterChain) throws ServletException, IOException {
            String authHeader = request.getHeader(HttpHeaders.AUTHORIZATION);
            if (authHeader == null || !authHeader.startsWith("Bearer ")) {
                filterChain.doFilter(request, response);
                return;
            }

            String token = authHeader.substring(7);
            try {
                Claims claims = parser
                        .parseSignedClaims(token)
                        .getPayload();

                String email = claims.getSubject();
                List<?> rawRoles = claims.get("roles", List.class);
                List<SimpleGrantedAuthority> authorities = rawRoles == null ? List.of() :
                        rawRoles.stream()
                                .map(r -> new SimpleGrantedAuthority(r.toString()))
                                .collect(Collectors.toList());

                UsernamePasswordAuthenticationToken authentication =
                        new UsernamePasswordAuthenticationToken(email, null, authorities);
                String userClaim = claims.get("userId", String.class);
                UUID userId = null;
                try {
                    userId = userClaim == null ? null : UUID.fromString(userClaim);
                } catch (IllegalArgumentException ignored) {
                    // claim illisible : traité comme absent
                }
                authentication.setDetails(new CallerIdentity(userId, claims.get("tenantId", String.class)));
                SecurityContextHolder.getContext().setAuthentication(authentication);

            } catch (JwtException ex) {
                log.warn("Token JWT invalide dans le notification-service : {}", ex.getMessage());
            }

            filterChain.doFilter(request, response);
        }
    }
}
