package be.clinitrak.ethics.controller;

import be.clinitrak.ethics.dto.*;
import be.clinitrak.ethics.service.CommitteeService;
import be.clinitrak.ethics.service.MeetingDossierService;
import be.clinitrak.ethics.service.MeetingService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

/**
 * Experts du comité, affectations aux avis, documents des avis, participants et dossier de séance.
 * Lecture : secrétariat et coordination ; gestion des membres et suppressions : coordination.
 */
@RestController
@RequestMapping("/api/v1/ethics")
@RequiredArgsConstructor
@Tag(name = "Comité — experts et dossier de séance")
public class CommitteeController {

    private final CommitteeService committeeService;
    private final MeetingService meetingService;
    private final MeetingDossierService dossierService;

    /** @param includeInactive inclure les membres désactivés @return membres et experts */
    @GetMapping("/committee/members")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Lister les membres et experts du comité")
    public List<CommitteeMemberResponse> listMembers(@RequestParam(defaultValue = "false") boolean includeInactive) {
        return committeeService.listMembers(includeInactive);
    }

    /** @param request membre @return 201 avec le membre */
    @PostMapping("/committee/members")
    @PreAuthorize("hasAnyRole('CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Ajouter un membre ou un expert")
    public ResponseEntity<CommitteeMemberResponse> createMember(@Valid @RequestBody CommitteeMemberRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(committeeService.createMember(request));
    }

    /** @param id membre @param request valeurs @return membre modifié */
    @PutMapping("/committee/members/{id}")
    @PreAuthorize("hasAnyRole('CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Modifier un membre ou un expert")
    public CommitteeMemberResponse updateMember(@PathVariable UUID id, @Valid @RequestBody CommitteeMemberRequest request) {
        return committeeService.updateMember(id, request);
    }

    /** @param id membre @return 204 */
    @DeleteMapping("/committee/members/{id}")
    @PreAuthorize("hasAnyRole('CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Retirer un membre (suppression logique)")
    public ResponseEntity<Void> deleteMember(@PathVariable UUID id) {
        committeeService.deleteMember(id);
        return ResponseEntity.noContent().build();
    }

    /** @param reviewId avis @return experts affectés */
    @GetMapping("/reviews/{reviewId}/assignments")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Experts affectés à un avis")
    public List<ReviewAssignmentResponse> listAssignments(@PathVariable UUID reviewId) {
        return committeeService.listAssignments(reviewId);
    }

    /** @param reviewId avis @param request membre et rôle @return 201 */
    @PostMapping("/reviews/{reviewId}/assignments")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Affecter un membre ou un expert à un avis (un seul rapporteur)")
    public ResponseEntity<ReviewAssignmentResponse> assign(@PathVariable UUID reviewId, @Valid @RequestBody ReviewAssignmentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(committeeService.assign(reviewId, request));
    }

    /** @param reviewId avis @param assignmentId affectation @return 204 */
    @DeleteMapping("/reviews/{reviewId}/assignments/{assignmentId}")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Retirer une affectation")
    public ResponseEntity<Void> unassign(@PathVariable UUID reviewId, @PathVariable UUID assignmentId) {
        committeeService.unassign(reviewId, assignmentId);
        return ResponseEntity.noContent().build();
    }

    /** @param reviewId avis @return documents de l'avis */
    @GetMapping("/reviews/{reviewId}/documents")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Documents d'un avis (références vers document-service)")
    public List<ReviewDocumentResponse> listDocuments(@PathVariable UUID reviewId) {
        return committeeService.listDocuments(reviewId);
    }

    /** @param reviewId avis @param request document @return 201 */
    @PostMapping("/reviews/{reviewId}/documents")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Rattacher un document de document-service à un avis")
    public ResponseEntity<ReviewDocumentResponse> attachDocument(@PathVariable UUID reviewId, @Valid @RequestBody ReviewDocumentRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(committeeService.attachDocument(reviewId, request));
    }

