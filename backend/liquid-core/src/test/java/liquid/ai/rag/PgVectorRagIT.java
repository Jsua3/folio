package liquid.ai.rag;

import liquid.ai.LiquidAiProperties;
import liquid.ai.PromptGuard;
import liquid.ai.mock.MockAiProvider;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

/**
 * Ciclo RAG completo contra pgvector real (§4): chunking → embeddings (mock determinista)
 * → indexado → búsqueda coseno top-k con umbral → contexto con citas y cerca anti-inyección.
 */
@Testcontainers
class PgVectorRagIT {

    private static final int DIM = 64;

    @Container
    static PostgreSQLContainer<?> pg = new PostgreSQLContainer<>(
            DockerImageName.parse("pgvector/pgvector:pg16").asCompatibleSubstituteFor("postgres"));

    static RagService rag;
    static VectorStore store;

    @BeforeAll
    static void setUp() {
        var ds = new DriverManagerDataSource(pg.getJdbcUrl(), pg.getUsername(), pg.getPassword());
        JdbcTemplate jdbc = new JdbcTemplate(ds);
        jdbc.execute("CREATE EXTENSION IF NOT EXISTS vector");
        jdbc.execute("""
                CREATE TABLE fragmento_vec (
                  id        text PRIMARY KEY,
                  scope     text NOT NULL,
                  source_id text NOT NULL,
                  contenido text NOT NULL,
                  pagina    int,
                  orden     int NOT NULL,
                  embedding vector(%d) NOT NULL
                )
                """.formatted(DIM));
        jdbc.execute("CREATE INDEX ON fragmento_vec USING hnsw (embedding vector_cosine_ops)");

        LiquidAiProperties props = new LiquidAiProperties("mock", null, null, null, null, DIM, null);
        MockAiProvider ai = new MockAiProvider(props, List.of());
        store = new PgVectorStore(jdbc, "fragmento_vec");
        rag = new RagService(ai, store, new PromptGuard(props));
    }

    @Test
    void indexarBuscarYEnsamblarContextoConCitas() {
        String politicaVacaciones = "Los colaboradores de Andina Café tienen derecho a 15 días hábiles "
                + "de vacaciones remuneradas por cada año de servicio.";
        String guiaTostion = "La curva de tostión media requiere 11 minutos y desarrollo del 18 por ciento "
                + "para los cafés del Quindío.";

        int indexados = rag.indexText("coleccion-1", "politica-vacaciones.pdf", 3, politicaVacaciones);
        rag.indexText("coleccion-1", "guia-tostion.pdf", 7, guiaTostion);
        rag.indexText("coleccion-ajena", "otro.pdf", 1, "Documento de otra colección que no debe aparecer.");
        assertThat(indexados).isEqualTo(1);

        // El embedding mock es determinista: el mismo texto recupera su propio fragmento con score ~1.
        List<VectorStore.ScoredFragment> hits = rag.search("coleccion-1", politicaVacaciones, 6, 0.8);

        assertThat(hits).hasSize(1);
        assertThat(hits.get(0).sourceId()).isEqualTo("politica-vacaciones.pdf");
        assertThat(hits.get(0).page()).isEqualTo(3);
        assertThat(hits.get(0).score()).isGreaterThan(0.99);

        String contexto = rag.assembleContext(hits);
        assertThat(contexto)
                .contains("[1] fuente=politica-vacaciones.pdf")
                .contains("15 días hábiles")
                .contains(PromptGuard.FENCE_CLOSE);
    }

    @Test
    void elScopeAislaColecciones() {
        List<VectorStore.ScoredFragment> hits = rag.search(
                "coleccion-1", "Documento de otra colección que no debe aparecer.", 6, 0.8);
        assertThat(hits).isEmpty();
    }

    @Test
    void reindexarElMismoFragmentoNoDuplica() {
        String texto = "El buffer entre citas de la barbería es de diez minutos exactos.";
        rag.indexText("coleccion-2", "manual.md", null, texto);
        rag.indexText("coleccion-2", "manual.md", null, texto);

        List<VectorStore.ScoredFragment> hits = rag.search("coleccion-2", texto, 10, 0.5);
        assertThat(hits).hasSize(1);
    }
}
