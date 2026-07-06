package folio.seguridad;

import folio.auth.Usuario;
import folio.auth.UsuarioRepository;
import folio.clientes.Cliente;
import folio.clientes.ClienteRepository;
import folio.empresa.Empresa;
import folio.empresa.EmpresaRepository;
import folio.pipeline.Oportunidad;
import folio.pipeline.OportunidadRepository;
import liquid.security.PasswordHasher;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.client.TestRestTemplate;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Invariante §9.5.3 sobre HTTP real: VENDEDOR recibe 403 en facturación global;
 * CONTADOR recibe 403 en mutaciones de pipeline. Los roles correctos sí pasan.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"app.demo-mode=false", "liquid.ai.provider=mock"})
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
class RolesAccesoIT {

    static final PostgreSQLContainer<?> POSTGRES =
            new PostgreSQLContainer<>("postgres:16-alpine");

    static {
        POSTGRES.start();
    }

    @DynamicPropertySource
    static void datasource(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", POSTGRES::getJdbcUrl);
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
    }

    @Autowired
    private TestRestTemplate http;

    @Autowired
    private UsuarioRepository usuarios;

    @Autowired
    private EmpresaRepository empresas;

    @Autowired
    private ClienteRepository clientes;

    @Autowired
    private OportunidadRepository oportunidades;

    @Autowired
    private PasswordHasher hasher;

    @Autowired
    private JdbcTemplate jdbc;

    private Long clienteId;
    private Long oportunidadId;

    @BeforeAll
    void sembrar() {
        for (String tabla : List.of("factura_item", "factura", "oportunidad",
                "refresh_token", "cliente", "usuario", "empresa")) {
            jdbc.update("DELETE FROM " + tabla);
        }
        String hash = hasher.hash("Demo123!");
        usuarios.save(new Usuario("admin@cumbre.demo", hash, "Laura Cardona", Usuario.ROL_ADMIN));
        usuarios.save(new Usuario("ventas@cumbre.demo", hash, "Andrés Bedoya", Usuario.ROL_VENDEDOR));
        usuarios.save(new Usuario("conta@cumbre.demo", hash, "Paola Rivas", Usuario.ROL_CONTADOR));
        empresas.save(new Empresa("Cumbre Digital SAS", "901.234.567-8",
                "Cra. 14 #10-25", "Armenia", new BigDecimal("19"), "CUM"));
        clienteId = clientes.save(new Cliente("Gimnasio Vital", "900.111.211-1",
                "hola@gimnasiovital.co", null, "Armenia", null)).getId();
        oportunidadId = oportunidades.save(new Oportunidad(clienteId,
                "App de rutinas y membresías", 6_900_000, "PROPUESTA", null)).getId();
    }

    @Test
    @DisplayName("VENDEDOR recibe 403 en los endpoints de facturación global")
    void vendedorSinFacturacion() {
        String token = login("ventas@cumbre.demo");

        assertThat(get("/api/facturas", token).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(get("/api/facturas/aging", token).getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(post("/api/facturas", token, Map.of(
                "clienteId", clienteId,
                "items", List.of(Map.of("descripcion", "x", "cantidad", 1, "precioUnitarioCop", 100))))
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        // Convertir cotización también emite factura → prohibido para VENDEDOR.
        assertThat(post("/api/cotizaciones/999/convertir", token, Map.of())
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    @DisplayName("CONTADOR recibe 403 en mutaciones de pipeline")
    void contadorSinPipeline() {
        String token = login("conta@cumbre.demo");

        assertThat(post("/api/oportunidades", token, Map.of(
                "clienteId", clienteId, "titulo", "Intento", "valorEstimadoCop", 1))
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(put("/api/oportunidades/" + oportunidadId, token, Map.of(
                "clienteId", clienteId, "titulo", "Cambio", "valorEstimadoCop", 2))
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(post("/api/actividades", token, Map.of(
                "clienteId", clienteId, "tipo", "NOTA", "contenido", "intento"))
                .getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
    }

    @Test
    @DisplayName("los roles correctos sí acceden (control positivo)")
    void rolesCorrectosAcceden() {
        String admin = login("admin@cumbre.demo");
        String ventas = login("ventas@cumbre.demo");
        String conta = login("conta@cumbre.demo");

        assertThat(get("/api/facturas", admin).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(get("/api/facturas", conta).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(get("/api/pipeline", ventas).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(get("/api/pipeline", conta).getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(post("/api/actividades", ventas, Map.of(
                "clienteId", clienteId, "tipo", "LLAMADA",
                "contenido", "Llamada de seguimiento registrada por ventas"))
                .getStatusCode()).isEqualTo(HttpStatus.CREATED);
    }

    @Test
    @DisplayName("sin token no hay acceso")
    void sinTokenNoAutorizado() {
        ResponseEntity<String> respuesta = http.getForEntity("/api/pipeline", String.class);
        assertThat(respuesta.getStatusCode().is4xxClientError()).isTrue();
    }

    // ---------- helpers ----------

    @SuppressWarnings("unchecked")
    private String login(String email) {
        ResponseEntity<Map> respuesta = http.postForEntity("/api/auth/login",
                Map.of("email", email, "password", "Demo123!"), Map.class);
        assertThat(respuesta.getStatusCode()).isEqualTo(HttpStatus.OK);
        return (String) respuesta.getBody().get("accessToken");
    }

    private ResponseEntity<String> get(String ruta, String token) {
        return http.exchange(ruta, HttpMethod.GET, new HttpEntity<>(headers(token)), String.class);
    }

    private ResponseEntity<String> post(String ruta, String token, Map<String, ?> cuerpo) {
        return http.exchange(ruta, HttpMethod.POST, new HttpEntity<>(cuerpo, headers(token)),
                String.class);
    }

    private ResponseEntity<String> put(String ruta, String token, Map<String, ?> cuerpo) {
        return http.exchange(ruta, HttpMethod.PUT, new HttpEntity<>(cuerpo, headers(token)),
                String.class);
    }

    private HttpHeaders headers(String token) {
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(token);
        headers.setContentType(MediaType.APPLICATION_JSON);
        return headers;
    }
}
