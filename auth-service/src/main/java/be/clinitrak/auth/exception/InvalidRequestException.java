package be.clinitrak.auth.exception;

/** Requête métier invalide (mappée sur HTTP 400 par {@link GlobalExceptionHandler}). */
public class InvalidRequestException extends RuntimeException {

    public InvalidRequestException(String message) {
        super(message);
    }
}
