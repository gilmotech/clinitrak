package be.clinitrak.billing.crypto;

import be.clinitrak.billing.exception.BillingException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.SecureRandom;
import java.util.Base64;

/**
 * Chiffre les secrets stockés (jetons des destinations d'export) en AES-256-GCM ; un IV aléatoire est placé devant le chiffré
 * (Base64). La clé vient de {@code clinitrak.billing.secret-key} (32 caractères). Sans clé, aucun secret ne peut être enregistré :
 * on refuse plutôt que de stocker en clair. Les valeurs ne sont jamais journalisées.
 */
@Component
public class SecretCipher {

    private static final int IV_BYTES = 12;
    private static final int TAG_BITS = 128;
    private static final SecureRandom RANDOM = new SecureRandom();

    private final SecretKeySpec key;

    /** @param secret clé de 32 caractères, ou vide si non configurée */
    public SecretCipher(@Value("${clinitrak.billing.secret-key:}") String secret) {
        if (secret == null || secret.isBlank()) {
            this.key = null;
        } else if (secret.getBytes(StandardCharsets.UTF_8).length != 32) {
            throw new IllegalStateException("BILLING_SECRET_KEY doit faire exactement 32 caractères (AES-256)");
        } else {
            this.key = new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "AES");
        }
    }

    /** @return vrai si une clé est configurée */
    public boolean configured() {
        return key != null;
    }

    /**
     * @param plain secret en clair
     * @return Base64(IV + chiffré)
     * @throws BillingException 409 si aucune clé n'est configurée
     */
    public String encrypt(String plain) {
        requireKey();
        try {
            byte[] iv = new byte[IV_BYTES];
            RANDOM.nextBytes(iv);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, iv));
            byte[] enc = cipher.doFinal(plain.getBytes(StandardCharsets.UTF_8));
            byte[] out = new byte[iv.length + enc.length];
            System.arraycopy(iv, 0, out, 0, iv.length);
            System.arraycopy(enc, 0, out, iv.length, enc.length);
            return Base64.getEncoder().encodeToString(out);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Chiffrement impossible", e);
        }
    }

    /**
     * @param stored valeur produite par {@link #encrypt}
     * @return le secret en clair
     * @throws BillingException 409 si la clé est absente ou ne correspond plus (clé changée)
     */
    public String decrypt(String stored) {
        requireKey();
        try {
            byte[] all = Base64.getDecoder().decode(stored);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(TAG_BITS, all, 0, IV_BYTES));
            return new String(cipher.doFinal(all, IV_BYTES, all.length - IV_BYTES), StandardCharsets.UTF_8);
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            throw new BillingException("Jeton illisible : la clé BILLING_SECRET_KEY a changé, ressaisissez le jeton de la destination",
                HttpStatus.CONFLICT);
        }
    }

    private void requireKey() {
        if (key == null) {
            throw new BillingException("BILLING_SECRET_KEY n'est pas configurée : impossible de stocker un jeton", HttpStatus.CONFLICT);
        }
    }
}
