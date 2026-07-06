package folio.catalogo;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

@Entity
@Table(name = "producto_servicio")
public class ProductoServicio {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String nombre;

    @Column(name = "precio_cop", nullable = false)
    private long precioCop;

    @Column(nullable = false)
    private String tipo;

    @Column(nullable = false)
    private boolean activo = true;

    protected ProductoServicio() {
    }

    public ProductoServicio(String nombre, long precioCop, String tipo) {
        this.nombre = nombre;
        this.precioCop = precioCop;
        this.tipo = tipo;
    }

    public Long getId() { return id; }
    public String getNombre() { return nombre; }
    public long getPrecioCop() { return precioCop; }
    public String getTipo() { return tipo; }
    public boolean isActivo() { return activo; }

    public void actualizar(String nombre, long precioCop, String tipo, boolean activo) {
        this.nombre = nombre;
        this.precioCop = precioCop;
        this.tipo = tipo;
        this.activo = activo;
    }
}
