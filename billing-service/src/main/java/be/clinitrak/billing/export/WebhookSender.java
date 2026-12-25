package be.clinitrak.billing.export;

import be.clinitrak.billing.exception.BillingException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.InetAddress;
import java.net.URI;
import java.net.UnknownHostException;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.Locale;
import java.util.Set;

/**
 * Envoie un fichier d'export en HTTP POST vers une application externe. Protections : URL <b>https</b> obligatoire, adresses
 * loopback / liens locaux / réseaux privés / multicast refusées (SSRF) sauf si {@code allow-private-hosts} est activé (on-premise),
 * aucune redirection suivie, délais bornés, corps de réponse jamais relu ni journalisé. Limite connue : l'adresse est vérifiée
 * puis résolue à nouveau à la connexion (rebinding DNS) ; l'activation de {@code allow-private-hosts} est un choix d'administrateur.
 */
@Component
public class WebhookSender {

    /** Résultat d'une tentative d'envoi. */
    public record Result(boolean ok, Integer httpStatus, String error) {
    }

    private static final Set<String> FORBIDDEN_HEADERS = Set.of("host", "content-length", "content-type", "transfer-encoding",
        "connection", "expect", "upgrade", "te", "trailer", "x-clinitrak-filename");

    private final boolean allowPrivateHosts;
    private final HttpClient client = HttpClient.newBuilder()
        .followRedirects(HttpClient.Redirect.NEVER).connectTimeout(Duration.ofSeconds(10)).build();

    /** @param allowPrivateHosts autorise les hôtes privés (on-premise) */
    public WebhookSender(@Value("${clinitrak.billing.export.allow-private-hosts:false}") boolean allowPrivateHosts) {
        this.allowPrivateHosts = allowPrivateHosts;
    }

    /**
     * Vérifie qu'une URL de destination est acceptable.
     *
     * @param url URL saisie
     * @throws BillingException 400 si elle n'est pas en https, invalide, ou vise une adresse interdite
     */
    public void validateUrl(String url) {
        URI uri;
        try {
            uri = URI.create(url.trim());
        } catch (IllegalArgumentException e) {
            throw bad("URL invalide");
        }
        if (!"https".equalsIgnoreCase(uri.getScheme())) {
            throw bad("L'URL doit commencer par https://");
        }
        if (uri.getHost() == null || uri.getUserInfo() != null) {
            throw bad("URL invalide (hôte manquant ou identifiants dans l'URL)");
        }
        if (allowPrivateHosts) {
            return;
        }
        try {
            for (InetAddress a : InetAddress.getAllByName(uri.getHost())) {
                if (a.isAnyLocalAddress() || a.isLoopbackAddress() || a.isLinkLocalAddress() || a.isSiteLocalAddress()
                    || a.isMulticastAddress() || isUniqueLocalV6(a)) {
                    throw bad("Cette adresse est interne et n'est pas autorisée (réseau privé, localhost…)");
                }
            }
        } catch (UnknownHostException e) {
            throw bad("Hôte introuvable : " + uri.getHost());
        }
    }

    /** Vrai pour les adresses IPv6 locales uniques fc00::/7, non couvertes par {@code isSiteLocalAddress}. */
    private static boolean isUniqueLocalV6(InetAddress a) {
        byte[] raw = a.getAddress();
        return raw.length == 16 && (raw[0] & 0xFE) == 0xFC;
    }

    /**
     * Envoie le fichier. Ne lève pas d'exception réseau : l'échec est renvoyé dans le résultat.
     *
     * @param url         destination (déjà validée à l'enregistrement, revalidée ici)
     * @param headerName  en-tête d'authentification, ou null
     * @param headerValue valeur de l'en-tête (secret : jamais journalisée), ou null
     * @param filename    nom du fichier, transmis dans {@code X-CliniTrak-Filename}
     * @param contentType type MIME
     * @param body        contenu
     * @return résultat
     */
    public Result send(String url, String headerName, String headerValue, String filename, String contentType, byte[] body) {
        validateUrl(url);
        try {
            HttpRequest.Builder b = HttpRequest.newBuilder(URI.create(url.trim())).timeout(Duration.ofSeconds(30))
                .header("Content-Type", contentType).header("X-CliniTrak-Filename", asciiOnly(filename))
                .POST(HttpRequest.BodyPublishers.ofByteArray(body));
            if (headerName != null && headerValue != null) {
                b.header(headerName, headerValue);
            }
            int status = client.send(b.build(), HttpResponse.BodyHandlers.discarding()).statusCode();
            return status >= 200 && status < 300 ? new Result(true, status, null)
                : new Result(false, status, "Le serveur distant a répondu " + status);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return new Result(false, null, "Envoi interrompu");
        } catch (IOException | IllegalArgumentException e) {
            return new Result(false, null, "Destination injoignable (" + e.getClass().getSimpleName() + ")");
        }
    }

    /**
     * @param name nom d'en-tête saisi
     * @throws BillingException 400 s'il est mal formé ou réservé
     */
    public static void validateHeaderName(String name) {
        if (name == null || !name.matches("[A-Za-z0-9-]{1,40}") || FORBIDDEN_HEADERS.contains(name.toLowerCase(Locale.ROOT))) {
            throw bad("Nom d'en-tête invalide ou réservé");
        }
    }

    /**
     * @param value valeur de jeton saisie
     * @throws BillingException 400 si elle contient autre chose que de l'ASCII imprimable (injection d'en-têtes) ou est trop longue
     */
    public static void validateToken(String value) {
        if (value == null || !value.matches("[\\x20-\\x7E]{1,512}")) {
            throw bad("Jeton invalide : 1 à 512 caractères ASCII imprimables");
        }
    }

    private static String asciiOnly(String s) {
        return s.replaceAll("[^A-Za-z0-9._-]", "_");
    }

    private static BillingException bad(String message) {
        return new BillingException(message, HttpStatus.BAD_REQUEST);
    }
}
