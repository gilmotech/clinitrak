package be.clinitrak.auth.security;

import io.jsonwebtoken.Claims;
import io.jsonwebtoken.JwtBuilder;
import io.jsonwebtoken.JwtException;
import io.jsonwebtoken.JwtParser;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.io.Decoders;
import io.jsonwebtoken.security.Keys;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.SecretKey;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import java.util.Base64;
import java.util.Date;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.function.Function;

/**
 * Service de génération et de validation des JWT (jjwt 0.12.x).
 *
 * <ul>
 *   <li>Access token : validité configurable (défaut 15 min), signé HS256</li>
 *   <li>Claims embarqués : sub (email), tenantId, userId, roles, modules</li>
 *   <li>Claim {@code modules} : codes triés des modules vendables actifs du tenant
 *       (ex : {@code ["CTC","ETHICS"]}). Absente = aucun droit sur les modules vendables.</li>
 * </ul>
 */
@Slf4j
@Service
public class JwtService {

    private final SecretKey signingKey;
    private final long accessTokenExpirationMs;
    /** Clé privée Ed25519 : seul auth-service signe ; null = mode HMAC historique. */
    private final PrivateKey privateKey;
    /** Clé publique Ed25519 de vérification ; null = mode HMAC historique. */
    private final PublicKey publicKey;

    /**
     * Mode HMAC historique (secret partagé avec tous les services).
     *
     * @param base64Secret            secret HMAC encodé en Base64
     * @param accessTokenExpirationMs durée de l'access token en millisecondes
     */
    public JwtService(String base64Secret, long accessTokenExpirationMs) {
        this(base64Secret, accessTokenExpirationMs, "", "");
    }

    /**
     * Mode asymétrique si {@code private-key} et {@code public-key} sont fournies : auth-service signe en EdDSA
     * (Ed25519) et les autres services ne détiennent que la clé publique ; sinon HMAC historique.
     *
     * @param base64Secret            secret HMAC (repli)
     * @param accessTokenExpirationMs durée de l'access token en millisecondes
     * @param base64PrivateKey        clé privée Ed25519 (PKCS#8, Base64) ou vide
     * @param base64PublicKey         clé publique Ed25519 (X.509, Base64) ou vide
     */
    @Autowired
    public JwtService(
        @Value("${clinitrak.security.jwt.secret}") String base64Secret,
        @Value("${clinitrak.security.jwt.access-token-expiration-ms:900000}") long accessTokenExpirationMs,
        @Value("${clinitrak.security.jwt.private-key:}") String base64PrivateKey,
        @Value("${clinitrak.security.jwt.public-key:}") String base64PublicKey
    ) {
        this.signingKey = Keys.hmacShaKeyFor(Decoders.BASE64.decode(base64Secret));
        this.accessTokenExpirationMs = accessTokenExpirationMs;
        boolean hasPrivate = base64PrivateKey != null && !base64PrivateKey.isBlank();
        boolean hasPublic = base64PublicKey != null && !base64PublicKey.isBlank();
        if (hasPrivate != hasPublic) {
            throw new IllegalStateException("clinitrak.security.jwt.private-key et public-key vont ensemble");
        }
        if (hasPrivate) {
            try {
                KeyFactory kf = KeyFactory.getInstance("Ed25519");
                this.privateKey = kf.generatePrivate(new PKCS8EncodedKeySpec(Base64.getDecoder().decode(base64PrivateKey.trim())));
                this.publicKey = kf.generatePublic(new X509EncodedKeySpec(Base64.getDecoder().decode(base64PublicKey.trim())));
            } catch (Exception e) {
                throw new IllegalStateException("Clés JWT Ed25519 illisibles", e);
            }
        } else {
            this.privateKey = null;
            this.publicKey = null;
        }
    }

    private JwtBuilder signed(JwtBuilder builder) {
        return privateKey != null ? builder.signWith(privateKey, Jwts.SIG.EdDSA) : builder.signWith(signingKey);
    }

