package folio.ia;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import folio.actividades.Actividad;
import folio.actividades.ActividadRepository;
import folio.clientes.Cliente;
import folio.clientes.ClienteRepository;
import folio.comunes.FormatoCop;
import folio.facturas.Factura;
import folio.facturas.FacturaRepository;
import folio.pipeline.Oportunidad;
import folio.pipeline.OportunidadRepository;
import liquid.ai.AiGateway;
import liquid.ai.AiMessage;
import liquid.ai.AiRequest;
import liquid.ai.AiResponse;
import liquid.ai.PromptGuard;
import liquid.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Patrón IA de Folio (§9.2.6): generación asistida con CONTEXTO ESTRUCTURADO.
 * El modelo nunca toca la base de datos: cada operación arma un JSON compacto con
 * los hechos, lo encierra en la cerca anti-inyección de PromptGuard y pide una
 * salida acotada (resumen de 5 líneas, borrador de email, score JSON).
 */
@Service
public class FolioAiService {

    private final AiGateway ai;
    private final PromptGuard prompts;
    private final ObjectMapper mapper;
    private final ClienteRepository clientes;
    private final ActividadRepository actividades;
    private final OportunidadRepository oportunidades;
    private final FacturaRepository facturas;

    public FolioAiService(AiGateway ai, PromptGuard prompts, ObjectMapper mapper,
                          ClienteRepository clientes, ActividadRepository actividades,
                          OportunidadRepository oportunidades, FacturaRepository facturas) {
        this.ai = ai;
        this.prompts = prompts;
        this.mapper = mapper;
        this.clientes = clientes;
        this.actividades = actividades;
        this.oportunidades = oportunidades;
        this.facturas = facturas;
    }

    public record Resumen(String texto) {
    }

    public record BorradorEmail(String borrador, String tono) {
    }

    public record Score(String score, List<String> razones) {
    }

    // ---------- resumen de cliente ----------

    @Transactional(readOnly = true)
    public Resumen resumenCliente(long clienteId, Long usuarioId) {
        Cliente cliente = clientes.findById(clienteId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "cliente-inexistente",
                        "El cliente no existe"));

        LocalDate hoy = FormatoCop.hoy();
        List<Factura> delCliente = facturas.findByClienteIdOrderByEmitidaEnDesc(clienteId);
        long facturado = delCliente.stream()
                .filter(f -> !Factura.ANULADA.equals(f.getEstado()))
                .mapToLong(Factura::getTotalCop).sum();
        long pendiente = delCliente.stream()
                .filter(f -> Factura.EMITIDA.equals(f.getEstado()))
                .mapToLong(Factura::getTotalCop).sum();
        long vencidas = delCliente.stream()
                .filter(f -> Factura.VENCIDA.equals(f.estadoEfectivo(hoy)))
                .count();

        Map<String, Object> contexto = new LinkedHashMap<>();
        contexto.put("nombre", cliente.getNombre());
        contexto.put("ciudad", cliente.getCiudad());
        contexto.put("facturadoTotalCop", facturado);
        contexto.put("pendienteCobroCop", pendiente);
        contexto.put("facturasVencidas", vencidas);
        contexto.put("oportunidades", oportunidades.findByClienteIdOrderByActualizadoEnDesc(clienteId)
                .stream().map(o -> Map.of(
                        "titulo", o.getTitulo(),
                        "etapa", o.getEtapa(),
                        "valorCop", o.getValorEstimadoCop()))
                .toList());
        contexto.put("actividadesRecientes", actividades.findTop15ByClienteIdOrderByFechaDesc(clienteId)
                .stream().map(a -> Map.of(
                        "tipo", a.getTipo(),
                        "hace_dias", dias(a.getFecha()),
                        "contenido", recortar(a.getContenido())))
                .toList());

