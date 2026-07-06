package folio.cotizaciones;

import folio.PostgresITBase;
import folio.catalogo.ProductoServicio;
import folio.catalogo.ProductoServicioRepository;
import folio.clientes.Cliente;
import folio.clientes.ClienteRepository;
import folio.empresa.Empresa;
import folio.empresa.EmpresaRepository;
import folio.facturas.Factura;
import folio.facturas.FacturaItem;
import folio.facturas.FacturaRepository;
import liquid.web.ApiException;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/**
 * Invariante §9.5.4: convertir una cotización copia los items y CONGELA los
 * precios cotizados — un cambio posterior del catálogo no altera la factura.
 * Transaccional (rollback) para poder recorrer las colecciones lazy.
 */
@org.springframework.transaction.annotation.Transactional
class ConversionCotizacionIT extends PostgresITBase {

    @Autowired
    private CotizacionService cotizacionService;

    @Autowired
    private CotizacionRepository cotizaciones;

    @Autowired
    private FacturaRepository facturas;

    @Autowired
    private ProductoServicioRepository catalogo;

    @Autowired
    private EmpresaRepository empresas;

    @Autowired
    private ClienteRepository clientes;

    @Autowired
    private JdbcTemplate jdbc;

    private Long clienteId;
    private ProductoServicio servicio;

    @BeforeEach
    void preparar() {
        for (String tabla : List.of("factura_item", "factura", "cotizacion_item", "cotizacion",
                "actividad", "oportunidad", "producto_servicio", "consecutivo",
                "refresh_token", "cliente", "usuario", "empresa")) {
            jdbc.update("DELETE FROM " + tabla);
        }
        empresas.save(new Empresa("Cumbre Digital SAS", "901.234.567-8",
                "Cra. 14 #10-25", "Armenia", new BigDecimal("19"), "CUM"));
        clienteId = clientes.save(new Cliente("Hotel Mirador de Salento", "900.102.202-2",
                "reservas@miradorsalento.co", null, "Salento", null)).getId();
        servicio = catalogo.save(new ProductoServicio("Desarrollo web corporativo",
                4_500_000, "SERVICIO"));
    }

    @Test
    @DisplayName("la conversión copia items y congela los precios cotizados")
    void conversionCongelaPrecios() {
        var dto = cotizacionService.crear(clienteId, LocalDate.now().plusDays(20), null,
                List.of(new CotizacionService.ItemCmd(servicio.getId(),
                                servicio.getNombre(), 2, servicio.getPrecioCop()),
                        new CotizacionService.ItemCmd(null, "Levantamiento de contenidos", 1, 800_000)),
                null);

        // El catálogo sube de precio DESPUÉS de cotizar…
        servicio.actualizar(servicio.getNombre(), 9_900_000, "SERVICIO", true);
        catalogo.save(servicio);

        // …se envía y se convierte en un clic.
        Cotizacion entidad = cotizaciones.findById(dto.id()).orElseThrow();
        entidad.cambiarEstado(Cotizacion.ENVIADA);
        cotizaciones.save(entidad);

        Factura factura = cotizacionService.convertirEnFactura(dto.id(), null);
        Factura recargada = facturas.findById(factura.getId()).orElseThrow();

        // Copia completa de items…
        assertThat(recargada.getItems()).hasSize(2);
        assertThat(recargada.getItems())
                .extracting(FacturaItem::getDescripcion)
                .containsExactly("Desarrollo web corporativo", "Levantamiento de contenidos");

        // …con el precio COTIZADO (4.500.000), no el nuevo del catálogo (9.900.000).
        assertThat(recargada.getItems())
                .extracting(FacturaItem::getPrecioUnitarioCop)
                .containsExactly(4_500_000L, 800_000L);

        // Totales congelados: 2×4.500.000 + 800.000 = 9.800.000 · IVA 1.862.000.
        assertThat(recargada.getSubtotalCop()).isEqualTo(9_800_000);
        assertThat(recargada.getIvaCop()).isEqualTo(1_862_000);
        assertThat(recargada.getTotalCop()).isEqualTo(11_662_000);

        // La cotización quedó aceptada y enlazada.
        assertThat(cotizaciones.findById(dto.id()).orElseThrow().getEstado())
                .isEqualTo(Cotizacion.ACEPTADA);
        assertThat(recargada.getCotizacionId()).isEqualTo(dto.id());
    }

    @Test
    @DisplayName("una cotización no puede facturarse dos veces")
    void noConvierteDosVeces() {
        var dto = cotizacionService.crear(clienteId, LocalDate.now().plusDays(20), null,
                List.of(new CotizacionService.ItemCmd(null, "Auditoría de seguridad", 1, 3_200_000)),
                null);
        Cotizacion entidad = cotizaciones.findById(dto.id()).orElseThrow();
        entidad.cambiarEstado(Cotizacion.ENVIADA);
        cotizaciones.save(entidad);

        cotizacionService.convertirEnFactura(dto.id(), null);
        assertThatThrownBy(() -> cotizacionService.convertirEnFactura(dto.id(), null))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("ya tiene una factura");
    }

    @Test
    @DisplayName("un borrador no es convertible")
    void borradorNoConvertible() {
        var dto = cotizacionService.crear(clienteId, LocalDate.now().plusDays(20), null,
                List.of(new CotizacionService.ItemCmd(null, "Capacitación", 1, 700_000)),
                null);
        assertThatThrownBy(() -> cotizacionService.convertirEnFactura(dto.id(), null))
                .isInstanceOf(ApiException.class);
    }
}
