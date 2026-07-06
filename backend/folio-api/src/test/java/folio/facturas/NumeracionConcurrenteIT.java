package folio.facturas;

import folio.PostgresITBase;
import folio.clientes.Cliente;
import folio.clientes.ClienteRepository;
import folio.empresa.Empresa;
import folio.empresa.EmpresaRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
import java.util.concurrent.ConcurrentLinkedQueue;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;
import java.util.stream.IntStream;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Invariante §9.5.1: 20 emisiones PARALELAS producen consecutivos únicos y sin
 * huecos. La garantía la da el SELECT ... FOR UPDATE sobre la fila del consecutivo.
 */
class NumeracionConcurrenteIT extends PostgresITBase {

    @Autowired
    private FacturaService facturaService;

    @Autowired
    private EmpresaRepository empresas;

    @Autowired
    private ClienteRepository clientes;

    @Autowired
    private JdbcTemplate jdbc;

    private Long clienteId;

    @BeforeEach
    void preparar() {
        for (String tabla : List.of("factura_item", "factura", "cotizacion_item", "cotizacion",
                "actividad", "oportunidad", "producto_servicio", "consecutivo",
                "refresh_token", "cliente", "usuario", "empresa")) {
            jdbc.update("DELETE FROM " + tabla);
        }
        empresas.save(new Empresa("Cumbre Digital SAS", "901.234.567-8",
                "Cra. 14 #10-25", "Armenia", new BigDecimal("19"), "CUM"));
        clienteId = clientes.save(new Cliente("Café Andino Tostadores", "900.101.201-1",
                "gerencia@cafeandino.co", null, "Armenia", null)).getId();
    }

    @Test
    @DisplayName("20 emisiones paralelas → 20 números únicos, consecutivos y sin huecos")
    void numeracionSinHuecosBajoConcurrencia() throws Exception {
        int emisiones = 20;
        ExecutorService pool = Executors.newFixedThreadPool(emisiones);
        CountDownLatch listos = new CountDownLatch(emisiones);
        CountDownLatch arranque = new CountDownLatch(1);
        ConcurrentLinkedQueue<String> numeros = new ConcurrentLinkedQueue<>();
        ConcurrentLinkedQueue<Throwable> errores = new ConcurrentLinkedQueue<>();

        for (int i = 0; i < emisiones; i++) {
            pool.submit(() -> {
                listos.countDown();
                try {
                    arranque.await();
                    Factura factura = facturaService.emitir(clienteId, null,
                            List.of(new FacturaService.ItemCmd(null,
                                    "Mantenimiento mensual de plataforma", 1, 950_000)),
                            null, null);
                    numeros.add(factura.getNumero());
                } catch (Throwable t) {
                    errores.add(t);
                }
            });
        }

        listos.await(30, TimeUnit.SECONDS);
        arranque.countDown();          // todas las emisiones disparan a la vez
        pool.shutdown();
        assertThat(pool.awaitTermination(60, TimeUnit.SECONDS)).isTrue();

        assertThat(errores).as("ninguna emisión debe fallar").isEmpty();
        assertThat(numeros).hasSize(emisiones);

        // Únicos…
        Set<String> unicos = Set.copyOf(numeros);
        assertThat(unicos).hasSize(emisiones);

        // …y sin huecos: exactamente CUM-{año}-00001..00020.
        int anio = java.time.LocalDate.now(java.time.ZoneId.of("America/Bogota")).getYear();
        Set<String> esperados = IntStream.rangeClosed(1, emisiones)
                .mapToObj(n -> "CUM-%d-%05d".formatted(anio, n))
                .collect(Collectors.toSet());
        assertThat(unicos).isEqualTo(esperados);

        // El contador quedó exactamente en 20.
        Long valor = jdbc.queryForObject(
                "SELECT valor FROM consecutivo WHERE tipo = 'FACTURA'", Long.class);
        assertThat(valor).isEqualTo(emisiones);
    }
}
