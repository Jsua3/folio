package folio.config;

import liquid.audit.AuditService;
import liquid.cuenta.CredencialesService;
import liquid.cuenta.CuentaService;
import liquid.cuenta.CuentaStore;
import liquid.cuenta.SesionesStore;
import liquid.security.PasswordHasher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Los servicios de `liquid.cuenta` NO estan anotados en la fundacion a
 * proposito (D-066): los cinco proyectos escanean el paquete `liquid` entero,
 * asi que un @Service alli habria obligado a los cinco a tener implementados
 * los dos puertos desde el primer sync — y ninguna app habria arrancado hasta
 * que el ultimo proyecto los escribiera. Cada API los declara aqui.
 */
@Configuration
public class CuentaConfig {

    @Bean
    CuentaService cuentaService(CuentaStore cuentas, AuditService auditoria) {
        return new CuentaService(cuentas, auditoria);
    }

    @Bean
    CredencialesService credencialesService(CuentaStore cuentas, SesionesStore sesiones,
                                            PasswordHasher hasher, AuditService auditoria) {
        return new CredencialesService(cuentas, sesiones, hasher, auditoria);
    }
}
