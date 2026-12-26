package be.clinitrak.exchange.service;

import jakarta.mail.internet.MimeMessage;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.MimeMessageHelper;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.web.util.HtmlUtils;

import java.nio.charset.StandardCharsets;
import java.util.UUID;

/**
 * Prévient un utilisateur interne qu'une demande d'échange lui a été attribuée.
 *
 * <p>Envoi asynchrone, sans propagation d'erreur (une panne SMTP n'annule pas l'attribution). Le courriel ne contient
 * ni titre, ni description, ni donnée du demandeur : seulement un lien vers l'écran des demandes. Aucune adresse n'est journalisée.
 */
@Slf4j
@Component
public class ExchangeAssignmentMailer {

    /** Écran interne de détail d'une demande (frontend). */
    static final String REQUEST_PATH = "/exchange-requests/";

    private final JavaMailSender mailSender;
    private final String portalUrl;
    private final String from;

    /**
     * @param mailSender expéditeur JavaMail
     * @param portalUrl  URL publique de l'application ({@code clinitrak.exchange.portal-url})
     * @param from       adresse d'expédition ({@code clinitrak.exchange.mail-from})
     */
    public ExchangeAssignmentMailer(JavaMailSender mailSender,
                                    @Value("${clinitrak.exchange.portal-url:http://localhost:4200}") String portalUrl,
                                    @Value("${clinitrak.exchange.mail-from:no-reply@clinitrak.be}") String from) {
        this.mailSender = mailSender;
        this.portalUrl = portalUrl;
        this.from = from;
    }

    /**
     * Lien vers la demande dans l'application.
     *
     * @param requestId demande
     * @return lien absolu
     */
    String requestLink(UUID requestId) {
        String base = portalUrl.endsWith("/") ? portalUrl.substring(0, portalUrl.length() - 1) : portalUrl;
        return base + REQUEST_PATH + requestId;
    }

    /**
     * Envoie la notification d'attribution (asynchrone, sans propagation d'erreur).
     *
     * @param email       destinataire (jamais journalisé)
     * @param displayName nom affiché dans le message, échappé en HTML
     * @param requestId   demande attribuée
     */
    @Async
    public void sendAssigned(String email, String displayName, UUID requestId) {
        try {
            String link = requestLink(requestId);
            String name = displayName == null ? "" : displayName;
            String text = "Bonjour " + name + ",\n\nUne demande d'échange vous a été attribuée sur CliniTrak.\n"
                + "Ouvrez-la ici : " + link + "\n";
            String html = "<p>Bonjour " + HtmlUtils.htmlEscape(name) + ",</p>"
                + "<p>Une demande d'échange vous a été attribuée sur CliniTrak.</p>"
                + "<p><a href=\"" + HtmlUtils.htmlEscape(link) + "\">Ouvrir la demande</a></p>";
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(email);
            helper.setSubject("CliniTrak — Une demande d'échange vous a été attribuée");
            helper.setText(text, html);
            mailSender.send(message);
            log.info("Notification d'attribution envoyée pour la demande {}", requestId);
        } catch (Exception e) {
            log.warn("Notification d'attribution impossible ({})", e.getClass().getSimpleName());
        }
    }

    /**
     * Prévient le responsable CTC qui a transmis une demande qu'un avis du comité a été rendu. Aucun sens ni texte d'avis
     * dans le message : seulement un lien. Asynchrone, sans propagation d'erreur.
     *
     * @param email       destinataire (jamais journalisé)
     * @param displayName nom affiché, échappé en HTML
     * @param requestId   demande concernée
     */
    @Async
    public void sendOpinionReceived(String email, String displayName, UUID requestId) {
        try {
            String link = requestLink(requestId);
            String name = displayName == null ? "" : displayName;
            String text = "Bonjour " + name + ",\n\nLe comité d'éthique a rendu un avis sur une demande que vous lui avez transmise.\n"
                + "Consultez-la ici : " + link + "\n";
            String html = "<p>Bonjour " + HtmlUtils.htmlEscape(name) + ",</p>"
                + "<p>Le comité d'éthique a rendu un avis sur une demande que vous lui avez transmise.</p>"
                + "<p><a href=\"" + HtmlUtils.htmlEscape(link) + "\">Ouvrir la demande</a></p>";
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(email);
            helper.setSubject("CliniTrak — Avis du comité sur une demande d'échange");
            helper.setText(text, html);
            mailSender.send(message);
            log.info("Notification d'avis envoyée pour la demande {}", requestId);
        } catch (Exception e) {
            log.warn("Notification d'avis impossible ({})", e.getClass().getSimpleName());
        }
    }

    /**
     * Prévient un destinataire qu'une demande est arrivée dans la file de sa destination. Lien et libellé de la destination seulement :
     * ni titre ni donnée du demandeur. Asynchrone, sans propagation d'erreur.
     *
     * @param email     destinataire (jamais journalisé)
     * @param requestId demande
     * @param destinationLabel libellé de la destination
     */
    @Async
    public void sendQueueRequestArrived(String email, UUID requestId, String destinationLabel) {
        try {
            String link = requestLink(requestId);
            String dest = destinationLabel == null ? "" : destinationLabel;
            String text = "Bonjour,\n\nUne nouvelle demande d'échange est arrivée dans la file « " + dest + " » sur CliniTrak.\n"
                + "Ouvrez-la ici : " + link + "\n";
            String html = "<p>Bonjour,</p><p>Une nouvelle demande d'échange est arrivée dans la file « " + HtmlUtils.htmlEscape(dest) + " » sur CliniTrak.</p>"
                + "<p><a href=\"" + HtmlUtils.htmlEscape(link) + "\">Ouvrir la demande</a></p>";
            MimeMessage message = mailSender.createMimeMessage();
            MimeMessageHelper helper = new MimeMessageHelper(message, true, StandardCharsets.UTF_8.name());
            helper.setFrom(from);
            helper.setTo(email);
            helper.setSubject("CliniTrak — Nouvelle demande d'échange à traiter");
            helper.setText(text, html);
            mailSender.send(message);
            log.info("Notification de nouvelle demande envoyée pour la demande {}", requestId);
        } catch (Exception e) {
            log.warn("Notification de nouvelle demande impossible ({})", e.getClass().getSimpleName());
        }
    }
}
