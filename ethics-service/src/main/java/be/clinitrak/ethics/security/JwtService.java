package be.clinitrak.ethics.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.security.GeneralSecurityException;
import java.security.Key;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

/**
 * Service de validation des JWT pour le ethics-service (jjwt 0.12.x).
 *
 * <p>Ce service ne génère pas de tokens — il valide uniquement les tokens émis
 * par l'auth-service, en vérifiant la signature avec la clé publique Ed25519 de l'auth-service
 * (propriété {@code clinitrak.security.jwt.public-key}, X.509 DER en Base64, aucun repli HMAC)
 * ou, si elle est absente, avec le secret HMAC partagé historique.
 *
 * <ul>
 *   <li>Claims attendus : sub (email), tenantId (UUID), userId (UUID), roles (List)</li>
 *   <li>Algorithme : EdDSA (clé publique configurée) ou HS256 (mode historique)</li>
 * </ul>
 */
@Slf4j
@Service
public class JwtService {

    private final Key signingKey;
    private final PublicKey publicKey;

    /**
     * Crée le service JWT en mode HMAC historique (secret partagé avec l'auth-service).
     *
     * @param base64Secret secret encodé en Base64 (identique à l'auth-service)
     */
    public JwtService(String base64Secret) {
        this(base64Secret, "");
    }

    /**
     * Crée le service JWT. Si {@code base64PublicKey} est non vide, seuls les jetons EdDSA
     * signés par la clé privée correspondante sont acceptés (aucun repli HMAC) ; sinon le
     * secret HMAC partagé est utilisé.
     *
     * @param base64Secret    secret HMAC en Base64 (ignoré si la clé publique est fournie)
     * @param base64PublicKey clé publique Ed25519 X.509 DER en Base64, vide pour le mode HMAC
     * @throws IllegalStateException si la clé publique est illisible
     */
    @Autowired
    public JwtService(
        @Value("${clinitrak.security.jwt.secret:}") String base64Secret,
        @Value("${clinitrak.security.jwt.public-key:}") String base64PublicKey
    ) {
        if (base64PublicKey != null && !base64PublicKey.isBlank()) {
            try {
                this.publicKey = KeyFactory.getInstance("Ed25519").generatePublic(
                    new X509EncodedKeySpec(Base64.getDecoder().decode(base64PublicKey.trim())));
            } catch (GeneralSecurityException | IllegalArgumentException e) {
                throw new IllegalStateException("Clé publique JWT (clinitrak.security.jwt.public-key) illisible", e);
            }
            this.signingKey = publicKey;
        } else {
            this.publicKey = null;
            this.signingKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(base64Secret));
        }
    }

    /** Construit le parseur : clé publique seule (EdDSA) ou secret HMAC selon la configuration. */
    private io.jsonwebtoken.JwtParser parser() {
        return publicKey != null
            ? Jwts.parser().verifyWith(publicKey).build()
            : Jwts.parser().verifyWith((javax.crypto.SecretKey) signingKey).build();
    }

    /**
     * Valide un token JWT : vérifie la signature et l'expiration.
     *
     * @param token token JWT à valider
     * @return {@code true} si le token est valide et non expiré
     */
    public boolean isTokenValid(String token) {
        try {
            parser()
                .parseSignedClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            log.debug("JWT invalide : {}", e.getMessage());
            return false;
        }
    }

    /**
     * Extrait le sujet (email) du token.
     *
     * @param token token JWT valide
     * @return email de l'utilisateur
     */
    public String extractSubject(String token) {
        return extractClaim(token, Claims::getSubject);
    }

    /**
     * Extrait l'UUID du tenant depuis le token.
     *
     * @param token token JWT valide
     * @return UUID du tenant
     */
    public UUID extractTenantId(String token) {
        String tenantIdStr = extractClaim(token, claims -> claims.get("tenantId", String.class));
        return UUID.fromString(tenantIdStr);
    }

    /**
     * Extrait l'UUID de l'utilisateur depuis le token.
     *
     * @param token token JWT valide
     * @return UUID de l'utilisateur
     */
    public UUID extractUserId(String token) {
        String userIdStr = extractClaim(token, claims -> claims.get("userId", String.class));
        return UUID.fromString(userIdStr);
    }

    /**
     * Extrait la liste des rôles depuis le token.
     *
     * @param token token JWT valide
     * @return liste des rôles (ex: ["ROLE_CE_COORDINATOR", "ROLE_ADMIN_TENANT"])
     */
    @SuppressWarnings("unchecked")
    public List<String> extractRoles(String token) {
        return extractClaim(token, claims -> (List<String>) claims.get("roles"));
    }

    /**
     * Extrait les modules vendables actifs du tenant (claim {@code modules}).
     *
     * @param token token JWT valide
     * @return codes des modules ; vide si la claim est absente (ancien token)
     */
    public java.util.Set<String> extractModules(String token) {
        Object raw = extractClaim(token, claims -> claims.get("modules"));
        if (raw instanceof java.util.List<?> list) {
            return list.stream().filter(String.class::isInstance).map(String.class::cast)
                .collect(java.util.stream.Collectors.toUnmodifiableSet());
        }
        return java.util.Set.of();
    }

    /**
     * Extrait un claim spécifique du token via une fonction de résolution.
     *
     * @param token          token JWT
     * @param claimsResolver fonction d'extraction du claim
     * @param <T>            type du claim retourné
     * @return valeur du claim extrait
     */
    private <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
        Claims claims = parser()
            .parseSignedClaims(token)
            .getPayload();
        return claimsResolver.apply(claims);
    }
}
