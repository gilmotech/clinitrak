package be.clinitrak.billing.config;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

import java.time.Clock;

/** Horloge injectable (testable). */
@Configuration
public class ClockConfig {

    /** @return horloge système */
    @Bean
    public Clock clock() {
        return Clock.systemDefaultZone();
    }
}