        AiResponse respuesta = ai.chat(new AiRequest(
                List.of(AiMessage.system(prompts.systemPrompt("folio-resumen-cliente")),
                        AiMessage.user(prompts.fenceData("crm-cliente-" + clienteId, json(contexto)))),
                List.of(), 0.4, 500, "folio.resumen-cliente", usuarioId));
        return new Resumen(respuesta.text().strip());
    }

    // ---------- email de seguimiento ----------

    @Transactional(readOnly = true)
    public BorradorEmail emailSeguimiento(long oportunidadId, String tono, Long usuarioId) {
        String tonoValido = "cercano".equalsIgnoreCase(tono) ? "cercano" : "formal";
        Oportunidad oportunidad = obtenerOportunidad(oportunidadId);
        Cliente cliente = clientes.findById(oportunidad.getClienteId()).orElse(null);
        Actividad ultima = actividades
                .findByOportunidadIdOrderByFechaDesc(oportunidadId).stream().findFirst().orElse(null);

        Map<String, Object> contexto = new LinkedHashMap<>();
        contexto.put("cliente", cliente != null ? cliente.getNombre() : "el cliente");
        contexto.put("oportunidad", oportunidad.getTitulo());
        contexto.put("etapa", oportunidad.getEtapa());
        contexto.put("valorCop", oportunidad.getValorEstimadoCop());
        contexto.put("ultimaActividad", ultima == null ? null : Map.of(
                "tipo", ultima.getTipo(),
                "hace_dias", dias(ultima.getFecha()),
                "contenido", recortar(ultima.getContenido())));
        contexto.put("tono", tonoValido);

        AiResponse respuesta = ai.chat(new AiRequest(
                List.of(AiMessage.system(prompts.systemPrompt("folio-email-seguimiento")),
                        AiMessage.user("Tono solicitado: " + tonoValido + "\n"
                                + prompts.fenceData("crm-oportunidad-" + oportunidadId, json(contexto)))),
                List.of(), 0.6, 700, "folio.email-seguimiento", usuarioId));
        return new BorradorEmail(respuesta.text().strip(), tonoValido);
    }

    // ---------- score FRÍO/TIBIO/CALIENTE ----------

    @Transactional(readOnly = true)
    public Score score(long oportunidadId, Long usuarioId) {
        Oportunidad oportunidad = obtenerOportunidad(oportunidadId);
        List<Actividad> historial = actividades.findByOportunidadIdOrderByFechaDesc(oportunidadId);
        long diasSinActividad = historial.isEmpty() ? -1 : dias(historial.get(0).getFecha());
        long actividades30d = actividades.countByOportunidadIdAndFechaAfter(
                oportunidadId, Instant.now().minus(Duration.ofDays(30)));
        long diasEnEtapa = dias(oportunidad.getActualizadoEn());

        Map<String, Object> contexto = new LinkedHashMap<>();
        contexto.put("etapa", oportunidad.getEtapa());
        contexto.put("valorCop", oportunidad.getValorEstimadoCop());
        contexto.put("diasDesdeUltimaActividad", diasSinActividad);
        contexto.put("actividades30d", actividades30d);
        contexto.put("diasEnEtapaActual", diasEnEtapa);

        AiResponse respuesta = ai.chat(new AiRequest(
                List.of(AiMessage.system(prompts.systemPrompt("folio-score")),
                        AiMessage.user(prompts.fenceData("crm-oportunidad-" + oportunidadId, json(contexto)))),
                List.of(), 0.2, 300, "folio.score", usuarioId));

        Score parseado = parsearScore(respuesta.text());
        if (parseado != null) return parseado;
        // El modelo no devolvió JSON válido: heurística sobre los mismos datos, nunca 500.
        return heuristica(oportunidad.getEtapa(), diasSinActividad, actividades30d, diasEnEtapa);
    }

    private Score parsearScore(String texto) {
        int inicio = texto.indexOf('{');
        int fin = texto.lastIndexOf('}');
        if (inicio < 0 || fin <= inicio) return null;
        try {
            JsonNode nodo = mapper.readTree(texto.substring(inicio, fin + 1));
            String score = nodo.path("score").asText("");
            if (!List.of("FRIO", "TIBIO", "CALIENTE").contains(score)) return null;
            List<String> razones = new ArrayList<>();
            nodo.path("razones").forEach(r -> razones.add(r.asText()));
            if (razones.isEmpty()) return null;
            return new Score(score, razones.stream().limit(3).toList());
        } catch (Exception e) {
            return null;
        }
    }

    private Score heuristica(String etapa, long diasSinActividad, long actividades30d, long diasEnEtapa) {
        boolean etapaAvanzada = "PROPUESTA".equals(etapa) || "NEGOCIACION".equals(etapa);
        String score;
        if (etapaAvanzada && diasSinActividad >= 0 && diasSinActividad <= 7) score = "CALIENTE";
        else if (diasSinActividad >= 0 && diasSinActividad <= 21 && actividades30d >= 1) score = "TIBIO";
        else score = "FRIO";
        return new Score(score, List.of(
                "Etapa actual: " + etapa + " (" + diasEnEtapa + " días en ella)",
                diasSinActividad < 0 ? "Sin actividades registradas"
                        : "Última actividad hace " + diasSinActividad + " días",
                actividades30d + " actividades en los últimos 30 días"));
    }

    private Oportunidad obtenerOportunidad(long id) {
        return oportunidades.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "oportunidad-inexistente",
                        "La oportunidad no existe"));
    }

    private long dias(Instant desde) {
        return Duration.between(desde, Instant.now()).toDays();
    }

    private String recortar(String texto) {
        return texto.length() > 160 ? texto.substring(0, 160) + "…" : texto;
    }

    private String json(Map<String, Object> contexto) {
        try {
            return mapper.writeValueAsString(contexto);
        } catch (Exception e) {
            throw new IllegalStateException("No se pudo serializar el contexto IA", e);
        }
    }
}
