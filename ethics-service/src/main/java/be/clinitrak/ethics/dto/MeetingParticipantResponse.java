package be.clinitrak.ethics.dto;

/**
 * Participant convoqué à une réunion.
 *
 * @param member  membre du comité
 * @param present présence constatée (null avant la réunion)
 */
public record MeetingParticipantResponse(CommitteeMemberResponse member, Boolean present) {}
