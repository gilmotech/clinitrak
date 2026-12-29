package be.clinitrak.billing.exception;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.net.URI;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;

/** Erreurs au format RFC 7807. */
@Slf4j
@RestControllerAdvice
public class GlobalExceptionHandler {

    private static final String TYPE_BASE = "https://clinitrak.be/errors/";

    /** Erreur métier. */
    @ExceptionHandler(BillingException.class)
    public ProblemDetail handleBilling(BillingException ex) {
        return problem(ex.getStatus(), "Erreur de facturation", "billing-error", ex.getMessage());
    }

    /** Validation des DTOs. */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ProblemDetail handleValidation(MethodArgumentNotValidException ex) {
        Map<String, String> errors = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors().forEach(fe ->
            errors.putIfAbsent(fe.getField(), fe.getDefaultMessage() != null ? fe.getDefaultMessage() : "Valeur invalide"));
        ProblemDetail p = problem(HttpStatus.BAD_REQUEST, "Erreur de validation", "validation-error",
            "La requête contient des champs invalides");
        p.setProperty("errors", errors);
        return p;
    }

    /** Droits insuffisants. */
    @ExceptionHandler(AccessDeniedException.class)
    public ProblemDetail handleDenied(AccessDeniedException ex) {
        return problem(HttpStatus.FORBIDDEN, "Accès refusé", "access-denied", "Accès refusé");
    }

    /** Conflit d'édition concurrente. */
    @ExceptionHandler(org.springframework.orm.ObjectOptimisticLockingFailureException.class)
    public ProblemDetail handleLock(Exception ex) {
        return problem(HttpStatus.CONFLICT, "Conflit", "conflict", "La facture a été modifiée entre-temps, rechargez-la");
    }

    /** Tout le reste. */
    @ExceptionHandler(Exception.class)
    public ProblemDetail handleOther(Exception ex) {
        log.error("Erreur inattendue dans le billing-service", ex);
        return problem(HttpStatus.INTERNAL_SERVER_ERROR, "Erreur interne", "internal-error", "Une erreur interne est survenue");
    }

    private static ProblemDetail problem(HttpStatus status, String title, String type, String detail) {
        ProblemDetail p = ProblemDetail.forStatusAndDetail(status, detail);
        p.setTitle(title);
        p.setType(URI.create(TYPE_BASE + type));
        p.setProperty("timestamp", Instant.now());
        return p;
    }
}
