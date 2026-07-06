package liquid.ai.rag;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class TextChunkerTest {

    @Test
    void textoCortoProduceUnSoloFragmento() {
        List<TextChunker.Chunk> chunks = TextChunker.chunk("Un párrafo corto sobre café.");
        assertThat(chunks).hasSize(1);
        assertThat(chunks.get(0).ordinal()).isZero();
    }

    @Test
    void parrafosPequenosSeAgrupanSinPartirse() {
        String text = "Primer párrafo del manual.\n\nSegundo párrafo del manual.\n\nTercer párrafo.";
        List<TextChunker.Chunk> chunks = TextChunker.chunk(text, 900, 180);
        assertThat(chunks).hasSize(1);
        assertThat(chunks.get(0).content()).contains("Primer párrafo").contains("Tercer párrafo");
    }

    @Test
    void losFragmentosRespetanElTamanoMaximoYLlevanOrdenConsecutivo() {
        String parrafo = "La tostión del café requiere control preciso de temperatura y tiempo. ";
        String text = (parrafo.repeat(8) + "\n\n").repeat(12); // ~6.800 caracteres
        List<TextChunker.Chunk> chunks = TextChunker.chunk(text, 900, 180);

        assertThat(chunks).hasSizeGreaterThan(5);
        for (int i = 0; i < chunks.size(); i++) {
            assertThat(chunks.get(i).content().length())
                    .as("fragmento %d dentro del límite", i)
                    .isLessThanOrEqualTo(900);
            assertThat(chunks.get(i).ordinal()).isEqualTo(i);
        }
    }

    @Test
    void unParrafoGiganteSePArteConSolape() {
        String gigante = "palabra ".repeat(400).strip(); // ~3.200 caracteres sin saltos
        List<TextChunker.Chunk> chunks = TextChunker.chunk(gigante, 900, 180);

        assertThat(chunks).hasSizeGreaterThan(2);
        // el solape hace que el inicio de cada fragmento repita el final del anterior
        for (int i = 1; i < chunks.size(); i++) {
            String overlap = chunks.get(i).content().substring(0, 40);
            assertThat(chunks.get(i - 1).content()).contains(overlap.strip());
        }
    }

    @Test
    void entradasVaciasYParametrosInvalidosSeManejan() {
        assertThat(TextChunker.chunk(null)).isEmpty();
        assertThat(TextChunker.chunk("   \n\n  ")).isEmpty();
        assertThatThrownBy(() -> TextChunker.chunk("texto", 100, 100))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
