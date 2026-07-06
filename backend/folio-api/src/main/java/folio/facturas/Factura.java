package folio.facturas;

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
public class Factura {

    public static final String EMITIDA = "EMITIDA";
    public static final String PAGADA = "PAGADA";
    public static final String VENCIDA = "VENCIDA";
    public static final String ANULADA = "ANULADA";

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, unique = true)
    private String numero;

    @Column(name = "cliente_id", nullable = false)
    private Long clienteId;

    @Column(name = "cotizacion_id")
    private Long cotizacionId;

    @Column(name = "subtotal_cop", nullable = false)
    private long subtotalCop;

    @Column(name = "iva_cop", nullable = false)
    private long ivaCop;

    @Column(name = "total_cop", nullable = false)
    private long totalCop;

    @Column(nullable = false)
    private String estado = EMITIDA;

    @Column(name = "emitida_en", nullable = false)
    private Instant emitidaEn = Instant.now();

    @Column(nullable = false)
    private LocalDate vence;

    @Column(name = "pagada_en")
    private Instant pagadaEn;

    @OneToMany(mappedBy = "factura", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("orden ASC")
    private List<FacturaItem> items = new ArrayList<>();

    protected Factura() {
    }

    public Factura(String numero, Long clienteId, Long cotizacionId,
                   long subtotalCop, long ivaCop, long totalCop, LocalDate vence) {
        this.numero = numero;
        this.clienteId = clienteId;
        this.cotizacionId = cotizacionId;
        this.subtotalCop = subtotalCop;
        this.ivaCop = ivaCop;
        this.totalCop = totalCop;
        this.vence = vence;
    }

    public Long getId() { return id; }
    public String getNumero() { return numero; }
    public Long getClienteId() { return clienteId; }
    public Long getCotizacionId() { return cotizacionId; }
    public long getSubtotalCop() { return subtotalCop; }
    public long getIvaCop() { return ivaCop; }
    public long getTotalCop() { return totalCop; }
    public String getEstado() { return estado; }
    public Instant getEmitidaEn() { return emitidaEn; }
    public LocalDate getVence() { return vence; }
    public Instant getPagadaEn() { return pagadaEn; }
    public List<FacturaItem> getItems() { return items; }

    public void agregarItems(List<FacturaItem> nuevos) {
        nuevos.forEach(item -> {
            item.asignarA(this);
            items.add(item);
        });
    }

    /** VENCIDA es un estado derivado: EMITIDA con fecha de pago superada. */
    public String estadoEfectivo(LocalDate hoy) {
        if (EMITIDA.equals(estado) && vence.isBefore(hoy)) {
            return VENCIDA;
        }
        return estado;
    }

    public void marcarPagada(Instant momento) {
        this.estado = PAGADA;
        this.pagadaEn = momento;
    }

    public void anular() {
        this.estado = ANULADA;
    }

    /** Solo para el seeder demo: fechas históricas verosímiles. */
    public void ajustarFechasDemo(Instant emitidaEn, LocalDate vence) {
        this.emitidaEn = emitidaEn;
        this.vence = vence;
    }
}
