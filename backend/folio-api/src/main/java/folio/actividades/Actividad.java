package folio.actividades;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

import java.time.Instant;

@Entity
public class Actividad {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "cliente_id", nullable = false)
    private Long clienteId;

    @Column(name = "oportunidad_id")
    private Long oportunidadId;

    @Column(name = "usuario_id")
    private Long usuarioId;

    @Column(nullable = false)
    private String tipo;

    @Column(nullable = false)
    private String contenido;

    @Column(nullable = false)
    private Instant fecha;

    protected Actividad() {
    }

    public Actividad(Long clienteId, Long oportunidadId, Long usuarioId,
                     String tipo, String contenido, Instant fecha) {
        this.clienteId = clienteId;
        this.oportunidadId = oportunidadId;
        this.usuarioId = usuarioId;
        this.tipo = tipo;
        this.contenido = contenido;
        this.fecha = fecha;
    }

    public Long getId() { return id; }
    public Long getClienteId() { return clienteId; }
    public Long getOportunidadId() { return oportunidadId; }
    public Long getUsuarioId() { return usuarioId; }
    public String getTipo() { return tipo; }
    public String getContenido() { return contenido; }
    public Instant getFecha() { return fecha; }
}
