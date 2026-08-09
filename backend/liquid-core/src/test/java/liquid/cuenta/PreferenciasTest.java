package liquid.cuenta;

import liquid.web.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpStatus;

import java.util.HashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class PreferenciasTest {

    @Test
    void el_vocabulario_de_cable_es_el_del_frontend_en_minusculas() {
        // Contrato congelado de obsidiana-ui: 'oscuro' | 'claro' | 'sistema'.
        assertThat(Tema.OSCURO.valorDeCable()).isEqualTo("oscuro");
        assertThat(Tema.CLARO.valorDeCable()).isEqualTo("claro");
        assertThat(Tema.SISTEMA.valorDeCable()).isEqualTo("sistema");
        assertThat(Tema.desde("claro")).isEqualTo(Tema.CLARO);
    }

    @Test
    void un_tema_desconocido_es_400_y_no_500() {
        assertThatThrownBy(() -> Tema.desde("azul"))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> {
                    ApiException api = (ApiException) e;
                    assertThat(api.status()).isEqualTo(HttpStatus.BAD_REQUEST);
                    assertThat(api.code()).isEqualTo("tema-desconocido");
                });
    }

    @Test
    void el_tema_en_mayusculas_tambien_es_400_porque_el_cable_es_en_minusculas() {
        // Sin tolerancia: si se acepta "CLARO" aqui, el dia que alguien lo guarde
        // el frontend no lo reconocera y la preferencia se pierde en silencio.
        assertThatThrownBy(() -> Tema.desde("CLARO")).isInstanceOf(ApiException.class);
    }

    @Test
    void el_parche_se_funde_sobre_lo_que_ya_habia_sin_borrar_otras_claves() {
        Map<String, Object> actuales = new HashMap<>();
        actuales.put("tema", "oscuro");
        actuales.put("otraCosaFutura", 42);

        Map<String, Object> resultado = Preferencias.fundir(actuales, Map.of("tema", "claro"));

        assertThat(resultado).containsEntry("tema", "claro");
        assertThat(resultado).containsEntry("otraCosaFutura", 42);
    }

    @Test
    void fundir_no_muta_el_mapa_de_entrada() {
        Map<String, Object> actuales = new HashMap<>();
        actuales.put("tema", "oscuro");

        Preferencias.fundir(actuales, Map.of("tema", "claro"));

        assertThat(actuales).containsEntry("tema", "oscuro");
    }

    @Test
    void una_clave_desconocida_es_400_para_que_el_jsonb_no_se_llene_de_basura() {
        assertThatThrownBy(() -> Preferencias.fundir(Map.of(), Map.of("colorFavorito", "verde")))
                .isInstanceOf(ApiException.class)
                .satisfies(e -> assertThat(((ApiException) e).code()).isEqualTo("preferencia-desconocida"));
    }

    @Test
    void unas_preferencias_vacias_son_validas_y_no_inventan_tema() {
        // El usuario que nunca eligio no tiene 'tema': el frontend cae a su
        // localStorage. Inventar 'sistema' aqui pisaria esa eleccion local.
        assertThat(Preferencias.fundir(Map.of(), Map.of())).isEmpty();
    }

    @Test
    void fundir_con_actuales_null_arranca_de_un_mapa_vacio_y_no_revienta() {
        // La columna es jsonb: un usuario que nunca guardo preferencias puede
        // llegar con null. Sin este test, borrar el guard de fundir() deja la
        // suite en verde y convierte ese caso en un 500.
        assertThat(Preferencias.fundir(null, Map.of("tema", "claro")))
                .containsExactly(Map.entry("tema", "claro"));
    }
}
