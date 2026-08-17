package folio.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import liquid.cuenta.CredencialesService;
import liquid.cuenta.CuentaService;
import liquid.cuenta.CuentaStore;
import liquid.cuenta.SesionesStore;
import liquid.security.PasswordHasher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.JdbcTemplate;

/**
 * Los servicios de `liquid.cuenta` NO estan anotados en la fundacion a
 * proposito (D-066): los cinco proyectos escanean el paquete `liquid` entero,
 * asi que un @Service alli habria obligado a los cinco a tener implementados
 * los dos puertos desde el primer sync — y ninguna app habria arrancado hasta
 * que el ultimo proyecto los escribiera. Cada API los declara aqui.
 *
 * <h2>Por que AuditServiceAislado se acota a este @Configuration (ronda de arreglo 1, D-094)</h2>
 *
 * <p>La primera version marcaba {@code AuditServiceAislado} como {@code @Primary}, lo que lo
 * convertia en el {@code AuditService} inyectado en TODA la aplicacion — incluidos
 * {@code FacturaService} y {@code CotizacionService}, que auditan ANTES de confirmar su propia
 * transaccion. Revision aparte encontro tres costos que ese alcance no justificaba en Folio: filas
 * de auditoria huerfanas cuando el negocio hace rollback despues de auditar (el `REQUIRES_NEW`
 * confirma la fila de auditoria por su cuenta, sin importar lo que le pase al resto); agotamiento
 * del pool de conexiones bajo concurrencia real, porque toda operacion auditada pasa a necesitar DOS
 * conexiones simultaneas (la de negocio + la de `REQUIRES_NEW`); y el beneficio de D-068 es aqui el
 * menor de los cinco proyectos, porque Folio es JPA: sin aislar, el fallo YA es ruidoso
 * ({@code JpaSystemException} -> 500), no el 2xx silencioso que sufren Savia, Pulso y Cauce
 * (`JdbcTemplate`). La decision fue acotar el aislamiento a `liquid.cuenta` exclusivamente.
 *
 * <p><b>El mecanismo, y por que es este y no otro.</b> Se necesitaban dos cosas a la vez:
 * (1) {@code AuditServiceAislado} tiene que seguir siendo un bean GESTIONADO por Spring — si se
 * creara con {@code new} dentro de un metodo cualquiera, el contenedor nunca lo pasaria por el
 * post-procesador transaccional y {@code @Transactional(REQUIRES_NEW)} quedaria en el fuente pero
 * INERTE en tiempo de ejecucion, el peor resultado posible; y (2) ese bean NO puede ser candidato de
 * autowiring por tipo en ningun otro punto de inyeccion de {@code AuditService} sin calificar —
 * {@code FacturaService} y {@code CotizacionService} inyectan {@code AuditService} tal cual, y con
 * dos beans de ese tipo y ninguno {@code @Primary} el contexto no arranca
 * ({@code NoUniqueBeanDefinitionException}).
 *
 * <p>Se resolvio con {@code @Bean(autowireCandidate = false)}: el bean existe en el contenedor
 * (post-procesado, proxyado), pero queda invisible para CUALQUIER resolucion de dependencias por
 * tipo — ni para los consumidores ajenos (que es lo que se buscaba) ni, por la misma razon, para un
 * parametro de este propio {@code @Configuration} que pidiera {@code AuditServiceAislado} por
 * autowiring. Por eso {@code cuentaService} y {@code credencialesService} no lo reciben como
 * parametro: lo obtienen llamando DIRECTAMENTE al metodo {@code auditoriaDeCuenta()} hermano, dentro
 * de la misma clase. Un {@code @Configuration} sin {@code proxyBeanMethods = false} (el default aqui)
 * es una clase realzada por CGLIB: esa llamada la intercepta el propio proxy y devuelve el MISMO
 * singleton ya gestionado por el contenedor — no una instancia nueva — exactamente el patron que
 * Spring documenta para referencias entre beans de una misma clase de configuracion. Es la opcion que
 * menos toca codigo ajeno a esta tarea: ni un caracter en {@code FacturaService} ni en
 * {@code CotizacionService}.
 */
@Configuration
public class CuentaConfig {

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public CuentaConfig(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    /**
     * `autowireCandidate = false`: existe como bean gestionado (por eso sigue siendo
     * `@Transactional`-proxyable) pero invisible para cualquier autowiring por tipo, dentro o fuera
     * de esta clase. Se consume por LLAMADA DIRECTA desde `cuentaService`/`credencialesService`, no
     * por parametro — ver el javadoc de la clase.
     */
    @Bean(autowireCandidate = false)
    AuditServiceAislado auditoriaDeCuenta() {
        return new AuditServiceAislado(jdbc, mapper);
    }

    @Bean
    CuentaService cuentaService(CuentaStore cuentas) {
        return new CuentaService(cuentas, auditoriaDeCuenta());
    }

    @Bean
    CredencialesService credencialesService(CuentaStore cuentas, SesionesStore sesiones,
                                            PasswordHasher hasher) {
        return new CredencialesService(cuentas, sesiones, hasher, auditoriaDeCuenta());
    }
}
