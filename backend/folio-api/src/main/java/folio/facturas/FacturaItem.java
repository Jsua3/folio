package folio.facturas;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** Línea de factura: precios congelados al momento de la emisión. */
@Entity
@Table(name = "factura_item")
public class FacturaItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "factura_id")
    private Factura factura;

    @Column(name = "producto_servicio_id")
    private Long productoServicioId;

    @Column(nullable = false)
    private String descripcion;

    @Column(nullable = false)
    private int cantidad;

    @Column(name = "precio_unitario_cop", nullable = false)
    private long precioUnitarioCop;

    @Column(nullable = false)
    private int orden;

    protected FacturaItem() {
    }

    public FacturaItem(Long productoServicioId, String descripcion, int cantidad,
                       long precioUnitarioCop, int orden) {
        this.productoServicioId = productoServicioId;
        this.descripcion = descripcion;
        this.cantidad = cantidad;
        this.precioUnitarioCop = precioUnitarioCop;
        this.orden = orden;
    }

    void asignarA(Factura factura) {
        this.factura = factura;
    }

    public Long getId() { return id; }
    public Long getProductoServicioId() { return productoServicioId; }
    public String getDescripcion() { return descripcion; }
    public int getCantidad() { return cantidad; }
    public long getPrecioUnitarioCop() { return precioUnitarioCop; }
    public int getOrden() { return orden; }
}
