package folio.demo;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;

/**
 * Guion de las actividades demo (§1.1: cero lorem ipsum).
 *
 * <p>Cada tipo de actividad tiene su propio repertorio —una llamada no se redacta
 * como una reunión— y se lleva memoria de lo ya escrito en el timeline de cada
 * cliente para no repetir un texto literalmente en la misma cuenta.
 */
final class GuionActividades {

    /** Una entrada del timeline: el tipo y el texto que le corresponde. */
    record Entrada(String tipo, String contenido) {
    }

    /** Orden fijo: la selección debe ser reproducible con la misma semilla. */
    private static final String[] TIPOS = {"NOTA", "LLAMADA", "REUNION", "EMAIL"};

    private static final Map<String, List<String>> REPERTORIO = repertorioFijo();

    private static Map<String, List<String>> repertorioFijo() {
        Map<String, List<String>> mapa = new LinkedHashMap<>();
        mapa.put("NOTA", List.of(
                "Nota interna: priorizar esta cuenta, potencial de proyecto anual.",
                "El contacto cambió de cargo; el nuevo responsable es el jefe de operaciones.",
                "Quien decide es compras, no gerencia: toda propuesta debe pasar por ese filtro.",
                "Presupuestan proyectos nuevos en el primer trimestre; retomar en enero.",
                "Vienen de una mala experiencia con otro proveedor: insistir en el soporte incluido.",
                "Piden facturación electrónica con su prefijo actual; verificar con contabilidad.",
                "Cuenta referida por un cliente actual; mantener el mismo nivel de servicio."));
        mapa.put("LLAMADA", List.of(
                "Llamada de seguimiento: siguen interesados, piden ajustar el alcance de la fase 1.",
                "Contestó el asistente; se dejó razón para retomar la llamada el martes en la mañana.",
                "Llamamos para confirmar el arranque: piden mover el kickoff una semana.",
                "En la llamada aclararon el presupuesto disponible y pidieron una opción más liviana.",
                "Llamada corta: confirman que recibieron la propuesta y la revisan con el socio.",
                "Por teléfono pidieron incluir el módulo de reportes dentro de la cotización.",
                "Llamada de cartera: confirman el pago de la factura para fin de mes."));
        mapa.put("REUNION", List.of(
                "Reunión en sus oficinas: presentamos la propuesta y quedaron de revisarla con gerencia.",
                "Demo remota del prototipo; buena recepción, preguntaron por tiempos de entrega.",
                "Visita técnica para levantar requerimientos; recorrimos el proceso actual con el equipo.",
                "Reunión de cierre: acordamos un cronograma de dos meses y las fechas de pago.",
                "Desayuno de trabajo con el gerente; sondeó la posibilidad de un contrato anual.",
                "Sesión con su contador para entender la numeración de facturas que usan hoy.",
                "Reunión virtual con operaciones para validar el flujo de inventario."));
        mapa.put("EMAIL", List.of(
                "Enviado el brochure de servicios y dos casos de éxito del sector.",
                "Respondieron el correo con observaciones menores al contrato.",
                "Se envió la cotización actualizada con el módulo de reportes incluido.",
                "Correo con el acta de la reunión y los compromisos acordados; sin respuesta aún.",
                "Reenviamos el recordatorio de cartera con la factura adjunta.",
                "Escribieron pidiendo referencias de clientes con un proyecto parecido.",
                "Enviado el enlace del ambiente de pruebas con usuarios para su equipo."));
        return Map.copyOf(mapa);
    }

    /** Repertorio por tipo, para verificación en pruebas. */
    static Map<String, List<String>> repertorio() {
        return REPERTORIO;
    }

    private final Map<Long, Set<String>> escritosPorCliente = new HashMap<>();

    /**
     * Siguiente entrada del timeline de {@code clienteId}: tipo al azar y texto
     * de ese tipo que aún no aparezca en la cuenta.
     */
    Entrada siguiente(Long clienteId, Random rnd) {
        Set<String> escritos = escritosPorCliente.computeIfAbsent(clienteId, k -> new HashSet<>());
        String tipo = TIPOS[rnd.nextInt(TIPOS.length)];
        List<String> libres = libres(tipo, escritos);

        // Repertorio del tipo agotado en esta cuenta: se cede a otro tipo con texto libre.
        for (int i = 0; libres.isEmpty() && i < TIPOS.length; i++) {
            tipo = TIPOS[i];
            libres = libres(tipo, escritos);
        }
        // Timeline más largo que todo el repertorio: se reinicia la memoria del cliente.
        if (libres.isEmpty()) {
            escritos.clear();
            tipo = TIPOS[rnd.nextInt(TIPOS.length)];
            libres = libres(tipo, escritos);
        }

        String contenido = libres.get(rnd.nextInt(libres.size()));
        escritos.add(contenido);
        return new Entrada(tipo, contenido);
    }

    private static List<String> libres(String tipo, Set<String> escritos) {
        List<String> libres = new ArrayList<>(REPERTORIO.get(tipo));
        libres.removeAll(escritos);
        return libres;
    }
}
