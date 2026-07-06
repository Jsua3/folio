package liquid.ai.rag;

import java.util.ArrayList;
import java.util.List;

/**
 * Chunking del RagService (§4): fragmentos de ~900 caracteres con solape de 180,
 * respetando límites de párrafo cuando es posible.
 */
public final class TextChunker {

    public static final int DEFAULT_CHUNK_SIZE = 900;
    public static final int DEFAULT_OVERLAP = 180;

    public record Chunk(String content, int ordinal) {
    }

    private TextChunker() {
    }

    public static List<Chunk> chunk(String text) {
        return chunk(text, DEFAULT_CHUNK_SIZE, DEFAULT_OVERLAP);
    }

    public static List<Chunk> chunk(String text, int chunkSize, int overlap) {
        if (overlap >= chunkSize) {
            throw new IllegalArgumentException("El solape debe ser menor que el tamaño de fragmento");
        }
        List<Chunk> chunks = new ArrayList<>();
        if (text == null || text.isBlank()) return chunks;

        String[] paragraphs = text.strip().split("\\n\\s*\\n+");
        StringBuilder current = new StringBuilder();

        for (String paragraph : paragraphs) {
            String p = paragraph.strip();
            if (p.isEmpty()) continue;

            if (current.length() + p.length() + 2 <= chunkSize) {
                if (!current.isEmpty()) current.append("\n\n");
                current.append(p);
                continue;
            }
            if (!current.isEmpty()) {
                emit(chunks, current.toString());
                current = new StringBuilder(tail(current.toString(), overlap));
                if (!current.isEmpty()) current.append("\n\n");
            }
            // Párrafo que no cabe: partirlo en trozos de chunkSize con solape, cortando en espacios.
            if (p.length() > chunkSize) {
                int start = 0;
                while (start < p.length()) {
                    int end = Math.min(start + chunkSize - current.length(), p.length());
                    if (end < p.length()) {
                        int lastSpace = p.lastIndexOf(' ', end);
                        if (lastSpace > start + (chunkSize / 2)) end = lastSpace;
                    }
                    current.append(p, start, end);
                    emit(chunks, current.toString());
                    current = new StringBuilder(tail(current.toString(), overlap));
                    start = end;
                    while (start < p.length() && p.charAt(start) == ' ') start++;
                }
                current.setLength(0);
            } else {
                current.append(p);
            }
        }
        if (!current.toString().isBlank()) emit(chunks, current.toString());
        return chunks;
    }

    private static void emit(List<Chunk> chunks, String content) {
        chunks.add(new Chunk(content.strip(), chunks.size()));
    }

    private static String tail(String content, int overlap) {
        if (content.length() <= overlap) return content;
        String tail = content.substring(content.length() - overlap);
        int firstSpace = tail.indexOf(' ');
        return firstSpace > 0 ? tail.substring(firstSpace + 1) : tail;
    }
}
