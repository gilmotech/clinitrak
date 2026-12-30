package be.clinitrak.ethics.exception;

/**
 * Exception métier générique pour le ethics-service.
 *
 * <p>Levée pour les violations des règles métier (ex: numéro CE dupliqué,
 * transition de décision invalide, tenant non résolu).
 *
 * <p>Mappée sur un HTTP 400 Bad Request par le {@link GlobalExceptionHandler}.
 */
public class EthicsException extends RuntimeException {

    private final org.springframework.http.HttpStatus status;

    /**
     * Crée une exception avec un message descriptif de la règle métier violée.
     *
     * @param message description de l'erreur métier
     */
    public EthicsException(String message) {
        super(message);
        this.status = org.springframework.http.HttpStatus.BAD_REQUEST;
    }

    /**
     * Crée une exception avec un statut HTTP spécifique (ex : 409 pour un état final).
     *
     * @param message description de l'erreur métier
     * @param status  statut HTTP à retourner
     */
    public EthicsException(String message, org.springframework.http.HttpStatus status) {
        super(message);
        this.status = status;
    }

    /**
     * Retourne le statut HTTP associé.
     *
     * @return statut HTTP (400 par défaut)
     */
    public org.springframework.http.HttpStatus getStatus() {
        return status;
    }

    /**
     * Crée une exception avec message et cause.
     *
     * @param message description de l'erreur métier
     * @param cause   exception d'origine
     */
    public EthicsException(String message, Throwable cause) {
        super(message, cause);
        this.status = org.springframework.http.HttpStatus.BAD_REQUEST;
    }
}
