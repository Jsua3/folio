package folio.comunes;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/** Invariante §9.5.2: subtotal/IVA/total correctos con redondeo COP (half-up al peso). */
class CalculadoraTotalesTest {

    private static final BigDecimal IVA_19 = new BigDecimal("19");

    @Test
    @DisplayName("subtotal exacto, IVA 19% y total sobre múltiples líneas")
    void totalesMultilinea() {
        var totales = CalculadoraTotales.calcular(List.of(
                new CalculadoraTotales.Linea(2, 4_500_000),   // 9.000.000
                new CalculadoraTotales.Linea(1, 2_200_000),   // 2.200.000
                new CalculadoraTotales.Linea(3, 850_000)),    // 2.550.000
                IVA_19);
        assertThat(totales.subtotalCop()).isEqualTo(13_750_000);
        assertThat(totales.ivaCop()).isEqualTo(2_612_500);
        assertThat(totales.totalCop()).isEqualTo(16_362_500);
    }

    @Test
    @DisplayName("el IVA con fracción de peso se redondea half-up")
    void redondeoHalfUp() {
        // 333.333 * 19% = 63.333,27 → 63.333
        var abajo = CalculadoraTotales.calcular(
                List.of(new CalculadoraTotales.Linea(1, 333_333)), IVA_19);
        assertThat(abajo.ivaCop()).isEqualTo(63_333);
        assertThat(abajo.totalCop()).isEqualTo(396_666);

        // 50 * 19% = 9,5 → 10 (half-up)
        var mitad = CalculadoraTotales.calcular(
                List.of(new CalculadoraTotales.Linea(1, 50)), IVA_19);
        assertThat(mitad.ivaCop()).isEqualTo(10);
        assertThat(mitad.totalCop()).isEqualTo(60);
    }

    @Test
    @DisplayName("IVA configurable distinto de 19 se respeta")
    void ivaConfigurable() {
        var cinco = CalculadoraTotales.calcular(
                List.of(new CalculadoraTotales.Linea(1, 1_000_000)), new BigDecimal("5"));
        assertThat(cinco.ivaCop()).isEqualTo(50_000);
        assertThat(cinco.totalCop()).isEqualTo(1_050_000);
    }

    @Test
    @DisplayName("cantidades multiplican el precio congelado de la línea")
    void cantidadPorPrecio() {
        var totales = CalculadoraTotales.calcular(
                List.of(new CalculadoraTotales.Linea(4, 950_000)), IVA_19);
        assertThat(totales.subtotalCop()).isEqualTo(3_800_000);
        assertThat(totales.ivaCop()).isEqualTo(722_000);
        assertThat(totales.totalCop()).isEqualTo(4_522_000);
    }
}
