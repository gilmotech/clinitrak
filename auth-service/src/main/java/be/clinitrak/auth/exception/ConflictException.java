package be.clinitrak.auth.exception;

/** Opération incompatible avec l'état ou le mode courant (mappée sur HTTP 409 par {@link GlobalExceptionHandler}). */
public class ConflictException extends RuntimeException {

    public ConflictException(String message) {
        super(message);
    }
}
