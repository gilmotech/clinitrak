package be.clinitrak.exchange.service;

import be.clinitrak.exchange.domain.entity.ExternalUser;
import be.clinitrak.exchange.domain.enums.ExternalUserRole;
import be.clinitrak.exchange.domain.repository.ExternalUserRepository;
import be.clinitrak.exchange.dto.ExternalUserRegisterRequest;
import be.clinitrak.exchange.exception.ExchangeNotFoundException;
import be.clinitrak.exchange.security.ExchangeJwtService;
import ch.qos.logback.classic.Logger;
import ch.qos.logback.classic.spi.ILoggingEvent;
import ch.qos.logback.core.read.ListAppender;
import jakarta.mail.internet.MimeMessage;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.slf4j.LoggerFactory;
import org.springframework.mail.MailSendException;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.mail.javamail.JavaMailSenderImpl;
import org.springframework.security.crypto.password.PasswordEncoder;

import java.time.Duration;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.*;

/** Courriel de vérification des comptes externes : sans base, sans SMTP (expéditeur simulé). */
@DisplayName("Vérification d'e-mail des comptes externes")
class ExternalUserVerificationMailTest {

    private ExternalUserRepository users;
    private JavaMailSender sender;
    private ExternalUserMailer mailer;
    private ExternalUserService service;
    private ListAppender<ILoggingEvent> logs;

    @BeforeEach
    void setUp() {
        users = mock(ExternalUserRepository.class);
        sender = mock(JavaMailSender.class);
        when(sender.createMimeMessage()).thenAnswer(i -> new JavaMailSenderImpl().createMimeMessage());
        mailer = new ExternalUserMailer(sender, "https://portail.exemple.be/", "no-reply@exemple.be", Duration.ofHours(24));
        PasswordEncoder encoder = mock(PasswordEncoder.class);
        when(encoder.encode(anyString())).thenReturn("hash");
        service = new ExternalUserService(users, encoder, mock(ExchangeJwtService.class), mailer, Duration.ofHours(24));
        when(users.save(any(ExternalUser.class))).thenAnswer(i -> i.getArgument(0));

        logs = new ListAppender<>();
        logs.start();
        ((Logger) LoggerFactory.getLogger("be.clinitrak.exchange")).addAppender(logs);
    }

    @AfterEach
    void tearDown() {
        ((Logger) LoggerFactory.getLogger("be.clinitrak.exchange")).detachAppender(logs);
    }

    private ExternalUserRegisterRequest request() {
        return new ExternalUserRegisterRequest("Sponsor@Firme.be", "Secret-123!", "Anne <b>", "Dupont", "Firme", ExternalUserRole.COMPANY);
    }

    private String sentContent() throws Exception {
        ArgumentCaptor<MimeMessage> cap = ArgumentCaptor.forClass(MimeMessage.class);
        verify(sender).send(cap.capture());
        MimeMessage m = cap.getValue();
        return text(m);
    }

    private static String text(jakarta.mail.Part part) throws Exception {
        Object c = part.getContent();
        if (c instanceof String str) {
            return str + "\n";
        }
        StringBuilder sb = new StringBuilder();
        if (c instanceof jakarta.mail.Multipart mp) {
            for (int i = 0; i < mp.getCount(); i++) {
                sb.append(text(mp.getBodyPart(i)));
            }
        }
        return sb.toString();
    }

    private String allLogs() {
        StringBuilder sb = new StringBuilder();
        logs.list.forEach(e -> sb.append(e.getFormattedMessage()).append(' ')
            .append(e.getThrowableProxy() == null ? "" : e.getThrowableProxy().getMessage()));
        return sb.toString();
    }

