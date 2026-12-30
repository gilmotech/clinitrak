package be.clinitrak.auth.license;

/** Licence illisible, mal signée ou incohérente (mappée sur HTTP 400). */
public class InvalidLicenseException extends RuntimeException {

    public InvalidLicenseException(String message) {
        super(message);
    }

    public InvalidLicenseException(String message, Throwable cause) {
        super(message, cause);
    }
}
