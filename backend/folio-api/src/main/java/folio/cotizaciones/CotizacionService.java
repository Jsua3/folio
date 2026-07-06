package folio.cotizaciones;

import folio.clientes.Cliente;
import folio.clientes.ClienteRepository;
import folio.comunes.CalculadoraTotales;
import folio.comunes.FormatoCop;
import folio.correo.CorreoService;
import folio.empresa.Empresa;
import folio.empresa.EmpresaService;
import folio.facturas.ConsecutivoService;
import folio.facturas.Factura;
import folio.facturas.FacturaRepository;
import folio.facturas.FacturaService;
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
import java.util.stream.IntStream;

/**
 * Cotizaciones (§9.2.3): constructor de items (catálogo + líneas libres), envío por
 * correo con PDF adjunto y aceptar→convertir a factura en un clic congelando precios.
 */
@Service
public class CotizacionService {

    private static final String TIPO_CONSECUTIVO = "COTIZACION";
    private static final String PREFIJO = "COT";

    private final CotizacionRepository cotizaciones;
    private final ClienteRepository clientes;
    private final EmpresaService empresaService;
    private final ConsecutivoService consecutivos;
    private final FacturaService facturaService;
    private final FacturaRepository facturas;
    private final PdfService pdfService;
    private final CorreoService correo;
    private final AuditService audit;

    public CotizacionService(CotizacionRepository cotizaciones, ClienteRepository clientes,
                             EmpresaService empresaService, ConsecutivoService consecutivos,
                             FacturaService facturaService, FacturaRepository facturas,
                             PdfService pdfService, CorreoService correo, AuditService audit) {
        this.cotizaciones = cotizaciones;
        this.clientes = clientes;
        this.empresaService = empresaService;
        this.consecutivos = consecutivos;
        this.facturaService = facturaService;
        this.facturas = facturas;
        this.pdfService = pdfService;
        this.correo = correo;
        this.audit = audit;
    }

    public record ItemCmd(Long productoServicioId, String descripcion, int cantidad, long precioUnitarioCop) {
    }

    public record CotizacionDto(long id, String numero, long clienteId, String clienteNombre,
                                String estado, LocalDate vence, String notas,
                                long subtotalCop, long ivaCop, long totalCop,
                                Instant actualizadoEn, boolean facturada, List<ItemDto> items) {
    }

    public record ItemDto(Long productoServicioId, String descripcion, int cantidad,
                          long precioUnitarioCop, long importeCop) {
    }

    @Transactional
    public CotizacionDto crear(Long clienteId, LocalDate vence, String notas,
                               List<ItemCmd> items, Long usuarioId) {
        validarItems(items);
        Cliente cliente = obtenerCliente(clienteId);
        Empresa empresa = empresaService.actual();
        long n = consecutivos.siguiente(empresa.getId(), TIPO_CONSECUTIVO);
        String numero = consecutivos.formatear(PREFIJO, FormatoCop.hoy().getYear(), n);

        Cotizacion cotizacion = new Cotizacion(numero, cliente.getId(), vence, notas);
        cotizacion.reemplazarItems(indexar(items));
        cotizacion = cotizaciones.save(cotizacion);
        audit.record(usuarioId, "COTIZACION_CREADA", "cotizacion", String.valueOf(cotizacion.getId()),
                Map.of("numero", numero), null);
        return aDto(cotizacion);
    }

    @Transactional
    public CotizacionDto actualizar(long id, Long clienteId, LocalDate vence, String notas,
                                    List<ItemCmd> items, Long usuarioId) {
        Cotizacion cotizacion = obtener(id);
        if (!Cotizacion.BORRADOR.equals(cotizacion.getEstado())) {
            throw new ApiException(HttpStatus.CONFLICT, "cotizacion-no-editable",
                    "Solo un borrador puede editarse; crea una nueva cotización");
        }
        validarItems(items);
        obtenerCliente(clienteId);
        cotizacion.actualizarDatos(clienteId, vence, notas);
        cotizacion.reemplazarItems(indexar(items));
        return aDto(cotizacion);
    }

