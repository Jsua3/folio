package folio.auth;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import liquid.cuenta.CuentaStore;
import org.springframework.stereotype.Component;

import java.util.Map;
import java.util.Optional;

/**
 * Implementacion del puerto CuentaStore sobre el esquema de Folio (JPA, como
 * Atrio; Savia, Pulso y Cauce lo hacen con JdbcTemplate).
 */
@Component
public class CuentaStoreJpa implements CuentaStore {

    private static final TypeReference<Map<String, Object>> MAPA = new TypeReference<>() {
    };

    private final UsuarioRepository usuarios;
    private final ObjectMapper mapper;

    public CuentaStoreJpa(UsuarioRepository usuarios, ObjectMapper mapper) {
        this.usuarios = usuarios;
        this.mapper = mapper;
    }

    @Override
    public Optional<String> hashDe(long usuarioId) {
        return usuarios.findById(usuarioId).map(Usuario::getHash);
    }

    @Override
    public void actualizarHash(long usuarioId, String hashNuevo) {
        usuarios.findById(usuarioId).ifPresent(u -> u.cambiarHash(hashNuevo));
    }

    @Override
    public boolean emailEnUsoPorOtro(String email, long usuarioId) {
        return usuarios.existeOtroConEmail(email, usuarioId);
    }

    /**
     * No hay `save` porque no hace falta: la entidad viene gestionada dentro de
     * la transaccion que abre @Transactional en CuentaService, y el dirty
     * checking de Hibernate emite el UPDATE al hacer flush. Devuelve false —y
     * no lanza— si el usuario ya no existe, para que los cinco proyectos
     * respondan lo mismo (javadoc del puerto).
     */
    @Override
    public boolean actualizarPerfil(long usuarioId, String nombre, String email) {
        return usuarios.findById(usuarioId)
                .map(u -> {
                    u.actualizarPerfil(nombre, email);
                    return true;
                })
                .orElse(false);
    }

    /**
     * `findByIdBloqueando` y no `findById`, a proposito: este metodo es la
     * LECTURA de un read-modify-write y el puerto exige bloquear la fila
     * (`@Lock(PESSIMISTIC_WRITE)` en los dos proyectos con JPA; `SELECT … FOR
     * UPDATE` en los tres con JdbcTemplate).
     */
    @Override
    public Map<String, Object> preferenciasDe(long usuarioId) {
        return usuarios.findByIdBloqueando(usuarioId)
                .map(u -> leer(u.getPreferencias()))
                .orElseGet(Map::of);
    }

    @Override
    public boolean actualizarPreferencias(long usuarioId, Map<String, Object> preferencias) {
        return usuarios.findById(usuarioId)
                .map(u -> {
                    u.setPreferencias(escribir(preferencias));
                    return true;
                })
                .orElse(false);
    }

    private Map<String, Object> leer(String json) {
        try {
            return json == null || json.isBlank() ? Map.of() : mapper.readValue(json, MAPA);
        } catch (Exception e) {
            throw new IllegalStateException("preferencias ilegibles", e);
        }
    }

    private String escribir(Map<String, Object> preferencias) {
        try {
            return mapper.writeValueAsString(preferencias);
        } catch (Exception e) {
            throw new IllegalStateException("preferencias no serializables", e);
        }
    }
}
