package liquid.cuenta;

import liquid.web.ApiException;
import org.springframework.http.HttpStatus;

/**
 * Unica fuente de "que es una contrasena aceptable" en el portafolio.
 *
 * Deliberadamente SIN reglas de composicion (mayusculas, digitos, simbolos):
 * NIST SP 800-63B las desaconseja porque empujan a patrones predecibles
 * —Password1!— sin ganar entropia real. Lo que se exige es longitud, que es la
 * variable que si la aporta. El umbral es 8 y no mas porque `Demo123!`, la
 * contrasena de las semillas de los cinco proyectos, tiene que seguir siendo
 * valida: una politica que impida a la demo cambiar su propia contrasena por la
 * que ya usa es una politica mal calibrada.
 */
public final class PoliticaContrasena {

    public static final int LONGITUD_MINIMA = 8;

    private PoliticaContrasena() {
    }

    /**
     * @param nueva la contrasena propuesta, en claro
     * @param actual la contrasena en claro que el usuario acaba de verificar; puede ser null
     * @throws ApiException 422 si no cumple la politica
     */
    public static void exigirAceptable(String nueva, String actual) {
        if (nueva == null || nueva.strip().length() < LONGITUD_MINIMA) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "contrasena-debil",
                    "La contrasena debe tener al menos " + LONGITUD_MINIMA + " caracteres.");
        }
        if (nueva.equals(actual)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "contrasena-repetida",
                    "La contrasena nueva debe ser distinta de la actual.");
        }
    }
}
