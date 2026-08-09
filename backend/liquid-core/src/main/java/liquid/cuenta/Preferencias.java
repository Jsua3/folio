package liquid.cuenta;

import liquid.web.ApiException;
import org.springframework.http.HttpStatus;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

/**
 * Valida y funde el jsonb de `usuario.preferencias`.
 *
 * Es un jsonb y no una columna `tema` porque anadir una preferencia no debe
 * costar una migracion en cinco proyectos. El precio de esa libertad es que
 * alguien tiene que vigilar que dentro no entre basura: eso es esta clase.
 */
public final class Preferencias {

    /** Claves reconocidas. Anadir una aqui es todo el coste de una preferencia nueva. */
    private static final Set<String> CLAVES = Set.of("tema");

    private Preferencias() {
    }

    /**
     * Devuelve un mapa NUEVO con `parche` aplicado sobre `actuales`. No muta
     * ninguno de los dos: el llamador decide si persiste el resultado.
     */
    public static Map<String, Object> fundir(Map<String, Object> actuales, Map<String, Object> parche) {
        Map<String, Object> resultado = new LinkedHashMap<>(actuales == null ? Map.of() : actuales);
        for (Map.Entry<String, Object> entrada : parche.entrySet()) {
            String clave = entrada.getKey();
            if (!CLAVES.contains(clave)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "preferencia-desconocida",
                        "Preferencia desconocida: " + clave);
            }
            if ("tema".equals(clave)) {
                // Valida y normaliza de una vez: lo que se guarda es el valor de cable.
                resultado.put(clave, Tema.desde(String.valueOf(entrada.getValue())).valorDeCable());
            }
        }
        return resultado;
    }
}
