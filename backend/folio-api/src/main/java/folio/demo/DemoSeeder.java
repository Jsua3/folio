package folio.demo;

import folio.actividades.Actividad;
import folio.actividades.ActividadRepository;
import folio.auth.Usuario;
import folio.auth.UsuarioRepository;
import folio.catalogo.ProductoServicio;
import folio.catalogo.ProductoServicioRepository;
import folio.clientes.Cliente;
import folio.clientes.ClienteRepository;
import folio.comunes.FormatoCop;
import folio.cotizaciones.Cotizacion;
import folio.cotizaciones.CotizacionItem;
import folio.cotizaciones.CotizacionRepository;
import folio.empresa.Empresa;
import folio.empresa.EmpresaRepository;
import folio.facturas.ConsecutivoService;
import folio.facturas.Factura;
import folio.facturas.FacturaItem;
import folio.facturas.FacturaRepository;
import folio.comunes.CalculadoraTotales;
import folio.pipeline.Oportunidad;
import folio.pipeline.OportunidadRepository;
import liquid.security.PasswordHasher;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Random;

/**
 * Semillas demo (§9.4): Cumbre Digital SAS con 24 clientes, 18 oportunidades,
 * 60 actividades, 15 cotizaciones, 22 facturas y catálogo de 10 servicios.
 * Determinista (semilla fija) para que la demo siempre cuente la misma historia.
 */
