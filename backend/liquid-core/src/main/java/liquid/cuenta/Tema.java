package liquid.cuenta;

import liquid.web.ApiException;
import org.springframework.http.HttpStatus;

import java.util.Arrays;

/**
 * El tema elegido por el usuario. El valor de cable va en MINUSCULAS porque es
 * el contrato ya congelado de obsidiana-ui (`OgTema = 'oscuro'|'claro'|'sistema'`):
 * lo que se guarde aqui es lo que el frontend lee tal cual.
 *
 * `SISTEMA` no es un tercer aspecto: significa "resuelvelo con
 * prefers-color-scheme". La resolucion es del cliente; el servidor solo custodia
 * la eleccion.
 */
public enum Tema {

    OSCURO("oscuro"),
    CLARO("claro"),
    SISTEMA("sistema");

    private final String valorDeCable;

    Tema(String valorDeCable) {
        this.valorDeCable = valorDeCable;
    }

    public String valorDeCable() {
        return valorDeCable;
    }

    /** Sin tolerancia a mayusculas: ver el test que lo fija. */
    public static Tema desde(String valor) {
        return Arrays.stream(values())
                .filter(t -> t.valorDeCable.equals(valor))
                .findFirst()
                .orElseThrow(() -> new ApiException(
                        HttpStatus.BAD_REQUEST, "tema-desconocido",
                        "Tema desconocido: " + valor + ". Valores validos: oscuro, claro, sistema."));
    }
}
