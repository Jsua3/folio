package folio.comunes;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.List;

/**
 * Totales en COP sin decimales (§1.3). El subtotal es exacto (enteros);
 * el ÚNICO punto de redondeo es el IVA, half-up al peso.
 */
public final class CalculadoraTotales {

    public record Linea(int cantidad, long precioUnitarioCop) {
    }

    public record Totales(long subtotalCop, long ivaCop, long totalCop) {
    }

    private CalculadoraTotales() {
    }

    public static Totales calcular(List<Linea> lineas, BigDecimal ivaPct) {
        long subtotal = lineas.stream()
                .mapToLong(l -> (long) l.cantidad() * l.precioUnitarioCop())
                .sum();
        long iva = BigDecimal.valueOf(subtotal)
                .multiply(ivaPct)
                .divide(BigDecimal.valueOf(100), 0, RoundingMode.HALF_UP)
                .longValueExact();
        return new Totales(subtotal, iva, subtotal + iva);
    }
}
