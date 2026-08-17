package folio.auth;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.LockModeType;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.data.jpa.repository.Lock;

import java.lang.reflect.Method;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

/**
 * Cobertura ESTRUCTURAL del bloqueo pesimista que el javadoc de
 * CuentaStore#preferenciasDe exige. Ningun test de un solo hilo puede
 * observar la carrera que el bloqueo evita — el Step 6 del plan lo demostro
 * de forma directa: cambiar findByIdBloqueando por findById en
 * CuentaStoreJpa#preferenciasDe deja CuentaStoreJpaIT en 7/7 verde, porque
 * ningun caso de esa suite tiene dos escritores concurrentes. Por eso la
 * garantia se ata aqui a la ESTRUCTURA (la anotacion del metodo, y que
 * preferenciasDe llame a ESE metodo) en vez de al comportamiento bajo
 * concurrencia — la misma tecnica que usan los arneses de obsidiana-ui contra
 * invariantes escritos a mano que ningun otro test puede ver (D-071).
 */
class CuentaStoreJpaBloqueoTest {

    @Test
    @DisplayName("findByIdBloqueando lleva @Lock(PESSIMISTIC_WRITE)")
    void anotacionDeBloqueo() throws NoSuchMethodException {
        Method metodo = UsuarioRepository.class.getMethod("findByIdBloqueando", Long.class);
        Lock lock = metodo.getAnnotation(Lock.class);

        assertThat(lock).isNotNull();
        assertThat(lock.value()).isEqualTo(LockModeType.PESSIMISTIC_WRITE);
    }

    @Test
    @DisplayName("preferenciasDe pasa por el metodo bloqueante, no por findById")
    void preferenciasDeUsaElMetodoBloqueante() {
        /*
         * La reflexion no ve cuerpos de metodo, asi que esto no se puede
         * verificar leyendo la anotacion: hay que ejercitar CuentaStoreJpa de
         * verdad con un doble del repositorio y observar A CUAL de los dos
         * metodos llamo. Es mas solido que leer el texto fuente de
         * CuentaStoreJpa.java (la otra opcion que ofrecia el hallazgo):
         * ejercita el mismo bytecode que corre en produccion, y no puede dar
         * un falso verde por un comentario o por la subcadena "findById"
         * dentro del propio nombre "findByIdBloqueando".
         */
        UsuarioRepository usuarios = mock(UsuarioRepository.class);
        Usuario usuario = new Usuario("sua@cumbre.demo", "hash", "Sua", Usuario.ROL_ADMIN);
        when(usuarios.findByIdBloqueando(1L)).thenReturn(Optional.of(usuario));

        CuentaStoreJpa store = new CuentaStoreJpa(usuarios, new ObjectMapper());
        store.preferenciasDe(1L);

        verify(usuarios).findByIdBloqueando(1L);
        verify(usuarios, never()).findById(any());
    }
}
