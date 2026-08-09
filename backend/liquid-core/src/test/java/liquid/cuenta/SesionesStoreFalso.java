package liquid.cuenta;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Doble en memoria de SesionesStore. Guarda las sesiones vivas POR USUARIO y
 * respeta el contrato: revoca todas menos `jtiConservado`, y todas si es null
 * — pero SOLO dentro de las sesiones del `usuarioId` pedido. Antes este doble
 * ignoraba `usuarioId` por completo (una unica lista `vivas` compartida), asi
 * que ninguna prueba distinguia "revocar las sesiones de este usuario" de
 * "revocar las de cualquiera": cambiar la llamada del servicio para que pase
 * un id equivocado dejaba la suite en verde igual.
 */
class SesionesStoreFalso implements SesionesStore {

    private final Map<Long, List<String>> porUsuario = new HashMap<>();

    /** Siembra sesiones vivas para un usuario concreto. */
    void sembrarVivas(long usuarioId, String... jtis) {
        porUsuario.computeIfAbsent(usuarioId, k -> new ArrayList<>()).addAll(List.of(jtis));
    }

    /** Las sesiones vivas de un usuario concreto, para hacer aserciones. */
    List<String> vivasDe(long usuarioId) {
        return porUsuario.getOrDefault(usuarioId, List.of());
    }

    @Override
    public int revocarTodasMenos(long usuarioId, String jtiConservado) {
        List<String> vivas = porUsuario.getOrDefault(usuarioId, new ArrayList<>());
        List<String> aRevocar = vivas.stream().filter(j -> !j.equals(jtiConservado)).toList();
        vivas.removeAll(aRevocar);
        return aRevocar.size();
    }
}
