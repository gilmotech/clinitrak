package be.clinitrak.auth.config;

import be.clinitrak.auth.license.DeploymentProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

/** Active les propriétés {@code clinitrak.deployment} (mode SaaS / installation locale, licence). */
@Configuration
@EnableConfigurationProperties({DeploymentProperties.class,
    be.clinitrak.auth.servicetoken.ServiceClientProperties.class,
    be.clinitrak.auth.bootstrap.BootstrapProperties.class})
public class LicenseConfig {
}
