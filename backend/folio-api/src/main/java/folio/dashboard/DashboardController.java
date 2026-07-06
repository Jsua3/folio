package folio.dashboard;

import folio.comunes.FormatoCop;
import folio.facturas.FacturaService;
import folio.pipeline.Oportunidad;
import liquid.security.AuthPrincipal;
import liquid.security.CurrentUser;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.LocalDate;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Dashboard comercial (§9.2.5): embudo, ventas del mes, facturas vencidas y top clientes.
 * Los números de facturación solo llegan a roles con facturación (ADMIN/CONTADOR).
 */
@RestController
@RequestMapping("/api/dashboard")
public class DashboardController {

    private final JdbcTemplate jdbc;
    private final FacturaService facturaService;

    public DashboardController(JdbcTemplate jdbc, FacturaService facturaService) {
        this.jdbc = jdbc;
        this.facturaService = facturaService;
    }

    public record EtapaEmbudo(String etapa, int cantidad, long totalCop) {
    }

    public record TopCliente(long clienteId, String nombre, long facturadoCop) {
    }

    public record Dashboard(
            List<EtapaEmbudo> embudo,
            long ventasMesCop,          // facturado del mes en curso (no anuladas)
            long ventasMesAnteriorCop,
            Long vencidasCop,           // null para roles sin facturación
            Integer vencidasCantidad,
            FacturaService.AgingResumen aging,
            List<TopCliente> topClientes
    ) {
    }

    @GetMapping
    public Dashboard dashboard(@CurrentUser AuthPrincipal usuario) {
        boolean veFacturacion = usuario.hasRole("ADMIN") || usuario.hasRole("CONTADOR");

        Map<String, EtapaEmbudo> porEtapa = jdbc.query("""
                        SELECT etapa, count(*) AS cantidad, coalesce(sum(valor_estimado_cop), 0) AS total
                        FROM oportunidad GROUP BY etapa
                        """,
                        (rs, i) -> new EtapaEmbudo(rs.getString("etapa"), rs.getInt("cantidad"),
                                rs.getLong("total")))
                .stream().collect(Collectors.toMap(EtapaEmbudo::etapa, e -> e));
        List<EtapaEmbudo> embudo = Oportunidad.ETAPAS.stream()
                .map(e -> porEtapa.getOrDefault(e, new EtapaEmbudo(e, 0, 0)))
                .toList();

        LocalDate hoy = FormatoCop.hoy();
        long ventasMes = facturadoEntre(hoy.withDayOfMonth(1), hoy.plusDays(1));
        LocalDate inicioAnterior = hoy.withDayOfMonth(1).minusMonths(1);
        long ventasMesAnterior = facturadoEntre(inicioAnterior, hoy.withDayOfMonth(1));

        Long vencidasCop = null;
        Integer vencidasCantidad = null;
        FacturaService.AgingResumen aging = null;
        List<TopCliente> top = List.of();
        if (veFacturacion) {
            var vencidas = jdbc.queryForMap("""
                    SELECT count(*) AS cantidad, coalesce(sum(total_cop), 0) AS total
                    FROM factura WHERE estado = 'EMITIDA' AND vence < ?
                    """, hoy);
            vencidasCantidad = ((Number) vencidas.get("cantidad")).intValue();
            vencidasCop = ((Number) vencidas.get("total")).longValue();
            aging = facturaService.aging();
            top = jdbc.query("""
                    SELECT c.id, c.nombre, sum(f.total_cop) AS facturado
                    FROM factura f JOIN cliente c ON c.id = f.cliente_id
                    WHERE f.estado <> 'ANULADA'
                    GROUP BY c.id, c.nombre
                    ORDER BY facturado DESC
                    LIMIT 5
                    """, (rs, i) -> new TopCliente(rs.getLong("id"), rs.getString("nombre"),
                    rs.getLong("facturado")));
        }

        return new Dashboard(embudo, ventasMes, ventasMesAnterior,
                vencidasCop, vencidasCantidad, aging, top);
    }

    private long facturadoEntre(LocalDate desdeInclusive, LocalDate hastaExclusive) {
        ZonedDateTime desde = desdeInclusive.atStartOfDay(FormatoCop.BOGOTA);
        ZonedDateTime hasta = hastaExclusive.atStartOfDay(FormatoCop.BOGOTA);
        Long total = jdbc.queryForObject("""
                        SELECT coalesce(sum(total_cop), 0) FROM factura
                        WHERE estado <> 'ANULADA' AND emitida_en >= ? AND emitida_en < ?
                        """,
                Long.class,
                java.sql.Timestamp.from(desde.toInstant()),
                java.sql.Timestamp.from(hasta.toInstant()));
        return total == null ? 0 : total;
    }
}
