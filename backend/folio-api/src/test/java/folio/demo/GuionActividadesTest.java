package folio.demo;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Random;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * §1.1 del documento rector: cero lorem ipsum y semillas verosímiles.
 * El timeline del cliente es la evidencia visual del CRM: el texto debe
 * corresponder al tipo de actividad y no repetirse dentro de un mismo cliente.
 */
class GuionActividadesTest {

    @Test
    @DisplayName("cada tipo de actividad tiene su propio repertorio, sin textos compartidos")
    void repertorioPorTipo() {
        var repertorio = GuionActividades.repertorio();
        assertThat(repertorio.keySet())
                .containsExactlyInAnyOrder("NOTA", "LLAMADA", "REUNION", "EMAIL");

        List<String> todos = new ArrayList<>();
        repertorio.forEach((tipo, textos) -> {
            assertThat(textos).as("textos de %s", tipo).hasSizeGreaterThanOrEqualTo(6);
            todos.addAll(textos);
        });
        assertThat(todos).doesNotHaveDuplicates();
    }

    @Test
    @DisplayName("el contenido siempre pertenece al repertorio de su tipo")
    void contenidoCoherenteConElTipo() {
        var guion = new GuionActividades();
        Random rnd = new Random(7L);
        for (int i = 0; i < 300; i++) {
            var entrada = guion.siguiente((long) (i % 24), rnd);
            assertThat(GuionActividades.repertorio().get(entrada.tipo()))
                    .as("contenido de tipo %s", entrada.tipo())
                    .contains(entrada.contenido());
        }
    }

    @Test
    @DisplayName("el timeline de un cliente no repite textos literalmente")
    void sinRepeticionesPorCliente() {
        var guion = new GuionActividades();
        Random rnd = new Random(11L);
        Set<String> vistos = new HashSet<>();
        for (int i = 0; i < 24; i++) {
            var entrada = guion.siguiente(42L, rnd);
            assertThat(vistos.add(entrada.contenido()))
                    .as("texto repetido en el cliente 42: %s", entrada.contenido())
                    .isTrue();
        }
    }

    @Test
    @DisplayName("clientes distintos llevan historiales independientes")
    void historialPorCliente() {
        var guion = new GuionActividades();
        var primera = guion.siguiente(1L, new Random(3L));
        var otra = guion.siguiente(2L, new Random(3L));
        assertThat(otra).isEqualTo(primera);
    }

    @Test
    @DisplayName("con la misma semilla la demo cuenta siempre la misma historia")
    void generacionDeterminista() {
        assertThat(secuencia()).isEqualTo(secuencia());
    }

    private List<GuionActividades.Entrada> secuencia() {
        var guion = new GuionActividades();
        Random rnd = new Random(20260706L);
        List<GuionActividades.Entrada> salida = new ArrayList<>();
        for (int i = 0; i < 60; i++) {
            salida.add(guion.siguiente((long) (i % 18), rnd));
        }
        return salida;
    }
}
