package vn.edu.uth.scentstation.iot;

import com.fasterxml.jackson.databind.JsonNode;

/**
 * MQTT contract (SCENT-113) for messages coming FROM devices.
 *
 * <p>Group 2's {@code MqttGateway} subscribes to {@code scentstation/kiosk/+/<leaf>}
 * for every leaf in {@link Topics} and hands each parsed message to every Spring
 * bean implementing this interface whose {@link #leaf()} matches.
 *
 * <ul>
 *   <li>Group 2: {@code heartbeat}, {@code telemetry}</li>
 *   <li>Group 3: {@code ack}, {@code result}</li>
 *   <li>Group 4: {@code event}</li>
 * </ul>
 */
public interface DeviceInboundHandler {

    /** One of {@link Topics#HEARTBEAT}, {@link Topics#TELEMETRY}, {@link Topics#EVENT},
     *  {@link Topics#ACK}, {@link Topics#RESULT}. */
    String leaf();

    void handle(String deviceId, JsonNode payload);
}
