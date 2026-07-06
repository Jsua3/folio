package folio;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

/** Folio — API. El paquete "liquid" activa toda la fundación compartida. */
@SpringBootApplication(scanBasePackages = {"liquid", "folio"})
public class Application {

    public static void main(String[] args) {
        SpringApplication.run(Application.class, args);
    }
}
