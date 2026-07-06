package folio.comunes;

import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;

/** Formatos es-CO: COP sin decimales `$ 1.234.500` y fechas dd/MM/yyyy (§1.3). */
public final class FormatoCop {

    public static final ZoneId BOGOTA = ZoneId.of("America/Bogota");
    public static final DateTimeFormatter FECHA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private static final DecimalFormatSymbols SIMBOLOS = new DecimalFormatSymbols();

    static {
        SIMBOLOS.setGroupingSeparator('.');
    }

    private FormatoCop() {
    }

    public static String moneda(long cop) {
        return "$ " + new DecimalFormat("#,##0", SIMBOLOS).format(cop);
    }

    public static String fecha(LocalDate fecha) {
        return fecha == null ? "—" : FECHA.format(fecha);
    }

    public static LocalDate hoy() {
        return LocalDate.now(BOGOTA);
    }
}
