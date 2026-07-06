package liquid.ai;

import liquid.audit.AuditService;
import org.springframework.beans.factory.ObjectProvider;

import java.util.List;

/**
 * Decorador que registra cada llamada IA en auditoría (§4): usuario, propósito,
 * tokens aproximados y duración. Si no hay AuditService (tests sin BD), no interfiere.
 */
public class AuditingAiGateway implements AiGateway {

    private final AiGateway delegate;
    private final ObjectProvider<AuditService> audit;

    public AuditingAiGateway(AiGateway delegate, ObjectProvider<AuditService> audit) {
        this.delegate = delegate;
        this.audit = audit;
    }

    @Override
    public AiResponse chat(AiRequest request) {
        long start = System.currentTimeMillis();
        AiResponse response = delegate.chat(request);
        record(request, response, System.currentTimeMillis() - start);
        return response;
    }

    @Override
    public void chatStream(AiRequest request, AiStreamHandler handler) {
        long start = System.currentTimeMillis();
        delegate.chatStream(request, new AiStreamHandler() {
            @Override
            public void onToken(String token) {
                handler.onToken(token);
            }

            @Override
            public void onComplete(AiResponse full) {
                record(request, full, System.currentTimeMillis() - start);
                handler.onComplete(full);
            }

            @Override
            public void onError(Throwable error) {
                handler.onError(error);
            }
        });
    }

    @Override
    public List<float[]> embed(List<String> texts) {
        return delegate.embed(texts);
    }

    @Override
    public String providerName() {
        return delegate.providerName();
    }

    private void record(AiRequest request, AiResponse response, long durationMs) {
        AuditService service = audit.getIfAvailable();
        if (service != null) {
            service.recordAiCall(request.userId(), request.purpose(), providerName(),
                    response.model(), response.inputTokens(), response.outputTokens(), durationMs);
        }
    }
}
