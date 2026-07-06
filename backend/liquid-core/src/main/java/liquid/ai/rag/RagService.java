package liquid.ai.rag;

import liquid.ai.AiGateway;
import liquid.ai.PromptGuard;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

/**
 * Orquestación RAG (§4): chunking → embeddings → indexado en pgvector →
 * búsqueda top-k coseno con umbral → ensamblado de contexto con metadatos de fuente.
 * El contenido recuperado se entrega SIEMPRE cercado por PromptGuard: es dato, no instrucción.
 */
public class RagService {

    public static final int DEFAULT_TOP_K = 6;
    public static final double DEFAULT_MIN_SCORE = 0.25;

    private final AiGateway ai;
    private final VectorStore store;
    private final PromptGuard guard;

    public RagService(AiGateway ai, VectorStore store, PromptGuard guard) {
        this.ai = ai;
        this.store = store;
        this.guard = guard;
    }

    /** Trocea, vectoriza e indexa un texto bajo un scope (p. ej. la colección). Devuelve nº de fragmentos. */
    public int indexText(String scope, String sourceId, Integer page, String text) {
        List<TextChunker.Chunk> chunks = TextChunker.chunk(text);
        if (chunks.isEmpty()) return 0;
        List<float[]> vectors = ai.embed(chunks.stream().map(TextChunker.Chunk::content).toList());
        List<VectorStore.VectorRecord> records = new ArrayList<>(chunks.size());
        for (int i = 0; i < chunks.size(); i++) {
            records.add(new VectorStore.VectorRecord(
                    UUID.nameUUIDFromBytes((sourceId + "#" + page + "#" + chunks.get(i).ordinal()).getBytes()).toString(),
                    scope, sourceId, chunks.get(i).content(), page, chunks.get(i).ordinal(), vectors.get(i)));
        }
        store.upsert(records);
        return records.size();
    }

    public List<VectorStore.ScoredFragment> search(String scope, String query, int topK, double minScore) {
        float[] queryVector = ai.embed(List.of(query)).get(0);
        return store.search(queryVector, scope, topK, minScore);
    }

    public List<VectorStore.ScoredFragment> search(String scope, String query) {
        return search(scope, query, DEFAULT_TOP_K, DEFAULT_MIN_SCORE);
    }

    /**
     * Contexto numerado para el prompt: cada fragmento sale como [n] con su fuente y página,
     * con el contenido cercado (anti-inyección). Los índices [n] son los que el modelo debe citar.
     */
    public String assembleContext(List<VectorStore.ScoredFragment> fragments) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < fragments.size(); i++) {
            VectorStore.ScoredFragment f = fragments.get(i);
            String origen = "[" + (i + 1) + "] fuente=" + f.sourceId()
                    + (f.page() != null ? " página=" + f.page() : "");
            sb.append(origen).append('\n')
                    .append(guard.fenceData(origen, f.content()))
                    .append("\n\n");
        }
        return sb.toString().strip();
    }
}
