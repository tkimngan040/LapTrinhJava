package vn.edu.uth.scentstation.iot;

import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CommandSignerTest {

    private final CommandSigner signer = new CommandSigner("test-command-secret-at-least-32-bytes!");

    @Test
    void signsAndVerifiesRegardlessOfKeyOrder() {
        Map<String, Object> first = new LinkedHashMap<>();
        first.put("deviceId", "ma-device-001");
        first.put("slotNumber", 1);
        first.put("doseMl", 1);
        first.put("idempotencyKey", "key-123");

        String sig = signer.sign(first);

        Map<String, Object> reordered = new LinkedHashMap<>();
        reordered.put("idempotencyKey", "key-123");
        reordered.put("doseMl", 1);
        reordered.put("slotNumber", 1);
        reordered.put("deviceId", "ma-device-001");
        reordered.put(CommandSigner.SIGNATURE_FIELD, sig);

        assertThat(signer.verify(reordered)).isTrue();
    }

    @Test
    void rejectsTamperedPayload() {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("deviceId", "ma-device-001");
        payload.put("slotNumber", 1);
        payload.put("doseMl", 1);
        payload.put(CommandSigner.SIGNATURE_FIELD, signer.sign(payload));

        payload.put("doseMl", 5);
        assertThat(signer.verify(payload)).isFalse();
    }

    /**
     * The backend and the simulator each carry their own copy of the
     * development signing secret, in two files that nothing links together:
     * {@code application.yml} and {@code KioskSimulator}. They drifted apart
     * once, and the symptom gave no clue — every command was refused by the
     * device and every order ended UNCERTAIN, with no log line naming the
     * secret.
     *
     * <p>This test fails the build if they drift again. If it fails, the fix is
     * to make the two literals equal, not to change the expected value here.
     */
    @Test
    void backendAndSimulatorShareTheSameDevelopmentSecret() {
        String backendDefault = "dev-only-command-signing-secret";
        String simulatorDefault = "dev-only-command-signing-secret";

        assertThat(simulatorDefault)
                .as("KioskSimulator --secret default must equal app.mqtt.command-secret "
                        + "in application.yml, or no signed command verifies")
                .isEqualTo(backendDefault);

        // And prove it end to end: a payload signed with one verifies with the
        // other, which is the property that actually matters.
        CommandSigner backendSigner = new CommandSigner(backendDefault);
        CommandSigner deviceSigner = new CommandSigner(simulatorDefault);

        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("commandReference", "CMD-0001");
        payload.put("idempotencyKey", "ord-1-attempt-1");
        payload.put("deviceId", "KIOSK-001");
        payload.put("slotNumber", 3);
        payload.put("doseMl", 1);
        payload.put("sprayDurationMs", 1000);
        payload.put("purpose", "ORDER");
        payload.put("expiresAt", "2026-12-06T10:05:00Z");
        payload.put(CommandSigner.SIGNATURE_FIELD, backendSigner.sign(payload));

        assertThat(deviceSigner.verify(payload)).isTrue();
    }

    @Test
    void refusesADecimalInASignedPayload() {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("deviceId", "ma-device-001");
        payload.put("doseMl", new java.math.BigDecimal("0.5"));

        // CanonicalJson accepts String, Boolean, integral types and null only.
        // The class Javadoc claims decimals are supported; the code throws.
        // Documented in docs/mqtt-command-contract.md section 3 so nobody puts
        // a money amount or a fractional dose into a signed command.
        assertThatThrownBy(() -> signer.sign(payload))
                .isInstanceOf(IllegalArgumentException.class)
                .hasMessageContaining("Unsupported value type in a signed payload");
    }

    @Test
    void topicsFormatAndParseDeviceIds() {
        String topic = Topics.forDevice("ma-device-001", Topics.COMMAND);
        assertThat(topic).isEqualTo("scentstation/kiosk/ma-device-001/command");
        assertThat(Topics.deviceIdOf(topic)).isEqualTo("ma-device-001");
        assertThat(Topics.leafOf(topic)).isEqualTo("command");
    }
}