    @Test
    @DisplayName("L'inscription envoie un courriel avec le lien du portail, échappé, sans mot de passe")
    void registerSendsMailWithPortalLink() throws Exception {
        when(users.existsByEmailIgnoreCaseAndDeletedFalse(anyString())).thenReturn(false);

        service.register(request());

        ArgumentCaptor<ExternalUser> saved = ArgumentCaptor.forClass(ExternalUser.class);
        verify(users).save(saved.capture());
        String token = saved.getValue().getEmailVerificationToken();
        assertThat(saved.getValue().getEmailVerificationExpiresAt()).isAfter(LocalDateTime.now().plusHours(23));

        String content = sentContent();
        assertThat(content).contains("https://portail.exemple.be/exchange/verify?token=" + token);
        assertThat(content).doesNotContain("Secret-123!");
        assertThat(content).contains("<p>Bonjour Anne &lt;b&gt;,</p>").doesNotContain("<p>Bonjour Anne <b>");
        assertThat(allLogs()).doesNotContain(token).doesNotContain("Secret-123!");
    }

    @Test
    @DisplayName("Un échec SMTP n'annule pas l'inscription et ne journalise pas le jeton")
    void smtpFailureDoesNotBreakRegistration() {
        doThrow(new MailSendException("connexion refusée")).when(sender).send(any(MimeMessage.class));

        assertThatCode(() -> service.register(request())).doesNotThrowAnyException();

        ArgumentCaptor<ExternalUser> saved = ArgumentCaptor.forClass(ExternalUser.class);
        verify(users).save(saved.capture());
        assertThat(allLogs()).doesNotContain(saved.getValue().getEmailVerificationToken());
    }

    @Test
    @DisplayName("Renvoi : réponse identique pour un compte inconnu, sans envoi")
    void resendUnknownAccountIsSilent() {
        when(users.findByEmailIgnoreCaseAndDeletedFalse("inconnu@x.be")).thenReturn(Optional.empty());

        assertThatCode(() -> service.resendVerification("inconnu@x.be")).doesNotThrowAnyException();

        verify(sender, never()).send(any(MimeMessage.class));
        verify(users, never()).save(any());
    }

    @Test
    @DisplayName("Renvoi : nouveau jeton pour un compte non vérifié, limité à un envoi par minute")
    void resendRegeneratesTokenAndIsRateLimited() {
        ExternalUser u = new ExternalUser();
        u.setEmail("a@x.be");
        u.setFirstName("Anne");
        u.setEmailVerificationToken("ancien");
        when(users.findByEmailIgnoreCaseAndDeletedFalse("a@x.be")).thenReturn(Optional.of(u));

        service.resendVerification("A@x.be");
        service.resendVerification("a@x.be");

        assertThat(u.getEmailVerificationToken()).isNotEqualTo("ancien").isNotNull();
        verify(sender, times(1)).send(any(MimeMessage.class));
    }

    @Test
    @DisplayName("Renvoi : compte déjà vérifié, rien n'est envoyé")
    void resendVerifiedAccountIsSilent() {
        ExternalUser u = new ExternalUser();
        u.setVerifiedEmail(true);
        when(users.findByEmailIgnoreCaseAndDeletedFalse("v@x.be")).thenReturn(Optional.of(u));

        service.resendVerification("v@x.be");

        verify(sender, never()).send(any(MimeMessage.class));
    }

    @Test
    @DisplayName("Vérification : jeton à usage unique et expiré refusé")
    void verifyIsSingleUseAndExpires() {
        ExternalUser ok = new ExternalUser();
        ok.setEmailVerificationToken("t1");
        ok.setEmailVerificationExpiresAt(LocalDateTime.now().plusHours(1));
        ExternalUser old = new ExternalUser();
        old.setEmailVerificationToken("t2");
        old.setEmailVerificationExpiresAt(LocalDateTime.now().minusMinutes(1));
        when(users.findByEmailVerificationTokenAndDeletedFalse("t1")).thenReturn(Optional.of(ok));
        when(users.findByEmailVerificationTokenAndDeletedFalse("t2")).thenReturn(Optional.of(old));
        ok.setRole(ExternalUserRole.COMPANY);

        service.verifyEmail("t1");
        assertThat(ok.isVerifiedEmail()).isTrue();
        assertThat(ok.getEmailVerificationToken()).isNull();

        assertThatThrownBy(() -> service.verifyEmail("t2")).isInstanceOf(ExchangeNotFoundException.class);
        assertThat(old.isVerifiedEmail()).isFalse();
    }
}
