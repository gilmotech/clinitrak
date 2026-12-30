package be.clinitrak.auth.service;

import be.clinitrak.auth.domain.entity.Invitation;
import be.clinitrak.auth.domain.entity.Role;
import be.clinitrak.auth.domain.entity.Tenant;
import be.clinitrak.auth.domain.entity.User;
import be.clinitrak.auth.domain.repository.InvitationRepository;
import be.clinitrak.auth.domain.repository.RoleRepository;
import be.clinitrak.auth.domain.repository.TenantRepository;
import be.clinitrak.auth.domain.repository.UserRepository;
import be.clinitrak.auth.dto.InvitationAcceptRequest;
import be.clinitrak.auth.dto.InvitationRequest;
import be.clinitrak.auth.dto.InvitationResponse;
import be.clinitrak.auth.exception.InvalidRequestException;
import be.clinitrak.auth.exception.ResourceNotFoundException;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Invitation d'utilisateurs : création d'un lien à usage unique (7 jours), envoi par email, puis création du
 * compte à l'acceptation. Le jeton n'est jamais stocké ni journalisé (SHA-256 seulement).
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class InvitationService {

    private static final String SUPER_ADMIN = "ROLE_SUPER_ADMIN";
    private static final String GENERIC_ERROR = "Invitation invalide ou expirée";
    private static final SecureRandom RANDOM = new SecureRandom();

    private final InvitationRepository invitationRepository;
    private final TenantRepository tenantRepository;
    private final RoleRepository roleRepository;
    private final UserRepository userRepository;
    private final PasswordEncoder passwordEncoder;
    private final InvitationMailer mailer;
    private final Clock clock;

    @Value("${clinitrak.invitations.ttl-days:7}")
    private long ttlDays = 7;

    /**
     * Crée (ou remplace) l'invitation d'un email dans un tenant et envoie le lien.
     *
     * @param tenantId  tenant d'accueil
     * @param request   invité et rôles
     * @param invitedBy auteur (email du JWT)
     * @return invitation créée
     * @throws ResourceNotFoundException si le tenant est inconnu
     * @throws InvalidRequestException   si l'email a déjà un compte, ou si un rôle est inconnu ou interdit
     */
    @Transactional
    public InvitationResponse invite(UUID tenantId, InvitationRequest request, String invitedBy) {
        Tenant tenant = tenantRepository.findById(tenantId).filter(Tenant::isActive)
            .orElseThrow(() -> new ResourceNotFoundException("Tenant introuvable : " + tenantId));
        String email = request.email().trim().toLowerCase();
        if (userRepository.existsByEmailIgnoreCaseAndTenantId(email, tenantId)) {
            throw new InvalidRequestException("Un compte existe déjà avec cet email dans ce tenant");
        }
        Set<String> roles = request.roles();
        if (roles.contains(SUPER_ADMIN)) {
            throw new InvalidRequestException("Le rôle " + SUPER_ADMIN + " ne peut pas être accordé par invitation");
        }
        for (String role : roles) {
            roleRepository.findByNameAndTenantId(role, null)
                .orElseThrow(() -> new InvalidRequestException("Rôle inconnu : " + role));
        }
        Instant now = clock.instant();
        invitationRepository.findOpen(tenantId, email).forEach(old -> old.setRevokedAt(now));

        byte[] raw = new byte[32];
        RANDOM.nextBytes(raw);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
        Invitation saved = invitationRepository.save(Invitation.builder()
            .tenantId(tenantId).email(email).firstName(request.firstName()).lastName(request.lastName())
            .roleNames(roles.stream().sorted().collect(Collectors.joining(",")))
            .tokenHash(sha256(token)).expiresAt(now.plus(Duration.ofDays(ttlDays))).invitedBy(invitedBy).build());

        boolean sent = mailer.send(tenantId, saved.getId(), email, request.firstName(), tenant.getName(), token);
        log.info("Invitation {} créée pour le tenant {} (email envoyé : {})", saved.getId(), tenant.getSlug(), sent);
        return new InvitationResponse(saved.getId(), email, roles.stream().sorted().toList(), saved.getExpiresAt(), sent);
    }

    /**
     * Accepte une invitation : crée l'utilisateur avec le mot de passe choisi.
     *
     * @param request jeton et mot de passe
     * @return email du compte créé
     * @throws InvalidRequestException si le jeton est inconnu, expiré, déjà utilisé ou révoqué (message unique)
     */
    @Transactional
    public String accept(InvitationAcceptRequest request) {
        Instant now = clock.instant();
        Invitation inv = invitationRepository.findByTokenHash(sha256(request.token()))
            .filter(i -> i.isPending(now)).orElseThrow(() -> new InvalidRequestException(GENERIC_ERROR));
        if (!tenantRepository.findById(inv.getTenantId()).map(Tenant::isActive).orElse(false)
            || userRepository.existsByEmailIgnoreCaseAndTenantId(inv.getEmail(), inv.getTenantId())) {
            throw new InvalidRequestException(GENERIC_ERROR);
        }
        Set<Role> roles = new HashSet<>();
        for (String name : inv.getRoleNames().split(",")) {
            roles.add(roleRepository.findByNameAndTenantId(name, null)
                .orElseThrow(() -> new InvalidRequestException(GENERIC_ERROR)));
        }
        userRepository.save(User.builder()
            .email(inv.getEmail()).passwordHash(passwordEncoder.encode(request.password()))
            .firstName(inv.getFirstName()).lastName(inv.getLastName()).tenantId(inv.getTenantId())
            .roles(roles).enabled(true).build());
        inv.setAcceptedAt(now);
        log.info("Invitation {} acceptée", inv.getId());
        return inv.getEmail();
    }

    private static String sha256(String value) {
        try {
            return HexFormat.of().formatHex(
                MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
