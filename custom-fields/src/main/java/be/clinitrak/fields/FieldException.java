package be.clinitrak.fields;

import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

/** Erreur liée aux champs configurables ; rendue en ProblemDetail par Spring (statut + détail). */
public class FieldException extends ResponseStatusException {

    /**
     * @param status statut HTTP
     * @param detail message pour l'appelant (jamais de valeur sensible)
     */
    public FieldException(HttpStatus status, String detail) {
        super(status, detail);
    }
}
