package liquid.ai.rag;

import java.util.List;

/**
 * Puerto de almacenamiento vectorial. liquid-core trae PgVectorStore (pgvector, coseno);
 * cada proyecto lo instancia apuntando a SU tabla de fragmentos.
 */
public interface VectorStore {

    void upsert(List<VectorRecord> records);

    /** Búsqueda top-k por similitud coseno con umbral mínimo, acotada a un scope. */
    List<ScoredFragment> search(float[] query, String scope, int topK, double minScore);

    void deleteByScope(String scope);

    record VectorRecord(String id, String scope, String sourceId, String content,
                        Integer page, int ordinal, float[] vector) {
    }

    record ScoredFragment(String id, String sourceId, String content, Integer page,
                          int ordinal, double score) {
    }
}
