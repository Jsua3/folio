package folio.facturas;

import folio.clientes.Cliente;
import folio.clientes.ClienteRepository;
import folio.comunes.CalculadoraTotales;
import folio.comunes.FormatoCop;
import folio.cotizaciones.Cotizacion;
import folio.empresa.Empresa;
import folio.empresa.EmpresaService;
import folio.pdf.PdfService;
import liquid.audit.AuditService;
import liquid.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Emisión de facturas con numeración transaccional (SELECT ... FOR UPDATE en el
 * consecutivo), estados con VENCIDA derivada y aging corriente/1-30/31-60/+60 (§9.2.4).
 */
@Service
public class FacturaService {

    private static final String TIPO_CONSECUTIVO = "FACTURA";

    private final FacturaRepository facturas;
    private final ClienteRepository clientes;
    private final EmpresaService empresaService;
    private final ConsecutivoService consecutivos;
    private final PdfService pdfService;
    private final AuditService audit;

    public FacturaService(FacturaRepository facturas, ClienteRepository clientes,
                          EmpresaService empresaService, ConsecutivoService consecutivos,
                          PdfService pdfService, AuditService audit) {
        this.facturas = facturas;
        this.clientes = clientes;
        this.empresaService = empresaService;
        this.consecutivos = consecutivos;
        this.pdfService = pdfService;
        this.audit = audit;
    }

    public record ItemCmd(Long productoServicioId, String descripcion, int cantidad, long precioUnitarioCop) {
    }

    public record FacturaDto(long id, String numero, long clienteId, String clienteNombre,
                             long subtotalCop, long ivaCop, long totalCop, String estado,
                             Instant emitidaEn, LocalDate vence, Instant pagadaEn,
                             long diasVencida, String aging, List<ItemDto> items) {
    }

    public record ItemDto(Long productoServicioId, String descripcion, int cantidad,
                          long precioUnitarioCop, long importeCop) {
    }

    public record AgingResumen(long corriente, long d1a30, long d31a60, long mas60) {
    }

