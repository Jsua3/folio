/**
 * Cuenta del usuario: perfil, preferencias y credenciales.
 *
 * Esta es la mitad reutilizable de la seccion Configuracion. Lo que vive aqui
 * es la ORQUESTACION —validar, verificar, decidir que se revoca, auditar—; lo
 * que vive en cada API es la persistencia, detras de {@link liquid.cuenta.CuentaStore}
 * y {@link liquid.cuenta.SesionesStore}, y los controladores, porque el DTO de
 * usuario no coincide (Folio lleva `rol`; Atrio devuelve una sesion con espacios).
 *
 * <h2>Que tiene que hacer cada proyecto (Fase C)</h2>
 * <ol>
 *   <li>Migracion Flyway que anada
 *       {@code preferencias jsonb NOT NULL DEFAULT '{}'::jsonb} a su tabla
 *       `usuario` (en Pulso, {@code app.usuario}).</li>
 *   <li>Un {@code @Component} que implemente los dos puertos sobre su
 *       persistencia (JPA en Atrio y Folio; JdbcTemplate en Savia, Pulso y Cauce).
 *       {@code emailEnUsoPorOtro} compara sin distinguir mayusculas.
 *       <b>Trampa para Atrio y Folio:</b> el camino obvio en JPA es una
 *       derived query de Spring Data, {@code findByEmail(String email)} (o
 *       {@code existsByEmail}) — esa comparacion es EXACTA y por tanto
 *       VIOLARIA el contrato en cuanto existan dos correos que solo difieran
 *       en mayusculas. Hace falta JPQL explicito con {@code lower(...)}, por
 *       ejemplo
 *       {@code @Query("select (count(u) > 0) from Usuario u where lower(u.email) = lower(:email) and u.id <> :usuarioId")}.
 *       Savia, Pulso y Cauce no caen en esta trampa porque ya escriben el SQL
 *       a mano.</li>
 *   <li><b>Declarar los dos servicios como {@code @Bean}</b> en una
 *       {@code @Configuration} propia. NO estan anotados en la fundacion a
 *       proposito: los cinco proyectos escanean el paquete {@code liquid}
 *       entero, asi que un {@code @Service} aqui obligaria a TODOS a tener los
 *       puertos desde el primer sync y ninguna app arrancaria hasta que el
 *       ultimo proyecto los implementara. Ejemplo:
 *       <pre>
 *       &#64;Bean CuentaService cuentaService(CuentaStore c, AuditService a) {
 *           return new CuentaService(c, a);
 *       }
 *       &#64;Bean CredencialesService credencialesService(
 *               CuentaStore c, SesionesStore s, PasswordHasher h, AuditService a) {
 *           return new CredencialesService(c, s, h, a);
 *       }
 *       </pre></li>
 *   <li>Tres endpoints en su AuthController: {@code PUT /api/auth/me},
 *       {@code POST /api/auth/me/password} y {@code PUT /api/auth/me/preferencias},
 *       delegando en {@link liquid.cuenta.CuentaService} y
 *       {@link liquid.cuenta.CredencialesService}.</li>
 *   <li>El de contrasena debe leer la cookie de refresh con {@code @CookieValue}
 *       y pasar {@code jwt.refreshJti(cookie)} como sesion a conservar. Si la
 *       cookie no llega, pasar {@code null}: se revoca todo.
 *       {@code JwtService.refreshJti(...)} lanza {@code JwtException} —el
 *       manejador global la mapea a 401— cuando el token que recibe es nulo o
 *       esta en blanco (antes lanzaba {@code IllegalArgumentException} y caia
 *       en el catch-all de {@code Exception}, un 500; eso ya esta corregido).
 *       Pero un 401 aqui sigue siendo el codigo EQUIVOCADO para "no habia
 *       cookie": esa ausencia no es un intento de autenticacion fallido, es la
 *       senal de "revoca todas las sesiones". Por eso el controlador NO debe
 *       invocar {@code refreshJti} cuando la cookie no llego: en ese caso debe
 *       pasar {@code null} directamente a {@code cambiarContrasena}, sin pasar
 *       por {@code refreshJti} en absoluto.</li>
 * </ol>
 *
 * <h2>Dos trampas conocidas del cliente</h2>
 * <ul>
 *   <li>Los interceptores de Savia, Pulso y Cauce QUITAN el {@code Bearer} a
 *       toda URL que empiece por {@code /api/auth/}: los tres endpoints nuevos
 *       llegarian anonimos. Hay que arreglarlo en esos tres.</li>
 *   <li>{@code withCredentials} no es global en ninguno de los cinco: la llamada
 *       de cambio de contrasena tiene que pasarlo explicito o la cookie no viaja
 *       y se revocan todas las sesiones.</li>
 * </ul>
 */
package liquid.cuenta;
