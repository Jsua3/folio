package folio.empresa;

import liquid.web.ApiException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

@Service
public class EmpresaService {

    private final EmpresaRepository empresas;

    public EmpresaService(EmpresaRepository empresas) {
        this.empresas = empresas;
    }

    public Empresa actual() {
        return empresas.findFirstByOrderByIdAsc()
                .orElseThrow(() -> new ApiException(HttpStatus.CONFLICT, "empresa-sin-configurar",
                        "Configura primero los datos de la empresa emisora"));
    }
}
