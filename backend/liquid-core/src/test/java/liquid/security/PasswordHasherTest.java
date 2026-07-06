package liquid.security;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class PasswordHasherTest {

    private final PasswordHasher hasher = new PasswordHasher();

    @Test
    void hasheaYVerificaConArgon2id() {
        String hash = hasher.hash("Demo123!");
        assertThat(hash).startsWith("$argon2id$");
        assertThat(hasher.matches("Demo123!", hash)).isTrue();
        assertThat(hasher.matches("otraClave", hash)).isFalse();
    }

    @Test
    void mismaClaveProduceHashesDistintosPorSalt() {
        assertThat(hasher.hash("Demo123!")).isNotEqualTo(hasher.hash("Demo123!"));
    }
}
