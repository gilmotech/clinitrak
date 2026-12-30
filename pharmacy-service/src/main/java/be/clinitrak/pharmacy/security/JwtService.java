package be.clinitrak.pharmacy.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.security.KeyFactory;
import java.security.Key;
import java.security.PublicKey;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.List;
import java.util.UUID;
import java.util.function.Function;

/**
 * Service de validation des JWT pour le pharmacy-service (jjwt 0.12.x).
 *
 * <p>Ce service ne génère pas de tokens — il valide uniquement les tokens émis
 * par l'auth-service, en utilisant le même secret partagé.
 *
 * <ul>
 *   <li>Claims attendus : sub (email), tenantId (UUID), userId (UUID), roles (List)</li>
 *   <li>Algorithme : EdDSA (clé publique) ou HS256 (repli HMAC historique si aucune clé publique)</li>
 * </ul>
 */
@Slf4j
@Service
public class JwtService {

    private final Key verificationKey;

    /**
     * Mode HMAC historique (secret partagé avec l'auth-service).
     *
     * @param base64Secret secret encodé en Base64 (identique à l'auth-service)
     */
    public JwtService(String base64Secret) {
        this(base64Secret, "");
    }

    /**
     * Crée le service JWT. Si {@code base64PublicKey} est non vide, seuls les jetons EdDSA
     * vérifiables avec cette clé publique sont acceptés (aucun repli HMAC) ; sinon le secret
     * HMAC historique est utilisé.
     *
     * @param base64Secret    secret HMAC encodé en Base64 (utilisé seulement sans clé publique)
     * @param base64PublicKey clé publique Ed25519 (X.509 DER, Base64), vide pour le mode HMAC
     * @throws IllegalStateException si la clé publique ou le secret est illisible
     */
    @Autowired
    public JwtService(
        @Value("${clinitrak.security.jwt.secret:}") String base64Secret,
        @Value("${clinitrak.security.jwt.public-key:}") String base64PublicKey
    ) {
        if (base64PublicKey != null && !base64PublicKey.isBlank()) {
            this.verificationKey = parsePublicKey(base64PublicKey.trim());
        } else {
            if (base64Secret == null || base64Secret.isBlank()) {
                throw new IllegalStateException("clinitrak.security.jwt.secret ou public-key est requis");
            }
            this.verificationKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(base64Secret));
        }
    }

    private static PublicKey parsePublicKey(String base64) {
        try {
            return KeyFactory.getInstance("Ed25519")
                .generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(base64)));
        } catch (Exception e) {
            throw new IllegalStateException("clinitrak.security.jwt.public-key illisible (Ed25519 X.509 Base64 attendu)", e);
        }
    }

    private io.jsonwebtoken.JwtParser parser() {
        return verificationKey instanceof PublicKey pk
            ? Jwts.parser().verifyWith(pk).build()
            : Jwts.parser().verifyWith((javax.crypto.SecretKey) verificationKey).build();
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
     * @return liste des rôles (ex: ["ROLE_PHARMACIST", "ROLE_SUPER_ADMIN"])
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
