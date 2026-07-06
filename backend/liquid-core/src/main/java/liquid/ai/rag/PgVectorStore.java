package liquid.ai.rag;

import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

/**
 * Implementación de referencia sobre pgvector con similitud coseno.
 * La tabla es configurable; el DDL vive en las migraciones Flyway de cada proyecto, p. ej.:
 *
 * CREATE TABLE fragmento_vec (
 *   id        text PRIMARY KEY,
 *   scope     text NOT NULL,
 *   source_id text NOT NULL,
 *   contenido text NOT NULL,
 *   pagina    int,
 *   orden     int NOT NULL,
 *   embedding vector(N) NOT NULL
 * );
 * CREATE INDEX ON fragmento_vec USING hnsw (embedding vector_cosine_ops);
 */
public class PgVectorStore implements VectorStore {

    private final JdbcTemplate jdbc;
    private final String table;

    public PgVectorStore(JdbcTemplate jdbc, String table) {
        if (!table.matches("[a-z_][a-z0-9_]*")) {
            throw new IllegalArgumentException("Nombre de tabla inválido: " + table);
        }
        this.jdbc = jdbc;
        this.table = table;
    }

    @Override
    public void upsert(List<VectorRecord> records) {
        String sql = """
                INSERT INTO %s (id, scope, source_id, contenido, pagina, orden, embedding)
                VALUES (?, ?, ?, ?, ?, ?, ?::vector)
                ON CONFLICT (id) DO UPDATE SET
                  contenido = EXCLUDED.contenido,
                  pagina = EXCLUDED.pagina,
                  orden = EXCLUDED.orden,
                  embedding = EXCLUDED.embedding
                """.formatted(table);
        for (VectorRecord r : records) {
            jdbc.update(sql, r.id(), r.scope(), r.sourceId(), r.content(), r.page(), r.ordinal(),
                    toVectorLiteral(r.vector()));
        }
    }

    @Override
    public List<ScoredFragment> search(float[] query, String scope, int topK, double minScore) {
        String sql = """
                SELECT id, source_id, contenido, pagina, orden,
                       1 - (embedding <=> ?::vector) AS score
                FROM %s
                WHERE scope = ?
                ORDER BY embedding <=> ?::vector
                LIMIT ?
                """.formatted(table);
        String literal = toVectorLiteral(query);
        return jdbc.query(sql, (rs, i) -> new ScoredFragment(
                        rs.getString("id"),
                        rs.getString("source_id"),
                        rs.getString("contenido"),
                        rs.getObject("pagina") == null ? null : rs.getInt("pagina"),
                        rs.getInt("orden"),
                        rs.getDouble("score")),
                literal, scope, literal, topK)
                .stream()
                .filter(f -> f.score() >= minScore)
                .toList();
    }

    @Override
    public void deleteByScope(String scope) {
        jdbc.update("DELETE FROM " + table + " WHERE scope = ?", scope);
    }

    static String toVectorLiteral(float[] vector) {
        StringBuilder sb = new StringBuilder("[");
        for (int i = 0; i < vector.length; i++) {
            if (i > 0) sb.append(',');
            sb.append(vector[i]);
        }
        return sb.append(']').toString();
    }
}
