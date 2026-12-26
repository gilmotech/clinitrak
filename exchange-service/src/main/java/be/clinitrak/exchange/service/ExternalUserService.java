package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExternalUser;
import be.clinitrak.exchange.domain.repository.ExternalUserRepository;
import be.clinitrak.exchange.dto.*;
import be.clinitrak.exchange.exception.ExchangeException;
import be.clinitrak.exchange.exception.ExchangeNotFoundException;
import be.clinitrak.exchange.security.ExchangeJwtService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Service métier pour la gestion des utilisateurs externes du portail d'échange.
 *
 * <p>Gère l'inscription, la vérification d'email et la connexion des utilisateurs
 * externes (firmes, investigateurs, demandeurs CE).
 */
@Slf4j
@Service
public class ExternalUserService {

    /** Message unique pour un compte inconnu ou un mot de passe faux (évite de révéler quels e-mails existent). */
    private static final String BAD_CREDENTIALS = "Identifiants incorrects";

    private final ExternalUserRepository externalUserRepository;
    private final PasswordEncoder passwordEncoder;
    private final ExchangeJwtService exchangeJwtService;
    private final ExternalUserMailer mailer;
    private final Duration tokenTtl;

    /** Délai minimal entre deux renvois pour une même adresse (limite de débit simple, en mémoire). */
    static final Duration RESEND_COOLDOWN = Duration.ofSeconds(60);
    private static final int COOLDOWN_MAP_MAX = 10_000;
    private final ConcurrentHashMap<String, Instant> lastResend = new ConcurrentHashMap<>();

    /**
     * @param externalUserRepository dépôt des comptes externes
     * @param passwordEncoder        encodeur BCrypt
     * @param exchangeJwtService     émetteur du JWT externe
     * @param mailer                 envoi du courriel de vérification
     * @param tokenTtl               durée de validité du jeton ({@code clinitrak.exchange.verification-token-ttl})
     */
    public ExternalUserService(ExternalUserRepository externalUserRepository, PasswordEncoder passwordEncoder,
                               ExchangeJwtService exchangeJwtService, ExternalUserMailer mailer,
                               @Value("${clinitrak.exchange.verification-token-ttl:24h}") Duration tokenTtl) {
        this.externalUserRepository = externalUserRepository;
        this.passwordEncoder = passwordEncoder;
        this.exchangeJwtService = exchangeJwtService;
        this.mailer = mailer;
        this.tokenTtl = tokenTtl;
    }

    /**
     * Enregistre un nouvel utilisateur externe.
     *
     * <p>Vérifie l'unicité de l'email, hache le mot de passe en BCrypt,
     * génère un token de vérification d'email et sauvegarde l'utilisateur.
     * Le courriel de vérification est envoyé après validation de la transaction, de façon asynchrone ;
     * une panne SMTP n'annule pas l'inscription (voir {@link #resendVerification(String)}).
     *
     * @param req données d'enregistrement
     * @return représentation de l'utilisateur créé
     * @throws ExchangeException si l'email est déjà utilisé
     */
    @Transactional
    public ExternalUserResponse register(ExternalUserRegisterRequest req) {
        if (externalUserRepository.existsByEmailIgnoreCaseAndDeletedFalse(req.email())) {
            throw new ExchangeException("Un compte existe déjà avec l'email : " + req.email());
        }

        String verificationToken = UUID.randomUUID().toString();
        String hashedPassword = passwordEncoder.encode(req.password());

        ExternalUser user = new ExternalUser();
        user.setEmail(req.email().toLowerCase().trim());
        user.setFirstName(req.firstName());
        user.setLastName(req.lastName());
        user.setOrganization(req.organization());
        user.setRole(req.role());
        user.setPasswordHash(hashedPassword);
        user.setVerifiedEmail(false);
        user.setEmailVerificationToken(verificationToken);
        user.setEmailVerificationExpiresAt(LocalDateTime.now().plus(tokenTtl));
        user.setCreatedAtLocal(LocalDateTime.now());

        ExternalUser saved = externalUserRepository.save(user);

        log.info("Compte externe {} créé", saved.getId());
        sendAfterCommit(saved.getEmail(), saved.getFirstName(), verificationToken);

        return toResponse(saved);
    }

