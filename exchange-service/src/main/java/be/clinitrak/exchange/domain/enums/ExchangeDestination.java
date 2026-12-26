package be.clinitrak.exchange.domain.enums;

/**
 * Destination d'une demande d'échange, choisie par le demandeur externe dans le portail. Elle détermine qui traite la demande
 * et reste inchangée après la soumission.
 */
public enum ExchangeDestination {
    /** Demande traitée par le CTC (défaut) ; le CE ne voit que ce qui lui est attribué (lecture, messagerie, avis). */
    CTC,
    /** Demande adressée directement au comité d'éthique : file commune du CE, traitée par ses secrétaires et coordinateurs. */
    ETHICS_COMMITTEE
}
