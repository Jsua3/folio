package folio.cotizaciones;

import jakarta.persistence.CascadeType;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.OneToMany;
import jakarta.persistence.OrderBy;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Entity
public class Cotizacion {

    public static final String BORRADOR = "BORRADOR";
    public static final String ENVIADA = "ENVIADA";
    public static final String ACEPTADA = "ACEPTADA";
    public static final String RECHAZADA = "RECHAZADA";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String numero;

    @Column(name = "cliente_id", nullable = false)
    private Long clienteId;

    @Column(nullable = false)
    private String estado = BORRADOR;

    private LocalDate vence;

    private String notas;

    @Column(name = "creada_en", insertable = false, updatable = false)
    private Instant creadaEn;

    @Column(name = "actualizado_en", nullable = false)
    private Instant actualizadoEn = Instant.now();

    @OneToMany(mappedBy = "cotizacion", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("orden ASC")
    private List<CotizacionItem> items = new ArrayList<>();

    protected Cotizacion() {
    }

    public Cotizacion(String numero, Long clienteId, LocalDate vence, String notas) {
        this.numero = numero;
        this.clienteId = clienteId;
        this.vence = vence;
        this.notas = notas;
    }

    public Long getId() { return id; }
    public String getNumero() { return numero; }
    public Long getClienteId() { return clienteId; }
    public String getEstado() { return estado; }
    public LocalDate getVence() { return vence; }
    public String getNotas() { return notas; }
    public Instant getCreadaEn() { return creadaEn; }
    public Instant getActualizadoEn() { return actualizadoEn; }
    public List<CotizacionItem> getItems() { return items; }

    public void reemplazarItems(List<CotizacionItem> nuevos) {
        items.clear();
        nuevos.forEach(item -> {
            item.asignarA(this);
            items.add(item);
        });
        this.actualizadoEn = Instant.now();
    }

    public void actualizarDatos(Long clienteId, LocalDate vence, String notas) {
        this.clienteId = clienteId;
        this.vence = vence;
        this.notas = notas;
        this.actualizadoEn = Instant.now();
    }

    public void cambiarEstado(String nuevoEstado) {
        this.estado = nuevoEstado;
        this.actualizadoEn = Instant.now();
    }
}
