package liquid.cuenta;

import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Doble en memoria de CuentaStore. No es un mock: guarda de verdad y se le
 * pueden hacer aserciones sobre el estado final, que es lo que interesa
 * comprobar (que se escribio lo correcto), no que se llamo a un metodo.
 *
 * Implementa `emailEnUsoPorOtro` sin distinguir mayusculas, como exige el
 * contrato del puerto: si el doble fuera mas permisivo que las
 * implementaciones reales, los tests de aqui mentirian.
 */
class CuentaStoreFalso implements CuentaStore {

    record Fila(String email, String nombre, String hash, Map<String, Object> preferencias) {
    }

    final Map<Long, Fila> filas = new HashMap<>();

    void sembrar(long id, String email, String nombre, String hash) {
        filas.put(id, new Fila(email, nombre, hash, new LinkedHashMap<>()));
    }

    @Override
    public Optional<String> hashDe(long usuarioId) {
        return Optional.ofNullable(filas.get(usuarioId)).map(Fila::hash);
    }

    @Override
    public void actualizarHash(long usuarioId, String hashNuevo) {
        Fila f = filas.get(usuarioId);
        filas.put(usuarioId, new Fila(f.email(), f.nombre(), hashNuevo, f.preferencias()));
    }

    @Override
    public boolean emailEnUsoPorOtro(String email, long usuarioId) {
        return filas.entrySet().stream()
                .anyMatch(e -> e.getKey() != usuarioId && e.getValue().email().equalsIgnoreCase(email));
    }

    @Override
    public boolean actualizarPerfil(long usuarioId, String nombre, String email) {
        Fila f = filas.get(usuarioId);
        if (f == null) {
            return false;
        }
        filas.put(usuarioId, new Fila(email, nombre, f.hash(), f.preferencias()));
        return true;
    }

    @Override
    public Map<String, Object> preferenciasDe(long usuarioId) {
        Fila f = filas.get(usuarioId);
        return f == null ? Map.of() : f.preferencias();
    }

    @Override
    public boolean actualizarPreferencias(long usuarioId, Map<String, Object> preferencias) {
        Fila f = filas.get(usuarioId);
        if (f == null) {
            return false;
        }
        filas.put(usuarioId, new Fila(f.email(), f.nombre(), f.hash(), new LinkedHashMap<>(preferencias)));
        return true;
    }
}