    @Transactional
    public Factura emitir(Long clienteId, LocalDate vence, List<ItemCmd> items,
                          Long cotizacionId, Long usuarioId) {
        if (items == null || items.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "factura-sin-items",
                    "Una factura necesita al menos un ítem");
        }
        Cliente cliente = clientes.findById(clienteId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "cliente-inexistente",
                        "El cliente no existe"));
        Empresa empresa = empresaService.actual();

        var totales = CalculadoraTotales.calcular(
                items.stream().map(i -> new CalculadoraTotales.Linea(i.cantidad(), i.precioUnitarioCop())).toList(),
                empresa.getIvaPct());

        long n = consecutivos.siguiente(empresa.getId(), TIPO_CONSECUTIVO);
        String numero = consecutivos.formatear(empresa.getPrefijoFactura(), FormatoCop.hoy().getYear(), n);

        Factura factura = new Factura(numero, cliente.getId(), cotizacionId,
                totales.subtotalCop(), totales.ivaCop(), totales.totalCop(),
                vence != null ? vence : FormatoCop.hoy().plusDays(30));
        factura.agregarItems(indexar(items));
        factura = facturas.save(factura);

        audit.record(usuarioId, "FACTURA_EMITIDA", "factura", String.valueOf(factura.getId()),
                Map.of("numero", numero, "totalCop", totales.totalCop()), null);
        return factura;
    }

    @Transactional
    public Factura marcarPagada(long id, Long usuarioId) {
        Factura factura = obtener(id);
        String efectivo = factura.estadoEfectivo(FormatoCop.hoy());
        if (!Factura.EMITIDA.equals(efectivo) && !Factura.VENCIDA.equals(efectivo)) {
            throw new ApiException(HttpStatus.CONFLICT, "factura-no-pagable",
                    "Solo una factura emitida o vencida puede marcarse como pagada");
        }
        factura.marcarPagada(Instant.now());
        audit.record(usuarioId, "FACTURA_PAGADA", "factura", String.valueOf(id),
                Map.of("numero", factura.getNumero()), null);
        return factura;
    }

    @Transactional
    public Factura anular(long id, Long usuarioId) {
        Factura factura = obtener(id);
        if (Factura.PAGADA.equals(factura.getEstado())) {
            throw new ApiException(HttpStatus.CONFLICT, "factura-pagada",
                    "Una factura pagada no puede anularse");
        }
        factura.anular();
        audit.record(usuarioId, "FACTURA_ANULADA", "factura", String.valueOf(id),
                Map.of("numero", factura.getNumero()), null);
        return factura;
    }

    @Transactional(readOnly = true)
    public List<FacturaDto> listado(String estadoFiltro) {
        LocalDate hoy = FormatoCop.hoy();
        Map<Long, String> nombres = nombresClientes();
        return facturas.findAllByOrderByEmitidaEnDesc().stream()
                .map(f -> aDto(f, hoy, nombres.getOrDefault(f.getClienteId(), "—")))
                .filter(dto -> estadoFiltro == null || estadoFiltro.isBlank()
                        || dto.estado().equals(estadoFiltro))
                .toList();
    }

    @Transactional(readOnly = true)
    public FacturaDto detalle(long id) {
        Factura f = obtener(id);
        String nombre = clientes.findById(f.getClienteId()).map(Cliente::getNombre).orElse("—");
        return aDto(f, FormatoCop.hoy(), nombre);
    }

    /** Suma de saldos pendientes (EMITIDA/VENCIDA) por franja de mora. */
    @Transactional(readOnly = true)
    public AgingResumen aging() {
        LocalDate hoy = FormatoCop.hoy();
        long corriente = 0, d1a30 = 0, d31a60 = 0, mas60 = 0;
        for (Factura f : facturas.findAll()) {
            String efectivo = f.estadoEfectivo(hoy);
            if (!Factura.EMITIDA.equals(efectivo) && !Factura.VENCIDA.equals(efectivo)) continue;
            long dias = diasVencida(f, hoy);
            if (dias <= 0) corriente += f.getTotalCop();
            else if (dias <= 30) d1a30 += f.getTotalCop();
            else if (dias <= 60) d31a60 += f.getTotalCop();
            else mas60 += f.getTotalCop();
        }
        return new AgingResumen(corriente, d1a30, d31a60, mas60);
    }

    @Transactional(readOnly = true)
    public byte[] pdf(long id) {
        Factura f = obtener(id);
        Empresa empresa = empresaService.actual();
        Cliente cliente = clientes.findById(f.getClienteId()).orElse(null);
        return pdfService.generar(new PdfService.DatosDocumento(
                "FACTURA", f.getNumero(),
                empresa.getNombre(), empresa.getNit(), empresa.getDireccion(), empresa.getCiudad(),
                cliente != null ? cliente.getNombre() : "—",
                cliente != null && cliente.getNitCc() != null ? "NIT/CC " + cliente.getNitCc() : "—",
                LocalDate.ofInstant(f.getEmitidaEn(), FormatoCop.BOGOTA), f.getVence(),
                f.getItems().stream().map(i -> new PdfService.LineaDocumento(
                        i.getDescripcion(), i.getCantidad(), i.getPrecioUnitarioCop())).toList(),
                f.getSubtotalCop(), empresa.getIvaPct(), f.getIvaCop(), f.getTotalCop(),
                f.estadoEfectivo(FormatoCop.hoy()), null));
    }

    Factura obtener(long id) {
        return facturas.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "factura-inexistente",
                        "La factura no existe"));
    }

    private FacturaDto aDto(Factura f, LocalDate hoy, String clienteNombre) {
        long dias = diasVencida(f, hoy);
        String estado = f.estadoEfectivo(hoy);
        boolean pendiente = Factura.EMITIDA.equals(estado) || Factura.VENCIDA.equals(estado);
        return new FacturaDto(f.getId(), f.getNumero(), f.getClienteId(), clienteNombre,
                f.getSubtotalCop(), f.getIvaCop(), f.getTotalCop(), estado,
                f.getEmitidaEn(), f.getVence(), f.getPagadaEn(),
                pendiente ? Math.max(dias, 0) : 0,
                pendiente ? franja(dias) : "—",
                f.getItems().stream().map(i -> new ItemDto(i.getProductoServicioId(), i.getDescripcion(),
                        i.getCantidad(), i.getPrecioUnitarioCop(),
                        (long) i.getCantidad() * i.getPrecioUnitarioCop())).toList());
    }

    private long diasVencida(Factura f, LocalDate hoy) {
        return java.time.temporal.ChronoUnit.DAYS.between(f.getVence(), hoy);
    }

    private String franja(long diasVencida) {
        if (diasVencida <= 0) return "corriente";
        if (diasVencida <= 30) return "1-30";
        if (diasVencida <= 60) return "31-60";
        return "+60";
    }

    private Map<Long, String> nombresClientes() {
        return clientes.findAll().stream()
                .collect(Collectors.toMap(Cliente::getId, Cliente::getNombre, (a, b) -> a));
    }

    /** Conversión desde cotización: copia los items congelando los precios cotizados (§9.5.4). */
    @Transactional
    public Factura emitirDesdeCotizacion(Cotizacion cotizacion, Long usuarioId) {
        List<ItemCmd> items = cotizacion.getItems().stream()
                .map(i -> new ItemCmd(i.getProductoServicioId(), i.getDescripcion(),
                        i.getCantidad(), i.getPrecioUnitarioCop()))
                .toList();
        return emitir(cotizacion.getClienteId(), FormatoCop.hoy().plusDays(30),
                items, cotizacion.getId(), usuarioId);
    }

    private List<FacturaItem> indexar(List<ItemCmd> items) {
        return java.util.stream.IntStream.range(0, items.size())
                .mapToObj(ix -> {
                    ItemCmd c = items.get(ix);
                    return new FacturaItem(c.productoServicioId(), c.descripcion(),
                            c.cantidad(), c.precioUnitarioCop(), ix);
                })
                .collect(Collectors.toCollection(java.util.ArrayList::new));
    }
}
