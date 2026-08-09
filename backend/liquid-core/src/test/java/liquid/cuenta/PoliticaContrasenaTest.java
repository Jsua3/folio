package liquid.cuenta;

import liquid.web.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.assertj.core.api.Assertions.assertThat;

class PoliticaContrasenaTest {

    @Test
    void una_contrasena_de_ocho_o_mas_es_aceptable() {
        assertThatCode(() -> PoliticaContrasena.exigirAceptable("bastante-larga", "otra"))
                .doesNotThrowAnyException();
    }

    @Test
    void la_contrasena_de_las_semillas_demo_sigue_siendo_valida() {
        // Demo123! son 8 caracteres. Si esta regla la rechazara, las cinco demos
        // quedarian sin poder cambiar su propia contrasena por la que ya usan.
        assertThatCode(() -> PoliticaContrasena.exigirAceptable("Demo123!", "vieja"))
                .doesNotThrowAnyException();
    }

    @Test
    void una_contrasena_corta_es_422_no_400() {
        // 400 es "la peticion esta mal formada"; esto esta bien formado y se
        // entiende perfectamente: se rechaza por politica. Eso es 422.
        assertThatThrownBy(() -> PoliticaContrasena.exigirAceptable("corta12", "vieja"))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(api.code()).isEqualTo("contrasena-debil");
                });
    }

    @Test
    void repetir_la_contrasena_actual_no_es_un_cambio() {
        assertThatThrownBy(() -> PoliticaContrasena.exigirAceptable("Demo123!", "Demo123!"))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY);
                    assertThat(api.code()).isEqualTo("contrasena-repetida");
                });
    }

    @Test
    void una_contrasena_nula_o_en_blanco_se_rechaza_sin_reventar() {
        assertThatThrownBy(() -> PoliticaContrasena.exigirAceptable(null, "vieja"))
                .isInstanceOf(ApiException.class);
        assertThatThrownBy(() -> PoliticaContrasena.exigirAceptable("        ", "vieja"))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void los_espacios_cuentan_como_caracteres_pero_no_los_de_los_bordes() {
        // "  abc  " son 3 caracteres reales: no debe colar como si fueran 7.
        assertThatThrownBy(() -> PoliticaContrasena.exigirAceptable("  abc  ", "vieja"))
                .isInstanceOf(ApiException.class);
        // Pero una frase con espacios interiores es legitima y larga.
        assertThatCode(() -> PoliticaContrasena.exigirAceptable("cafe de salento", "vieja"))
                .doesNotThrowAnyException();
    }
}
