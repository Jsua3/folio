package folio.demo;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/** Info pública del modo demo: credenciales visibles en el login (§1.7). */
@RestController
@RequestMapping("/api/public")
public class PublicInfoController {

    private final boolean demoMode;

    public PublicInfoController(@Value("${app.demo-mode}") boolean demoMode) {
        this.demoMode = demoMode;
    }

    public record Credencial(String rol, String email, String password) {
    }

    public record DemoInfo(boolean demoMode, List<Credencial> credenciales) {
    }

    @GetMapping("/demo-info")
    public DemoInfo demoInfo() {
        if (!demoMode) {
            return new DemoInfo(false, List.of());
        }
        return new DemoInfo(true, List.of(
                new Credencial("ADMIN", "admin@cumbre.demo", "Demo123!"),
                new Credencial("VENDEDOR", "ventas@cumbre.demo", "Demo123!"),
                new Credencial("CONTADOR", "conta@cumbre.demo", "Demo123!")));
    }
}
