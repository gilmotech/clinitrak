package be.clinitrak.auth.controller;

import be.clinitrak.auth.dto.InvitationAcceptRequest;
import be.clinitrak.auth.dto.InvitationRequest;
import be.clinitrak.auth.dto.InvitationResponse;
import be.clinitrak.auth.service.InvitationService;
import be.clinitrak.auth.tenant.TenantContext;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;
import java.util.UUID;

/** Invitation et activation de comptes utilisateurs. */
@RestController
@RequestMapping("/api/v1")
@RequiredArgsConstructor
@Tag(name = "Invitations", description = "Invitation d'utilisateurs par lien à usage unique")
public class InvitationController {

    private final InvitationService invitationService;

    /**
     * Invite un utilisateur : SUPER_ADMIN (tout tenant) ou ADMIN_TENANT (son propre tenant).
     *
     * @param tenantId tenant d'accueil
     * @param request  invité et rôles
     * @param auth     authentification courante
     * @return 201 avec l'invitation (sans jeton)
     */
    @Operation(summary = "Inviter un utilisateur")
    @PostMapping("/tenants/{tenantId}/invitations")
    @PreAuthorize("hasAnyRole('SUPER_ADMIN','ADMIN_TENANT')")
    public ResponseEntity<InvitationResponse> invite(@PathVariable UUID tenantId,
                                                     @Valid @RequestBody InvitationRequest request,
                                                     Authentication auth) {
        boolean superAdmin = auth.getAuthorities().stream().anyMatch(a -> a.getAuthority().equals("ROLE_SUPER_ADMIN"));
        if (!superAdmin && !tenantId.toString().equals(TenantContext.getTenantId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Accès refusé à ce tenant");
        }
        return ResponseEntity.status(HttpStatus.CREATED).body(invitationService.invite(tenantId, request, auth.getName()));
    }

    /**
     * Accepte une invitation (public : le jeton fait foi).
     *
     * @param request jeton et mot de passe
     * @return email du compte créé
     */
    @Operation(summary = "Accepter une invitation et créer son compte")
    @PostMapping("/auth/invitations/accept")
    public ResponseEntity<Map<String, String>> accept(@Valid @RequestBody InvitationAcceptRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of("email", invitationService.accept(request)));
    }
}
