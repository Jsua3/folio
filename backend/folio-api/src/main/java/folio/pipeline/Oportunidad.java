package folio.pipeline;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

import java.time.Instant;
import java.util.List;

@Entity
public class Oportunidad {

    public static final List<String> ETAPAS =
            List.of("NUEVO", "CONTACTADO", "PROPUESTA", "NEGOCIACION", "GANADO", "PERDIDO");

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "cliente_id", nullable = false)
    private Long clienteId;

    @Column(nullable = false)
    private String titulo;

    @Column(name = "valor_estimado_cop", nullable = false)
    private long valorEstimadoCop;

    @Column(nullable = false)
    private String etapa;

    @Column(name = "responsable_id")
    private Long responsableId;

    @Column(name = "creado_en", insertable = false, updatable = false)
    private Instant creadoEn;

    @Column(name = "actualizado_en", nullable = false)
    private Instant actualizadoEn;

    protected Oportunidad() {
    }

    public Oportunidad(Long clienteId, String titulo, long valorEstimadoCop, String etapa, Long responsableId) {
        this.clienteId = clienteId;
        this.titulo = titulo;
        this.valorEstimadoCop = valorEstimadoCop;
        this.etapa = etapa;
        this.responsableId = responsableId;
        this.actualizadoEn = Instant.now();
    }

    public Long getId() { return id; }
    public Long getClienteId() { return clienteId; }
    public String getTitulo() { return titulo; }
    public long getValorEstimadoCop() { return valorEstimadoCop; }
    public String getEtapa() { return etapa; }
    public Long getResponsableId() { return responsableId; }
    public Instant getCreadoEn() { return creadoEn; }
    public Instant getActualizadoEn() { return actualizadoEn; }

    public void actualizar(String titulo, long valorEstimadoCop, Long responsableId) {
        this.titulo = titulo;
        this.valorEstimadoCop = valorEstimadoCop;
        this.responsableId = responsableId;
        this.actualizadoEn = Instant.now();
    }

    public void moverA(String nuevaEtapa) {
        this.etapa = nuevaEtapa;
        this.actualizadoEn = Instant.now();
    }
}
