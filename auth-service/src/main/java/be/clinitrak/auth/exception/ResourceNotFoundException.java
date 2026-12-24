package be.clinitrak.auth.exception;

/** Ressource introuvable (mappée sur HTTP 404 par {@link GlobalExceptionHandler}). */
public class ResourceNotFoundException extends RuntimeException {

    public ResourceNotFoundException(String message) {
        super(message);
    }
}
