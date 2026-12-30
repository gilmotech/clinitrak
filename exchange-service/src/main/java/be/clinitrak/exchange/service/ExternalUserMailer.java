package be.clinitrak.exchange.service;

import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.time.Duration;

/**
 * Envoi du courriel de vérification des comptes externes du portail d'échange.
 *
 * <p>L'envoi est asynchrone et ne propage jamais d'exception : une panne SMTP ne doit ni annuler l'inscription ni
 * révéler quoi que ce soit à l'appelant (le renvoi est possible via {@code /auth/resend-verification}). Le jeton, secret,
 * n'apparaît que dans le lien du courriel : jamais dans les journaux.
 */
@Slf4j
@Component
public class ExternalUserMailer {

    /** Chemin du portail qui consomme le jeton (écran de vérification du frontend). */
    static final String VERIFY_PATH = "/exchange/verify";

    private final JavaMailSender mailSender;
    private final String portalUrl;
    private final String from;
    private final Duration tokenTtl;

    /**
     * @param mailSender expéditeur JavaMail (hôte {@code MAIL_HOST}/{@code MAIL_PORT})
     * @param portalUrl  URL publique du portail ({@code clinitrak.exchange.portal-url})
     * @param from       adresse d'expédition ({@code clinitrak.exchange.mail-from})
     * @param tokenTtl   durée de validité du jeton, rappelée dans le courriel
     */
    public ExternalUserMailer(JavaMailSender mailSender,
                              @Value("${clinitrak.exchange.portal-url:http://localhost:4200}") String portalUrl,
                              @Value("${clinitrak.exchange.mail-from:no-reply@clinitrak.be}") String from,
                              @Value("${clinitrak.exchange.verification-token-ttl:24h}") Duration tokenTtl) {
        this.mailSender = mailSender;
        this.portalUrl = portalUrl;
        this.from = from;
        this.tokenTtl = tokenTtl;
    }

    /**
     * Construit le lien de vérification {@code <portail>/exchange/verify?token=<jeton>}.
     *
     * @param token jeton de vérification
     * @return lien absolu
     */
    String verificationLink(String token) {
        String base = portalUrl.endsWith("/") ? portalUrl.substring(0, portalUrl.length() - 1) : portalUrl;
        return base + VERIFY_PATH + "?token=" + URLEncoder.encode(token, StandardCharsets.UTF_8);
    }

    /**
     * Envoie le courriel de vérification (asynchrone, sans propagation d'erreur).
     *
     * @param email     destinataire
     * @param firstName prénom, inséré échappé dans le corps HTML
     * @param token     jeton de vérification (jamais journalisé)
     */
    @Async
    public void sendVerification(String email, String firstName, String token) {
        try {
            String link = verificationLink(token);
            long hours = Math.max(1, tokenTtl.toHours());
            String text = "Bonjour " + firstName + ",\n\n"
                + "Pour activer votre compte sur le portail CliniTrak, ouvrez ce lien :\n" + link + "\n\n"
                + "Ce lien est valable " + hours + " h et n'est utilisable qu'une fois.\n"
                + "Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.";
            String html = "<p>Bonjour " + HtmlUtils.htmlEscape(firstName) + ",</p>"
                + "<p>Pour activer votre compte sur le portail CliniTrak, cliquez sur le lien ci-dessous :</p>"
                + "<p><a href=\"" + HtmlUtils.htmlEscape(link) + "\">Activer mon compte</a></p>"
                + "<p>Ce lien est valable " + hours + " h et n'est utilisable qu'une fois.</p>"
                + "<p>Si vous n'êtes pas à l'origine de cette demande, ignorez ce message.</p>";

            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(email);
            helper.setSubject("CliniTrak — Activez votre compte");
            helper.setText(text, html);
            mailSender.send(message);
            log.info("E-mail de vérification envoyé");
        } catch (Exception e) {
            // Message seul de la classe d'erreur : ni jeton, ni adresse, ni lien.
            log.warn("Envoi de l'e-mail de vérification impossible ({})", e.getClass().getSimpleName());
        }
    }
}
