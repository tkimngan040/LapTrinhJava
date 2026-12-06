package vn.edu.uth.scentstation.iot;

import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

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

    @Test
    void topicsFormatAndParseDeviceIds() {
        String topic = Topics.forDevice("ma-device-001", Topics.COMMAND);
        assertThat(topic).isEqualTo("scentstation/kiosk/ma-device-001/command");
        assertThat(Topics.deviceIdOf(topic)).isEqualTo("ma-device-001");
        assertThat(Topics.leafOf(topic)).isEqualTo("command");
    }
}
