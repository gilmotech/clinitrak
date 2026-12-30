package be.clinitrak.ctc.service;

import be.clinitrak.ctc.exception.CtcException;
import org.springframework.http.HttpStatus;

import java.util.Set;

/**
 * Règles communes de changement de statut des objets CTC.
 *
 * <p>Règle v1 : toute transition est permise tant que le statut courant n'est pas
 * terminal ; un statut terminal est définitif (409 Conflict). Un statut identique
 * est accepté sans effet.
 */
final class StatusRules {

    private StatusRules() {
    }

    /**
     * Vérifie qu'une transition de statut est autorisée.
     *
     * @param from     statut courant
     * @param to       statut demandé
     * @param terminal statuts terminaux (définitifs)
     * @param label    nom de l'objet pour le message d'erreur
     * @param <E>      type d'énumération du statut
     * @return {@code true} si le statut change réellement, {@code false} si inchangé
     * @throws CtcException 409 si le statut courant est terminal et que le statut change
     */
    static <E extends Enum<E>> boolean check(E from, E to, Set<E> terminal, String label) {
        if (from == to) {
            return false;
        }
        if (terminal.contains(from)) {
            throw new CtcException(label + " au statut final (" + from + ") : changement de statut impossible",
                HttpStatus.CONFLICT);
        }
        return true;
    }

    /**
     * Vérifie qu'un objet peut encore être modifié.
     *
     * @param status    statut courant
     * @param immutable statuts pour lesquels la modification est refusée
     * @param label     nom de l'objet pour le message d'erreur
     * @param <E>       type d'énumération du statut
     * @throws CtcException 409 si l'objet n'est plus modifiable
     */
    static <E extends Enum<E>> void assertEditable(E status, Set<E> immutable, String label) {
        if (immutable.contains(status)) {
            throw new CtcException(label + " au statut " + status + " : modification impossible", HttpStatus.CONFLICT);
        }
    }
}
