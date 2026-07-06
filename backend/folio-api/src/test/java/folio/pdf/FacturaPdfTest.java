package folio.pdf;

import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Invariante §9.5.5: el PDF se genera y su texto contiene el número y el total. */
class FacturaPdfTest {

    @Test
    @DisplayName("el PDF de factura contiene número y total formateado COP")
    void pdfConNumeroYTotal() throws Exception {
        PdfService pdf = new PdfService();
        byte[] bytes = pdf.generar(new PdfService.DatosDocumento(
                "FACTURA", "CUM-2026-00042",
                "Cumbre Digital SAS", "901.234.567-8",
                "Cra. 14 #10-25, Armenia", "Armenia",
                "Café Andino Tostadores", "NIT/CC 900.101.201-1",
                LocalDate.of(2026, 7, 6), LocalDate.of(2026, 8, 5),
                List.of(new PdfService.LineaDocumento("Desarrollo web corporativo", 1, 4_500_000),
                        new PdfService.LineaDocumento("Diseño UX/UI por sprint", 1, 2_400_000)),
                6_900_000, new BigDecimal("19"), 1_311_000, 8_211_000,
                "EMITIDA", null));

        assertThat(bytes).isNotEmpty();
        try (PDDocument documento = PDDocument.load(bytes)) {
            String texto = new PDFTextStripper().getText(documento);
            assertThat(texto).contains("CUM-2026-00042");
            assertThat(texto).contains("8.211.000");   // total $ 8.211.000
            assertThat(texto).contains("FACTURA");
        }
    }

    @Test
    @DisplayName("el contenido del cliente se escapa (sin romper el XHTML)")
    void escapaContenido() {
        PdfService pdf = new PdfService();
        byte[] bytes = pdf.generar(new PdfService.DatosDocumento(
                "COTIZACIÓN", "COT-2026-00007",
                "Cumbre Digital SAS", "901.234.567-8", "Armenia", "Armenia",
                "Cliente <& raro>", "—",
                LocalDate.of(2026, 7, 6), null,
                List.of(new PdfService.LineaDocumento("Servicio \"especial\" <prueba>", 2, 100_000)),
                200_000, new BigDecimal("19"), 38_000, 238_000,
                "BORRADOR", "Notas con <etiquetas> & ampersands"));
        assertThat(bytes).isNotEmpty();
    }
}
