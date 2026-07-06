package folio.cotizaciones;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

/** Línea de cotización: el precio queda congelado aquí, no referencia al catálogo vivo. */
@Entity
@Table(name = "cotizacion_item")
public class CotizacionItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "cotizacion_id")
    private Cotizacion cotizacion;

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

    protected CotizacionItem() {
    }

    public CotizacionItem(Long productoServicioId, String descripcion, int cantidad,
                          long precioUnitarioCop, int orden) {
        this.productoServicioId = productoServicioId;
        this.descripcion = descripcion;
        this.cantidad = cantidad;
        this.precioUnitarioCop = precioUnitarioCop;
        this.orden = orden;
    }

    void asignarA(Cotizacion cotizacion) {
        this.cotizacion = cotizacion;
    }

    public Long getId() { return id; }
    public Long getProductoServicioId() { return productoServicioId; }
    public String getDescripcion() { return descripcion; }
    public int getCantidad() { return cantidad; }
    public long getPrecioUnitarioCop() { return precioUnitarioCop; }
    public int getOrden() { return orden; }
}
