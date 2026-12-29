package be.clinitrak.auth.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;
import java.time.ZoneId;

/** Horloge applicative (fuseau Europe/Brussels), injectable pour les tests. */
@Configuration
public class ClockConfig {

    /** @return horloge système en Europe/Brussels (détermine « aujourd'hui » pour les droits de module) */
    @Bean
    public Clock clock() {
        return Clock.system(ZoneId.of("Europe/Brussels"));
    }
}