    /** @param reviewId avis @param documentRefId référence @return 204 */
    @DeleteMapping("/reviews/{reviewId}/documents/{documentRefId}")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Détacher un document d'un avis")
    public ResponseEntity<Void> detachDocument(@PathVariable UUID reviewId, @PathVariable UUID documentRefId) {
        committeeService.detachDocument(reviewId, documentRefId);
        return ResponseEntity.noContent().build();
    }

    /** @param meetingId réunion @return participants */
    @GetMapping("/meetings/{meetingId}/participants")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Membres convoqués à une réunion")
    public List<MeetingParticipantResponse> listParticipants(@PathVariable UUID meetingId) {
        return committeeService.listParticipants(meetingId);
    }

    /** @param meetingId réunion @param request membre @return 201 */
    @PostMapping("/meetings/{meetingId}/participants")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Convoquer un membre")
    public ResponseEntity<MeetingParticipantResponse> addParticipant(@PathVariable UUID meetingId, @Valid @RequestBody MeetingParticipantRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(committeeService.addParticipant(meetingId, request));
    }

    /** @param meetingId réunion @param memberId membre @param request présence @return participant */
    @PatchMapping("/meetings/{meetingId}/participants/{memberId}/presence")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Enregistrer la présence d'un participant")
    public MeetingParticipantResponse setPresence(@PathVariable UUID meetingId, @PathVariable UUID memberId, @Valid @RequestBody PresenceRequest request) {
        return committeeService.setPresence(meetingId, memberId, request);
    }

    /** @param meetingId réunion @param memberId membre @return 204 */
    @DeleteMapping("/meetings/{meetingId}/participants/{memberId}")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Retirer un participant")
    public ResponseEntity<Void> removeParticipant(@PathVariable UUID meetingId, @PathVariable UUID memberId) {
        committeeService.removeParticipant(meetingId, memberId);
        return ResponseEntity.noContent().build();
    }

    /** @param meetingId réunion @param itemId point @param request valeurs @return point modifié */
    @PutMapping("/meetings/{meetingId}/agenda/{itemId}")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Modifier un point d'ordre du jour (rang, avis lié…)")
    public AgendaItemResponse updateAgendaItem(@PathVariable UUID meetingId, @PathVariable UUID itemId, @Valid @RequestBody AgendaItemUpdateRequest request) {
        return meetingService.updateAgendaItem(meetingId, itemId, request);
    }

    /** @param meetingId réunion @param itemId point @return 204 */
    @DeleteMapping("/meetings/{meetingId}/agenda/{itemId}")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Retirer un point de l'ordre du jour")
    public ResponseEntity<Void> deleteAgendaItem(@PathVariable UUID meetingId, @PathVariable UUID itemId) {
        meetingService.deleteAgendaItem(meetingId, itemId);
        return ResponseEntity.noContent().build();
    }

    /** @param meetingId réunion @param itemId point @param request décision @return point */
    @PatchMapping("/meetings/{meetingId}/agenda/{itemId}/decision")
    @PreAuthorize("hasAnyRole('CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Consigner la décision prise en séance pour un point")
    public AgendaItemResponse recordDecision(@PathVariable UUID meetingId, @PathVariable UUID itemId, @Valid @RequestBody AgendaItemDecisionRequest request) {
        return meetingService.recordAgendaDecision(meetingId, itemId, request);
    }

    /** @param meetingId réunion @return dossier de séance (points, avis, experts, documents) */
    @GetMapping("/meetings/{meetingId}/dossier")
    @PreAuthorize("hasAnyRole('CE_SECRETARY', 'CE_COORDINATOR', 'ADMIN_TENANT', 'SUPER_ADMIN')")
    @Operation(summary = "Dossier de séance", description = "Ordre du jour avec avis (n° CE), experts et documents par point")
    public MeetingDossierResponse dossier(@PathVariable UUID meetingId) {
        return dossierService.getDossier(meetingId);
    }
}