@Component
public class DemoSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoSeeder.class);
    private static final String PASSWORD_DEMO = "Demo123!";

    private final boolean demoMode;
    private final UsuarioRepository usuarios;
    private final EmpresaRepository empresas;
    private final ClienteRepository clientes;
    private final OportunidadRepository oportunidades;
    private final ActividadRepository actividades;
    private final ProductoServicioRepository catalogo;
    private final CotizacionRepository cotizaciones;
    private final FacturaRepository facturas;
    private final ConsecutivoService consecutivos;
    private final PasswordHasher hasher;

    public DemoSeeder(@Value("${app.demo-mode}") boolean demoMode,
                      UsuarioRepository usuarios, EmpresaRepository empresas,
                      ClienteRepository clientes, OportunidadRepository oportunidades,
                      ActividadRepository actividades, ProductoServicioRepository catalogo,
                      CotizacionRepository cotizaciones, FacturaRepository facturas,
                      ConsecutivoService consecutivos, PasswordHasher hasher) {
        this.demoMode = demoMode;
        this.usuarios = usuarios;
        this.empresas = empresas;
        this.clientes = clientes;
        this.oportunidades = oportunidades;
        this.actividades = actividades;
        this.catalogo = catalogo;
        this.cotizaciones = cotizaciones;
        this.facturas = facturas;
        this.consecutivos = consecutivos;
        this.hasher = hasher;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (!demoMode) {
            log.info("DEMO_MODE=false: sin siembra de datos");
            return;
        }
        if (usuarios.count() > 0) {
            log.info("Datos ya presentes: la siembra demo no se repite");
            return;
        }
        log.info("DEMO_MODE=true: sembrando Cumbre Digital SAS…");
        Random rnd = new Random(20260706L);

        Empresa empresa = empresas.save(new Empresa("Cumbre Digital SAS", "901.234.567-8",
                "Cra. 14 #10-25, Edificio Torre Café, Of. 502", "Armenia",
                new BigDecimal("19"), "CUM"));

        Usuario admin = usuarios.save(new Usuario("admin@cumbre.demo",
                hasher.hash(PASSWORD_DEMO), "Laura Cardona", Usuario.ROL_ADMIN));
        Usuario ventas = usuarios.save(new Usuario("ventas@cumbre.demo",
                hasher.hash(PASSWORD_DEMO), "Andrés Bedoya", Usuario.ROL_VENDEDOR));
        usuarios.save(new Usuario("conta@cumbre.demo",
                hasher.hash(PASSWORD_DEMO), "Paola Rivas", Usuario.ROL_CONTADOR));

        List<ProductoServicio> servicios = sembrarCatalogo();
        List<Cliente> lista = sembrarClientes();
        List<Oportunidad> ops = sembrarOportunidades(lista, admin, ventas, rnd);
        sembrarActividades(lista, ops, admin, ventas, rnd);
        sembrarCotizaciones(lista, servicios, empresa, rnd);
        sembrarFacturas(lista, servicios, empresa, rnd);

        log.info("Siembra demo completa: {} clientes, {} oportunidades, {} actividades, "
                        + "{} cotizaciones, {} facturas",
                clientes.count(), oportunidades.count(), actividades.count(),
                cotizaciones.count(), facturas.count());
    }

    private List<ProductoServicio> sembrarCatalogo() {
        record S(String nombre, long precio) {
        }
        List<S> defs = List.of(
                new S("Desarrollo web corporativo", 4_500_000),
                new S("Tienda en línea (e-commerce)", 7_800_000),
                new S("Aplicación móvil MVP", 12_500_000),
                new S("Diseño UX/UI por sprint", 2_200_000),
                new S("Mantenimiento mensual de plataforma", 950_000),
                new S("Hosting y soporte anual", 1_800_000),
                new S("Consultoría de arquitectura (día)", 850_000),
                new S("Integración de pasarela de pagos", 1_600_000),
                new S("Auditoría de seguridad", 3_200_000),
                new S("Capacitación de equipo (jornada)", 700_000));
        List<ProductoServicio> resultado = new ArrayList<>();
        for (S s : defs) {
            resultado.add(catalogo.save(new ProductoServicio(s.nombre(), s.precio(), "SERVICIO")));
        }
        return resultado;
    }

    private List<Cliente> sembrarClientes() {
        record C(String nombre, String nit, String ciudad, String contacto) {
        }
        List<C> defs = List.of(
                new C("Café Andino Tostadores", "900.101.201-1", "Armenia", "gerencia@cafeandino.co"),
                new C("Hotel Mirador de Salento", "900.102.202-2", "Salento", "reservas@miradorsalento.co"),
                new C("Transportes La Línea", "900.103.203-3", "Calarcá", "operaciones@translalinea.co"),
                new C("Clínica Dental Sonrisa", "900.104.204-4", "Armenia", "citas@clinicasonrisa.co"),
                new C("Ferretería El Constructor", "900.105.205-5", "Montenegro", "compras@elconstructor.co"),
                new C("Academia de Idiomas Bridge", "900.106.206-6", "Armenia", "info@bridgeidiomas.co"),
                new C("Panadería La Espiga", "900.107.207-7", "Circasia", "pedidos@laespiga.co"),
                new C("Agroinsumos del Quindío", "900.108.208-8", "Quimbaya", "ventas@agroquindio.co"),
                new C("Constructora Cordillera", "900.109.209-9", "Armenia", "proyectos@cordillera.co"),
                new C("Restaurante Bambú", "900.110.210-0", "Filandia", "administracion@bambu.co"),
                new C("Gimnasio Vital", "900.111.211-1", "Armenia", "hola@gimnasiovital.co"),
                new C("Óptica Visión Clara", "900.112.212-2", "Calarcá", "servicio@visionclara.co"),
                new C("Distribuidora El Puerto", "900.113.213-3", "La Tebaida", "logistica@elpuerto.co"),
                new C("Colegio Nuevo Horizonte", "900.114.214-4", "Armenia", "rectoria@nuevohorizonte.edu.co"),
                new C("Veterinaria Huellas", "900.115.215-5", "Circasia", "citas@veterinariahuellas.co"),
                new C("Floristería Jardín Real", "900.116.216-6", "Armenia", "pedidos@jardinreal.co"),
                new C("Turismo Valle del Cocora", "900.117.217-7", "Salento", "tours@valledelcocora.co"),
                new C("Inmobiliaria Portal del Café", "900.118.218-8", "Armenia", "comercial@portaldelcafe.co"),
                new C("Laboratorio BioAnálisis", "900.119.219-9", "Armenia", "resultados@bioanalisis.co"),
                new C("Marketing Pixel Media", "900.120.220-0", "Armenia", "cuentas@pixelmedia.co"),
                new C("Textiles La Montaña", "900.121.221-1", "Calarcá", "ventas@textileslamontana.co"),
                new C("Eventos La Hacienda", "900.122.222-2", "Montenegro", "eventos@lahacienda.co"),
                new C("Librería El Faro", "900.123.223-3", "Armenia", "contacto@libreriaelfaro.co"),
                new C("Autopartes El Motor", "900.124.224-4", "La Tebaida", "mostrador@elmotor.co"));
        List<Cliente> resultado = new ArrayList<>();
        for (C c : defs) {
            resultado.add(clientes.save(new Cliente(c.nombre(), c.nit(), c.contacto(),
                    "+57 606 74" + (10000 + resultado.size() * 37) % 90000, c.ciudad(), null)));
        }
        return resultado;
    }

    private List<Oportunidad> sembrarOportunidades(List<Cliente> lista, Usuario admin,
                                                   Usuario ventas, Random rnd) {
        record O(int cliente, String titulo, long valor, String etapa) {
        }
        List<O> defs = List.of(
                new O(0, "Rediseño del sitio web y catálogo de cafés", 6_500_000, "NEGOCIACION"),
                new O(1, "Motor de reservas en línea", 9_800_000, "PROPUESTA"),
                new O(2, "App de rastreo de flota", 14_200_000, "CONTACTADO"),
                new O(3, "Agenda de citas con recordatorios", 5_400_000, "GANADO"),
                new O(4, "Tienda en línea de ferretería", 8_900_000, "NUEVO"),
                new O(5, "Plataforma de cursos virtuales", 11_600_000, "PROPUESTA"),
                new O(6, "Pedidos por WhatsApp integrados", 3_200_000, "CONTACTADO"),
                new O(7, "Sistema de inventario agro", 7_100_000, "NEGOCIACION"),
                new O(8, "Portal de avance de obras", 10_400_000, "NUEVO"),
                new O(9, "Carta digital y reservas", 2_800_000, "GANADO"),
                new O(10, "App de rutinas y membresías", 6_900_000, "CONTACTADO"),
                new O(11, "Agendamiento de exámenes visuales", 4_100_000, "NUEVO"),
                new O(12, "B2B de pedidos mayoristas", 9_300_000, "PROPUESTA"),
                new O(13, "Plataforma de notas y comunicados", 8_200_000, "NEGOCIACION"),
                new O(14, "Historia clínica veterinaria", 5_700_000, "CONTACTADO"),
                new O(15, "Catálogo con pedidos a domicilio", 2_400_000, "PERDIDO"),
                new O(16, "Venta de tours con pasarela de pagos", 7_600_000, "PROPUESTA"),
                new O(17, "CRM de propiedades e interesados", 12_100_000, "NUEVO"));
        List<Oportunidad> resultado = new ArrayList<>();
        for (O o : defs) {
            Oportunidad op = new Oportunidad(lista.get(o.cliente()).getId(), o.titulo(),
                    o.valor(), o.etapa(), rnd.nextBoolean() ? admin.getId() : ventas.getId());
            resultado.add(oportunidades.save(op));
        }
        return resultado;
    }

    private void sembrarActividades(List<Cliente> lista, List<Oportunidad> ops,
                                    Usuario admin, Usuario ventas, Random rnd) {
        String[] tipos = {"NOTA", "LLAMADA", "REUNION", "EMAIL"};
        String[] plantillas = {
                "Llamada de seguimiento: interesados, piden ajustar el alcance de la fase 1.",
                "Reunión en sus oficinas; presentamos la propuesta y quedaron de revisarla con gerencia.",
                "Enviado el brochure de servicios y dos casos de éxito del sector.",
                "Nos pidieron cotización actualizada con el módulo de reportes incluido.",
                "El contacto cambió de cargo; el nuevo responsable es el jefe de operaciones.",
                "Demo remota del prototipo; buena recepción, preguntaron por tiempos de entrega.",
                "Recordatorio de cartera enviado por correo, confirman pago para fin de mes.",
                "Nota interna: priorizar esta cuenta, potencial de proyecto anual.",
                "Se acordó una visita técnica para levantar requerimientos la próxima semana.",
                "Respondieron el correo con observaciones menores al contrato."};
        Instant ahora = Instant.now();
        for (int i = 0; i < 60; i++) {
            Oportunidad op = rnd.nextInt(10) < 7 ? ops.get(rnd.nextInt(ops.size())) : null;
            Long clienteId = op != null ? op.getClienteId()
                    : lista.get(rnd.nextInt(lista.size())).getId();
            Instant fecha = ahora.minusSeconds((long) rnd.nextInt(90 * 24 * 3600));
            actividades.save(new Actividad(clienteId, op == null ? null : op.getId(),
                    rnd.nextBoolean() ? admin.getId() : ventas.getId(),
                    tipos[rnd.nextInt(tipos.length)],
                    plantillas[rnd.nextInt(plantillas.length)], fecha));
        }
    }

    private void sembrarCotizaciones(List<Cliente> lista, List<ProductoServicio> servicios,
                                     Empresa empresa, Random rnd) {
        String[] estados = {Cotizacion.BORRADOR, Cotizacion.BORRADOR, Cotizacion.BORRADOR,
                Cotizacion.ENVIADA, Cotizacion.ENVIADA, Cotizacion.ENVIADA, Cotizacion.ENVIADA,
                Cotizacion.ENVIADA, Cotizacion.ACEPTADA, Cotizacion.ACEPTADA, Cotizacion.ACEPTADA,
                Cotizacion.ACEPTADA, Cotizacion.RECHAZADA, Cotizacion.RECHAZADA, Cotizacion.ENVIADA};
        for (int i = 0; i < 15; i++) {
            long n = consecutivos.siguiente(empresa.getId(), "COTIZACION");
            String numero = consecutivos.formatear("COT", FormatoCop.hoy().getYear(), n);
            Cotizacion c = new Cotizacion(numero, lista.get(rnd.nextInt(lista.size())).getId(),
                    FormatoCop.hoy().plusDays(15 + rnd.nextInt(30)),
                    i % 4 == 0 ? "Incluye dos rondas de ajustes y capacitación de cierre." : null);
            c.reemplazarItems(itemsAleatorios(servicios, rnd, CotizacionItem::new));
            if (!Cotizacion.BORRADOR.equals(estados[i])) {
                c.cambiarEstado(estados[i]);
            }
            cotizaciones.save(c);
        }
    }

    private void sembrarFacturas(List<Cliente> lista, List<ProductoServicio> servicios,
                                 Empresa empresa, Random rnd) {
        LocalDate hoy = FormatoCop.hoy();
        for (int i = 0; i < 22; i++) {
            // Emisión repartida en los últimos ~5 meses; vencimiento a 30 días.
            int diasAtras = switch (i % 5) {
                case 0 -> 5 + rnd.nextInt(20);      // corriente
                case 1 -> 35 + rnd.nextInt(20);     // vencida 1-30
                case 2 -> 65 + rnd.nextInt(20);     // vencida 31-60
                case 3 -> 100 + rnd.nextInt(40);    // vencida +60
                default -> 10 + rnd.nextInt(120);   // mezclado (mayoría pagadas)
            };
            LocalDate emitida = hoy.minusDays(diasAtras);
            LocalDate vence = emitida.plusDays(30);

            List<FacturaItem> items = itemsAleatorios(servicios, rnd, FacturaItem::new);
            var totales = CalculadoraTotales.calcular(items.stream()
                            .map(it -> new CalculadoraTotales.Linea(it.getCantidad(), it.getPrecioUnitarioCop()))
                            .toList(),
                    empresa.getIvaPct());

            long n = consecutivos.siguiente(empresa.getId(), "FACTURA");
            String numero = consecutivos.formatear(empresa.getPrefijoFactura(), emitida.getYear(), n);
            Factura f = new Factura(numero, lista.get(rnd.nextInt(lista.size())).getId(), null,
                    totales.subtotalCop(), totales.ivaCop(), totales.totalCop(), vence);
            f.agregarItems(items);
            f.ajustarFechasDemo(emitida.atTime(LocalTime.of(9 + rnd.nextInt(8), 15))
                    .atZone(FormatoCop.BOGOTA).toInstant(), vence);

            // Mezcla de estados: pagadas (12), anuladas (2), el resto emitidas/vencidas por fecha.
            if (i % 5 == 4 || i % 3 == 0) {
                f.marcarPagada(emitida.plusDays(5 + rnd.nextInt(20))
                        .atTime(14, 0).atZone(FormatoCop.BOGOTA).toInstant());
            } else if (i == 7 || i == 13) {
                f.anular();
            }
            facturas.save(f);
        }
    }

    private interface FabricaItem<T> {
        T crear(Long productoServicioId, String descripcion, int cantidad, long precio, int orden);
    }

    private <T> List<T> itemsAleatorios(List<ProductoServicio> servicios, Random rnd,
                                        FabricaItem<T> fabrica) {
        int cuantos = 1 + rnd.nextInt(3);
        List<T> items = new ArrayList<>();
        for (int j = 0; j < cuantos; j++) {
            ProductoServicio s = servicios.get(rnd.nextInt(servicios.size()));
            items.add(fabrica.crear(s.getId(), s.getNombre(), 1 + rnd.nextInt(3),
                    s.getPrecioCop(), j));
        }
        return items;
    }
}
