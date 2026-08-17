package folio.auth;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.time.Instant;

@Entity
public class Usuario {

    public static final String ROL_ADMIN = "ADMIN";
    public static final String ROL_VENDEDOR = "VENDEDOR";
    public static final String ROL_CONTADOR = "CONTADOR";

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
     * Preferencias de interfaz, jsonb. Se mapea como String y NO como Map: el
     * unico consumidor es CuentaStoreJpa, que ya tiene que hablar Jackson para
     * cumplir el puerto (Map<String,Object>), y un Map mapeado por Hibernate
     * anadiria un segundo camino de serializacion con sus propias reglas de
     * dirty-checking sobre un objeto mutable.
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

    /** El correo llega ya normalizado por CuentaService (strip + lowercase ROOT). */
    public void actualizarPerfil(String nombre, String email) {
        this.nombre = nombre;
        this.email = email;
    }

    public void cambiarHash(String hash) {
        this.hash = hash;
    }
}
