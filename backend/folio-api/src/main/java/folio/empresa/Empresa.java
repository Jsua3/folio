package folio.empresa;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;

import java.math.BigDecimal;

@Entity
public class Empresa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String nombre;

    @Column(nullable = false)
    private String nit;

    private String direccion;

    private String ciudad;

    @Column(name = "iva_pct", nullable = false)
    private BigDecimal ivaPct;

    @Column(name = "prefijo_factura", nullable = false)
    private String prefijoFactura;

    @Column(name = "logo_url")
    private String logoUrl;

    protected Empresa() {
    }

    public Empresa(String nombre, String nit, String direccion, String ciudad,
                   BigDecimal ivaPct, String prefijoFactura) {
        this.nombre = nombre;
        this.nit = nit;
        this.direccion = direccion;
        this.ciudad = ciudad;
        this.ivaPct = ivaPct;
        this.prefijoFactura = prefijoFactura;
    }

    public Long getId() { return id; }
    public String getNombre() { return nombre; }
    public String getNit() { return nit; }
    public String getDireccion() { return direccion; }
    public String getCiudad() { return ciudad; }
    public BigDecimal getIvaPct() { return ivaPct; }
    public String getPrefijoFactura() { return prefijoFactura; }
    public String getLogoUrl() { return logoUrl; }

    public void actualizar(String nombre, String nit, String direccion, String ciudad,
                           BigDecimal ivaPct, String prefijoFactura) {
        this.nombre = nombre;
        this.nit = nit;
        this.direccion = direccion;
        this.ciudad = ciudad;
        this.ivaPct = ivaPct;
        this.prefijoFactura = prefijoFactura;
    }
}
