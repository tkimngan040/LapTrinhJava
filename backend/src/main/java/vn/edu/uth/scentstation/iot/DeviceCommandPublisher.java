package vn.edu.uth.scentstation.iot;

import java.util.Map;

/**
 * MQTT contract (SCENT-113). Implemented by Group 2 ({@code MqttGateway}),
 * called by Group 3 ({@code DispenseService}) to send a signed spray command
 * to {@code scentstation/kiosk/{deviceId}/command}.
 *
 * <p>The payload must already contain the {@code signature} field produced by
 * {@link CommandSigner}. Business code depends on this interface only, so it
 * can be unit tested without a broker.
 */
public interface DeviceCommandPublisher {

    void publishCommand(String deviceId, Map<String, Object> signedPayload);
}
