package folio.pdf;

import com.openhtmltopdf.pdfboxout.PdfRendererBuilder;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.List;

import folio.comunes.FormatoCop;

/**
 * PDF sobrio con openhtmltopdf (§9.2.4) sobre una plantilla XHTML propia
 * (Obsidiana impreso: papel claro, acento champagne profundo, serif de encabezado).
 */
@Service
public class PdfService {

    public record LineaDocumento(String descripcion, int cantidad, long precioUnitarioCop) {
    }

    public record DatosDocumento(
            String tipo,               // "FACTURA" | "COTIZACIÓN"
            String numero,
            String empresaNombre,
            String empresaNit,
            String empresaDireccion,
            String empresaCiudad,
            String clienteNombre,
            String clienteNit,
            LocalDate fecha,
            LocalDate vence,
            List<LineaDocumento> lineas,
            long subtotalCop,
            BigDecimal ivaPct,
            long ivaCop,
            long totalCop,
            String estado,
            String notas
    ) {
    }

    private final String plantilla;

    public PdfService() {
        try {
            this.plantilla = new ClassPathResource("plantillas/documento.html")
                    .getContentAsString(StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo cargar la plantilla PDF", e);
        }
    }

    public byte[] generar(DatosDocumento datos) {
        String html = plantilla
                .replace("{{TIPO}}", esc(datos.tipo()))
                .replace("{{NUMERO}}", esc(datos.numero()))
                .replace("{{EMPRESA_NOMBRE}}", esc(datos.empresaNombre()))
                .replace("{{EMPRESA_NIT}}", esc(datos.empresaNit()))
                .replace("{{EMPRESA_DIRECCION}}", esc(datos.empresaDireccion()))
                .replace("{{EMPRESA_CIUDAD}}", esc(datos.empresaCiudad()))
                .replace("{{CLIENTE_NOMBRE}}", esc(datos.clienteNombre()))
                .replace("{{CLIENTE_NIT}}", esc(datos.clienteNit()))
                .replace("{{FECHA}}", FormatoCop.fecha(datos.fecha()))
                .replace("{{VENCE_ETIQUETA}}", "FACTURA".equals(datos.tipo()) ? "Vence" : "Válida hasta")
                .replace("{{VENCE}}", FormatoCop.fecha(datos.vence()))
                .replace("{{FILAS}}", filas(datos.lineas()))
                .replace("{{SUBTOTAL}}", FormatoCop.moneda(datos.subtotalCop()))
                .replace("{{IVA_PCT}}", datos.ivaPct().stripTrailingZeros().toPlainString())
                .replace("{{IVA}}", FormatoCop.moneda(datos.ivaCop()))
                .replace("{{TOTAL}}", FormatoCop.moneda(datos.totalCop()))
                .replace("{{ESTADO}}", esc(datos.estado()))
                .replace("{{NOTAS}}", datos.notas() == null || datos.notas().isBlank()
                        ? "" : "<div class=\"notas\">" + esc(datos.notas()) + "</div>");

        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            new PdfRendererBuilder()
                    .useFastMode()
                    .withHtmlContent(html, null)
                    .toStream(out)
                    .run();
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException("No se pudo generar el PDF " + datos.numero(), e);
        }
    }

    private String filas(List<LineaDocumento> lineas) {
        StringBuilder sb = new StringBuilder();
        for (LineaDocumento l : lineas) {
            sb.append("<tr><td>").append(esc(l.descripcion()))
                    .append("</td><td class=\"num\">").append(l.cantidad())
                    .append("</td><td class=\"num\">").append(FormatoCop.moneda(l.precioUnitarioCop()))
                    .append("</td><td class=\"num\">")
                    .append(FormatoCop.moneda((long) l.cantidad() * l.precioUnitarioCop()))
                    .append("</td></tr>");
        }
        return sb.toString();
    }

    private String esc(String s) {
        if (s == null) return "—";
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
}