    private JwtParser parser() {
        return publicKey != null
            ? Jwts.parser().verifyWith(publicKey).build()
            : Jwts.parser().verifyWith(signingKey).build();
    }

    /**
     * Génère un access token JWT pour un utilisateur.
     *
     * @param email    sujet (email de l'utilisateur)
     * @param userId   UUID de l'utilisateur
     * @param tenantId UUID du tenant courant
     * @param extraClaims claims additionnels (ex: roles)
     * @return JWT signé
     */
    public String generateAccessToken(String email, UUID userId, UUID tenantId, Map<String, Object> extraClaims) {
        return generateToken(email, userId, tenantId, extraClaims, accessTokenExpirationMs);
    }

    /**
     * Génère un JWT avec une durée de vie explicite (jetons de service).
     *
     * @param subject      sujet
     * @param userId       UUID porté par la claim {@code userId}
     * @param tenantId     tenant
     * @param extraClaims  claims additionnels
     * @param lifetimeMs   durée de vie en millisecondes
     * @return JWT signé
     */
    public String generateToken(String subject, UUID userId, UUID tenantId, Map<String, Object> extraClaims,
                                long lifetimeMs) {
        return signed(Jwts.builder())
            .claims(extraClaims)
            .subject(subject)
            .claim("userId", userId.toString())
            .claim("tenantId", tenantId.toString())
            .issuedAt(new Date())
            .expiration(new Date(System.currentTimeMillis() + lifetimeMs))
            .compact();
    }

    /**
     * Extrait le sujet (email) d'un token.
     *
     * @param token JWT à parser
     * @return sujet du token
     */
    public String extractSubject(String token) {
        return extractClaim(token, Claims::getSubject);
    }

    /**
     * Extrait le tenantId d'un token.
     *
     * @param token JWT à parser
     * @return UUID du tenant
     */
    public UUID extractTenantId(String token) {
        String tenantIdStr = extractClaim(token, claims -> claims.get("tenantId", String.class));
        return UUID.fromString(tenantIdStr);
    }

    /**
     * Extrait le userId d'un token.
     *
     * @param token JWT à parser
     * @return UUID de l'utilisateur
     */
    public UUID extractUserId(String token) {
        String userIdStr = extractClaim(token, claims -> claims.get("userId", String.class));
        return UUID.fromString(userIdStr);
    }

    /** Nom de la claim JWT listant les modules vendables actifs du tenant. */
    public static final String MODULES_CLAIM = "modules";

    /** Claim booléenne présente (vraie) quand la licence est en période de lecture seule. */
    public static final String READ_ONLY_CLAIM = "readOnly";

    /**
     * Extrait les modules vendables actifs d'un token.
     *
     * @param token JWT à parser
     * @return codes de modules ; liste vide si la claim est absente (anciens tokens) ou invalide
     */
    public List<String> extractModules(String token) {
        Object raw = extractClaim(token, claims -> claims.get(MODULES_CLAIM));
        if (raw instanceof List<?> list) {
            return list.stream().filter(String.class::isInstance).map(String.class::cast).toList();
        }
        return List.of();
    }

    /**
     * Valide un token JWT.
     *
     * @param token token à valider
     * @return true si le token est valide et non expiré
     */
    public boolean isTokenValid(String token) {
        try {
            parser().parseSignedClaims(token);
            return true;
        } catch (JwtException | IllegalArgumentException e) {
            log.debug("JWT invalide : {}", e.getMessage());
            return false;
        }
    }

    /**
     * Retourne la durée de validité de l'access token en secondes.
     *
     * @return durée en secondes
     */
    public long getAccessTokenExpirationSeconds() {
        return accessTokenExpirationMs / 1000;
    }

    private <T> T extractClaim(String token, Function<Claims, T> claimsResolver) {
        Claims claims = parser()
            .parseSignedClaims(token)
            .getPayload();
        return claimsResolver.apply(claims);
    }
}
