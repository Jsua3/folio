package folio.ia;

import liquid.ai.AiRequest;
import liquid.ai.AiResponse;
import liquid.ai.mock.MockPlaybook;
import org.springframework.stereotype.Component;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Respuestas plausibles del MockAiProvider para el dominio de Folio (§4):
 * sin API key, los tres endpoints IA responden útil leyendo los datos del
 * contexto estructurado que la app misma puso en el prompt.
 */
@Component
public class FolioMockPlaybook implements MockPlaybook {

    private static final Pattern NOMBRE = Pattern.compile("\"nombre\"\\s*:\\s*\"([^\"]+)\"");
    private static final Pattern CLIENTE = Pattern.compile("\"cliente\"\\s*:\\s*\"([^\"]+)\"");
    private static final Pattern OPORTUNIDAD = Pattern.compile("\"oportunidad\"\\s*:\\s*\"([^\"]+)\"");
    private static final Pattern ETAPA = Pattern.compile("\"etapa\"\\s*:\\s*\"([A-Z]+)\"");
    private static final Pattern PENDIENTE = Pattern.compile("\"pendienteCobroCop\"\\s*:\\s*(\\d+)");
    private static final Pattern FACTURADO = Pattern.compile("\"facturadoTotalCop\"\\s*:\\s*(\\d+)");
    private static final Pattern VENCIDAS = Pattern.compile("\"facturasVencidas\"\\s*:\\s*(\\d+)");
    private static final Pattern DIAS_SIN = Pattern.compile("\"diasDesdeUltimaActividad\"\\s*:\\s*(-?\\d+)");
    private static final Pattern ACT_30D = Pattern.compile("\"actividades30d\"\\s*:\\s*(\\d+)");
    private static final Pattern DIAS_ETAPA = Pattern.compile("\"diasEnEtapaActual\"\\s*:\\s*(\\d+)");
    private static final Pattern VALOR = Pattern.compile("\"valorCop\"\\s*:\\s*(\\d+)");

    @Override
    public Optional<AiResponse> respond(AiRequest request) {
        return switch (request.purpose()) {
            case "folio.resumen-cliente" -> Optional.of(texto(resumen(userText(request)), request));
            case "folio.email-seguimiento" -> Optional.of(texto(email(userText(request)), request));
            case "folio.score" -> Optional.of(texto(score(userText(request)), request));
            default -> Optional.empty();
        };
    }

    private String resumen(String datos) {
        String nombre = grupo(NOMBRE, datos, "El cliente");
        long facturado = numero(FACTURADO, datos);
        long pendiente = numero(PENDIENTE, datos);
        long vencidas = numero(VENCIDAS, datos);
        String etapa = grupo(ETAPA, datos, null);
        return """
                1. %s acumula %s facturados con la empresa; hoy tiene %s pendientes de cobro.
                2. %s
                3. El timeline reciente muestra interacción activa: conviene mantener el ritmo de contacto quincenal.
                4. %s
                5. Siguiente acción: agenda una llamada esta semana para avanzar la oportunidad más caliente y confirma el pago pendiente.
                """.formatted(
                nombre, cop(facturado), cop(pendiente),
                etapa != null
                        ? "Tiene oportunidades en el embudo (etapa más visible: " + etapa + "); prioriza la de mayor valor."
                        : "No hay oportunidades abiertas: es momento de proponer un nuevo proyecto.",
                vencidas > 0
                        ? "Atención: " + vencidas + " factura(s) vencida(s) — gestionar cobro antes de vender más."
                        : "Sin facturas vencidas: la relación de cartera está sana.").strip();
    }

    private String email(String datos) {
        boolean cercano = datos.contains("\"tono\":\"cercano\"") || datos.contains("Tono solicitado: cercano");
        String cliente = grupo(CLIENTE, datos, "equipo");
        String oportunidad = grupo(OPORTUNIDAD, datos, "nuestra propuesta");
        long valor = numero(VALOR, datos);
        if (cercano) {
            return """
                    Asunto: Retomemos %s

                    Hola %s,

                    Quería retomar la conversación sobre %s. Desde nuestro último contacto hemos afinado detalles que creo que te van a gustar, y el alcance sigue alineado con lo que hablamos%s.

                    ¿Te parece si lo revisamos en una llamada corta esta semana? Te propongo el jueves a las 10:00 a. m., pero me ajusto a tu agenda.

                    Un abrazo,
                    {firma}
                    """.formatted(oportunidad, cliente, oportunidad,
                    valor > 0 ? " (inversión estimada: " + cop(valor) + ")" : "").strip();
        }
        return """
                Asunto: Seguimiento a %s

                Estimado equipo de %s:

                Reciban un cordial saludo. Les escribo para dar seguimiento a %s, conforme a nuestra última conversación. Hemos preparado la información necesaria para avanzar a la siguiente etapa%s.

                Quedamos atentos a su disponibilidad para una reunión esta semana; proponemos el jueves a las 10:00 a. m., sujeta a su agenda.

                Cordialmente,
                {firma}
                """.formatted(oportunidad, cliente, oportunidad,
                valor > 0 ? " (inversión estimada: " + cop(valor) + ")" : "").strip();
    }

    private String score(String datos) {
        String etapa = grupo(ETAPA, datos, "NUEVO");
        long diasSin = numero(DIAS_SIN, datos);
        long act30 = numero(ACT_30D, datos);
        long diasEtapa = numero(DIAS_ETAPA, datos);
        boolean avanzada = "PROPUESTA".equals(etapa) || "NEGOCIACION".equals(etapa);
        String score;
        if (avanzada && diasSin >= 0 && diasSin <= 7) score = "CALIENTE";
        else if (diasSin >= 0 && diasSin <= 21 && act30 >= 1) score = "TIBIO";
        else score = "FRIO";
        return """
                {"score": "%s", "razones": ["La oportunidad está en etapa %s desde hace %d días", \
                "%s", "Registra %d actividades en los últimos 30 días"]}"""
                .formatted(score, etapa, diasEtapa,
                        diasSin < 0 ? "No tiene actividades registradas"
                                : "La última actividad fue hace " + diasSin + " días",
                        act30);
    }

    private AiResponse texto(String contenido, AiRequest request) {
        int input = request.messages().stream().mapToInt(m -> m.content().length() / 4).sum();
        return new AiResponse(contenido, java.util.List.of(), input, contenido.length() / 4,
                "mock", "mock-folio");
    }

    private String userText(AiRequest request) {
        StringBuilder sb = new StringBuilder();
        request.messages().forEach(m -> sb.append(m.content()).append('\n'));
        return sb.toString();
    }

    private String grupo(Pattern pattern, String texto, String porDefecto) {
        Matcher m = pattern.matcher(texto);
        return m.find() ? m.group(1) : porDefecto;
    }

    private long numero(Pattern pattern, String texto) {
        Matcher m = pattern.matcher(texto);
        return m.find() ? Long.parseLong(m.group(1)) : 0;
    }

    private String cop(long valor) {
        return folio.comunes.FormatoCop.moneda(valor);
    }
}
