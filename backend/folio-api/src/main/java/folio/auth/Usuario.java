package folio.auth;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;
import java.util.Map;

@Entity
public class Usuario {

    public static final String ROL_ADMIN = "ADMIN";
    public static final String ROL_VENDEDOR = "VENDEDOR";
    public static final String ROL_CONTADOR = "CONTADOR";

    private static final TypeReference<Map<String, Object>> PREFERENCIAS_MAPA = new TypeReference<>() {
    };

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String email;

    @Column(nullable = false)
    private String hash;

    @Column(nullable = false)
    private String nombre;

    @Column(nullable = false)
    private String rol;

    @Column(name = "creado_en", insertable = false, updatable = false)
    private Instant creadoEn;

    /**
     * Preferencias de interfaz, jsonb. Se mapea como String y NO como Map: hay
     * DOS lectores directos de este campo —CuentaStoreJpa.preferenciasDe (con
     * cerrojo, para el read-modify-write de actualizarPreferencias) y
     * AuthController.me (sin cerrojo, sobre la entidad ya cargada por
     * findById)—, y los dos ya tienen que hablar Jackson para cumplir el
     * contrato de CuentaStore (Map<String,Object>) o para responder el DTO;
     * un Map mapeado por Hibernate anadiria un SEGUNDO camino de serializacion
     * con sus propias reglas de dirty-checking sobre un objeto mutable, encima
     * del que ya usan esos dos consumidores. `preferenciasComoMapa` es el unico
     * sitio que hace ese parseo: los dos lectores lo llaman en vez de
     * reimplementarlo.
     *
     * El valor inicial "{}" no es redundante con el DEFAULT de la columna: el
     * DEFAULT solo actua cuando el INSERT no menciona la columna, y Hibernate
     * la menciona siempre. Sin esto, cada usuario nuevo del seeder violaria el
     * NOT NULL.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(nullable = false)
    private String preferencias = "{}";

    protected Usuario() {
    }

    public Usuario(String email, String hash, String nombre, String rol) {
        this.email = email;
        this.hash = hash;
        this.nombre = nombre;
        this.rol = rol;
    }

    public Long getId() { return id; }
    public String getEmail() { return email; }
    public String getHash() { return hash; }
    public String getNombre() { return nombre; }
    public String getRol() { return rol; }
    public Instant getCreadoEn() { return creadoEn; }
    public String getPreferencias() { return preferencias; }

    public void setPreferencias(String preferencias) { this.preferencias = preferencias; }

    /**
     * Unico punto de parseo del jsonb crudo a mapa: CuentaStoreJpa.preferenciasDe
     * y AuthController.me llaman a este metodo en vez de reimplementar el mismo
     * guard ternario cada uno por su lado. Recibe el ObjectMapper del llamador
     * porque Usuario es una entidad JPA y no lo posee.
     */
    public Map<String, Object> preferenciasComoMapa(ObjectMapper mapper) {
        try {
            return preferencias == null || preferencias.isBlank()
                    ? Map.of()
                    : mapper.readValue(preferencias, PREFERENCIAS_MAPA);
        } catch (Exception e) {
            throw new IllegalStateException("preferencias ilegibles", e);
        }
    }

    /** El correo llega ya normalizado por CuentaService (strip + lowercase ROOT). */
    public void actualizarPerfil(String nombre, String email) {
        this.nombre = nombre;
        this.email = email;
    }

    public void cambiarHash(String hash) {
        this.hash = hash;
    }
}