    /**
     * Connecte un utilisateur externe et génère un JWT externe.
     *
     * @param req données de connexion
     * @return token JWT externe et informations de l'utilisateur
     * @throws ExchangeNotFoundException si l'utilisateur n'existe pas
     * @throws ExchangeException         si le mot de passe est incorrect ou l'email non vérifié
     */
    @Transactional(readOnly = true)
    public ExternalUserLoginResponse login(ExternalUserLoginRequest req) {
        ExternalUser user = externalUserRepository
            .findByEmailIgnoreCaseAndDeletedFalse(req.email())
            .orElseThrow(() -> new ExchangeException(BAD_CREDENTIALS, org.springframework.http.HttpStatus.UNAUTHORIZED));

        if (!passwordEncoder.matches(req.password(), user.getPasswordHash())) {
            throw new ExchangeException(BAD_CREDENTIALS, org.springframework.http.HttpStatus.UNAUTHORIZED);
        }

        if (!user.isVerifiedEmail()) {
            throw new ExchangeException("Email non vérifié. Veuillez vérifier votre boîte email.");
        }

        String token = exchangeJwtService.generateToken(
            user.getId(),
            user.getEmail(),
            user.getRole().name()
        );

        return new ExternalUserLoginResponse(token, "Bearer", toResponse(user));
    }

    /**
     * Vérifie l'email d'un utilisateur externe via son token de vérification.
     *
     * @param token token de vérification envoyé par email
     * @return représentation de l'utilisateur mis à jour
     * @throws ExchangeNotFoundException si le token est invalide ou déjà utilisé
     */
    @Transactional
    public ExternalUserResponse verifyEmail(String token) {
        ExternalUser user = externalUserRepository
            .findByEmailVerificationTokenAndDeletedFalse(token)
            .orElseThrow(() -> new ExchangeNotFoundException(
                "Token de vérification invalide ou déjà utilisé"));

        LocalDateTime expiresAt = user.getEmailVerificationExpiresAt();
        if (expiresAt == null || expiresAt.isBefore(LocalDateTime.now())) {
            // Jeton périmé : on l'invalide, l'utilisateur doit en demander un nouveau.
            user.setEmailVerificationToken(null);
            user.setEmailVerificationExpiresAt(null);
            externalUserRepository.save(user);
            throw new ExchangeNotFoundException("Token de vérification invalide ou déjà utilisé");
        }

        user.setVerifiedEmail(true);
        user.setEmailVerificationToken(null);
        user.setEmailVerificationExpiresAt(null);
        ExternalUser saved = externalUserRepository.save(user);

        log.info("E-mail vérifié pour le compte externe {}", saved.getId());
        return toResponse(saved);
    }

    /**
     * Renvoie le courriel de vérification d'un compte non vérifié, avec un nouveau jeton (l'ancien est invalidé).
     *
     * <p>Ne révèle rien : adresse inconnue, compte déjà vérifié ou renvoi trop rapproché ne produisent ni erreur ni
     * différence visible pour l'appelant (réponse neutre côté contrôleur). Un seul renvoi par adresse et par
     * 60 secondes.
     *
     * @param email adresse saisie par l'appelant
     */
    @Transactional
    public void resendVerification(String email) {
        String normalized = email.toLowerCase().trim();
        Instant now = Instant.now();
        if (lastResend.size() > COOLDOWN_MAP_MAX) {
            lastResend.values().removeIf(t -> t.plus(RESEND_COOLDOWN).isBefore(now));
        }
        Instant previous = lastResend.putIfAbsent(normalized, now);
        if (previous != null) {
            if (previous.plus(RESEND_COOLDOWN).isAfter(now)) {
                return;
            }
            lastResend.put(normalized, now);
        }

        externalUserRepository.findByEmailIgnoreCaseAndDeletedFalse(normalized)
            .filter(u -> !u.isVerifiedEmail())
            .ifPresent(u -> {
                String token = UUID.randomUUID().toString();
                u.setEmailVerificationToken(token);
                u.setEmailVerificationExpiresAt(LocalDateTime.now().plus(tokenTtl));
                externalUserRepository.save(u);
                sendAfterCommit(u.getEmail(), u.getFirstName(), token);
            });
    }

    /** Déclenche l'envoi après validation de la transaction (ou immédiatement hors transaction). */
    private void sendAfterCommit(String email, String firstName, String token) {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    mailer.sendVerification(email, firstName, token);
                }
            });
        } else {
            mailer.sendVerification(email, firstName, token);
        }
    }

    /**
     * Convertit une entité {@link ExternalUser} en DTO de réponse.
     *
     * @param user entité utilisateur externe
     * @return DTO de réponse
     */
    private ExternalUserResponse toResponse(ExternalUser user) {
        return new ExternalUserResponse(
            user.getId(),
            user.getEmail(),
            user.getFirstName(),
            user.getLastName(),
            user.getOrganization(),
            user.getRole(),
            user.getRole().getLabel(),
            user.isVerifiedEmail(),
            user.getCreatedAt() != null
                ? java.time.LocalDateTime.ofInstant(user.getCreatedAt(), java.time.ZoneId.systemDefault())
                : null
        );
    }
}
