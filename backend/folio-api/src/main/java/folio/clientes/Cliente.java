package folio.clientes;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

import java.time.Instant;

@Entity
public class Cliente {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String nombre;

    @Column(name = "nit_cc")
    private String nitCc;

    private String email;

    private String telefono;

    private String ciudad;

    private String notas;

    @Column(name = "creado_en", insertable = false, updatable = false)
    private Instant creadoEn;

    protected Cliente() {
    }

    public Cliente(String nombre, String nitCc, String email, String telefono, String ciudad, String notas) {
        this.nombre = nombre;
        this.nitCc = nitCc;
        this.email = email;
        this.telefono = telefono;
        this.ciudad = ciudad;
        this.notas = notas;
    }

    public Long getId() { return id; }
    public String getNombre() { return nombre; }
    public String getNitCc() { return nitCc; }
    public String getEmail() { return email; }
    public String getTelefono() { return telefono; }
    public String getCiudad() { return ciudad; }
    public String getNotas() { return notas; }
    public Instant getCreadoEn() { return creadoEn; }

    public void actualizar(String nombre, String nitCc, String email, String telefono, String ciudad, String notas) {
        this.nombre = nombre;
        this.nitCc = nitCc;
        this.email = email;
        this.telefono = telefono;
        this.ciudad = ciudad;
        this.notas = notas;
    }
}