    @Transactional
    public CotizacionDto enviar(long id, Long usuarioId) {
        Cotizacion cotizacion = obtener(id);
        if (!Cotizacion.BORRADOR.equals(cotizacion.getEstado())
                && !Cotizacion.ENVIADA.equals(cotizacion.getEstado())) {
            throw new ApiException(HttpStatus.CONFLICT, "cotizacion-no-enviable",
                    "La cotización ya fue " + cotizacion.getEstado().toLowerCase());
        }
        Cliente cliente = obtenerCliente(cotizacion.getClienteId());
        if (cliente.getEmail() == null || cliente.getEmail().isBlank()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "cliente-sin-email",
                    "El cliente no tiene email registrado; agrégalo antes de enviar");
        }
        Empresa empresa = empresaService.actual();
        byte[] pdf = pdf(cotizacion.getId());
        correo.enviarConAdjunto(
                cliente.getEmail(),
                "Cotización %s — %s".formatted(cotizacion.getNumero(), empresa.getNombre()),
                """
                Hola %s,

                Adjunto encontrarás la cotización %s de %s%s.

                Quedamos atentos a tus comentarios.

                %s
                """.formatted(cliente.getNombre(), cotizacion.getNumero(), empresa.getNombre(),
                        cotizacion.getVence() != null
                                ? ", válida hasta el " + FormatoCop.fecha(cotizacion.getVence()) : "",
                        empresa.getNombre()),
                cotizacion.getNumero() + ".pdf", pdf);
        cotizacion.cambiarEstado(Cotizacion.ENVIADA);
        audit.record(usuarioId, "COTIZACION_ENVIADA", "cotizacion", String.valueOf(id),
                Map.of("numero", cotizacion.getNumero(), "para", cliente.getEmail()), null);
        return aDto(cotizacion);
    }

    @Transactional
    public CotizacionDto cambiarEstado(long id, String nuevoEstado, Long usuarioId) {
        Cotizacion cotizacion = obtener(id);
        boolean valido = switch (nuevoEstado) {
            case Cotizacion.ACEPTADA, Cotizacion.RECHAZADA ->
                    Cotizacion.ENVIADA.equals(cotizacion.getEstado());
            default -> false;
        };
        if (!valido) {
            throw new ApiException(HttpStatus.CONFLICT, "transicion-invalida",
                    "No se puede pasar de %s a %s".formatted(cotizacion.getEstado(), nuevoEstado));
        }
        cotizacion.cambiarEstado(nuevoEstado);
        audit.record(usuarioId, "COTIZACION_" + nuevoEstado, "cotizacion", String.valueOf(id),
                Map.of("numero", cotizacion.getNumero()), null);
        return aDto(cotizacion);
    }

    /**
     * Aceptar→convertir en un clic (§9.2.3): una ENVIADA se acepta y factura en la
     * misma transacción; los precios facturados son los cotizados, no los del catálogo.
     */
    @Transactional
    public Factura convertirEnFactura(long id, Long usuarioId) {
        Cotizacion cotizacion = obtener(id);
        if (facturas.existsByCotizacionId(id)) {
            throw new ApiException(HttpStatus.CONFLICT, "cotizacion-ya-facturada",
                    "Esta cotización ya tiene una factura emitida");
        }
        if (Cotizacion.ENVIADA.equals(cotizacion.getEstado())) {
            cotizacion.cambiarEstado(Cotizacion.ACEPTADA);
        } else if (!Cotizacion.ACEPTADA.equals(cotizacion.getEstado())) {
            throw new ApiException(HttpStatus.CONFLICT, "cotizacion-no-convertible",
                    "Solo una cotización enviada o aceptada puede convertirse en factura");
        }
        Factura factura = facturaService.emitirDesdeCotizacion(cotizacion, usuarioId);
        audit.record(usuarioId, "COTIZACION_CONVERTIDA", "cotizacion", String.valueOf(id),
                Map.of("numero", cotizacion.getNumero(), "factura", factura.getNumero()), null);
        return factura;
    }

    @Transactional(readOnly = true)
    public List<CotizacionDto> listado(String estado) {
        List<Cotizacion> lista = (estado == null || estado.isBlank())
                ? cotizaciones.findAllByOrderByActualizadoEnDesc()
                : cotizaciones.findByEstadoOrderByActualizadoEnDesc(estado);
        return lista.stream().map(this::aDto).toList();
    }

    @Transactional(readOnly = true)
    public CotizacionDto detalle(long id) {
        return aDto(obtener(id));
    }

    @Transactional(readOnly = true)
    public byte[] pdf(long id) {
        Cotizacion c = obtener(id);
        Empresa empresa = empresaService.actual();
        Cliente cliente = clientes.findById(c.getClienteId()).orElse(null);
        var totales = totales(c);
        return pdfService.generar(new PdfService.DatosDocumento(
                "COTIZACIÓN", c.getNumero(),
                empresa.getNombre(), empresa.getNit(), empresa.getDireccion(), empresa.getCiudad(),
                cliente != null ? cliente.getNombre() : "—",
                cliente != null && cliente.getNitCc() != null ? "NIT/CC " + cliente.getNitCc() : "—",
                c.getCreadaEn() != null
                        ? LocalDate.ofInstant(c.getCreadaEn(), FormatoCop.BOGOTA) : FormatoCop.hoy(),
                c.getVence(),
                c.getItems().stream().map(i -> new PdfService.LineaDocumento(
                        i.getDescripcion(), i.getCantidad(), i.getPrecioUnitarioCop())).toList(),
                totales.subtotalCop(), empresa.getIvaPct(), totales.ivaCop(), totales.totalCop(),
                c.getEstado(), c.getNotas()));
    }

    private CalculadoraTotales.Totales totales(Cotizacion c) {
        return CalculadoraTotales.calcular(
                c.getItems().stream()
                        .map(i -> new CalculadoraTotales.Linea(i.getCantidad(), i.getPrecioUnitarioCop()))
                        .toList(),
                empresaService.actual().getIvaPct());
    }

    private CotizacionDto aDto(Cotizacion c) {
        var totales = totales(c);
        String nombre = clientes.findById(c.getClienteId()).map(Cliente::getNombre).orElse("—");
        return new CotizacionDto(c.getId(), c.getNumero(), c.getClienteId(), nombre,
                c.getEstado(), c.getVence(), c.getNotas(),
                totales.subtotalCop(), totales.ivaCop(), totales.totalCop(),
                c.getActualizadoEn(), facturas.existsByCotizacionId(c.getId()),
                c.getItems().stream().map(i -> new ItemDto(i.getProductoServicioId(), i.getDescripcion(),
                        i.getCantidad(), i.getPrecioUnitarioCop(),
                        (long) i.getCantidad() * i.getPrecioUnitarioCop())).toList());
    }

    private Cotizacion obtener(long id) {
        return cotizaciones.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "cotizacion-inexistente",
                        "La cotización no existe"));
    }

    private Cliente obtenerCliente(Long clienteId) {
        return clientes.findById(clienteId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "cliente-inexistente",
                        "El cliente no existe"));
    }

    private void validarItems(List<ItemCmd> items) {
        if (items == null || items.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "cotizacion-sin-items",
                    "Una cotización necesita al menos un ítem");
        }
    }

    private List<CotizacionItem> indexar(List<ItemCmd> items) {
        return IntStream.range(0, items.size())
                .mapToObj(ix -> {
                    ItemCmd c = items.get(ix);
                    return new CotizacionItem(c.productoServicioId(), c.descripcion(),
                            c.cantidad(), c.precioUnitarioCop(), ix);
                })
                .collect(Collectors.toCollection(java.util.ArrayList::new));
    }
}
