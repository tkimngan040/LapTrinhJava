package vn.edu.uth.scentstation.iot;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PostConstruct;
import jakarta.annotation.PreDestroy;
import org.eclipse.paho.client.mqttv3.IMqttClient;
import org.eclipse.paho.client.mqttv3.IMqttDeliveryToken;
import org.eclipse.paho.client.mqttv3.MqttCallbackExtended;
import org.eclipse.paho.client.mqttv3.MqttConnectOptions;
import org.eclipse.paho.client.mqttv3.MqttException;
import org.eclipse.paho.client.mqttv3.MqttMessage;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;

@Component
public class MqttGateway implements DeviceCommandPublisher, MqttCallbackExtended {

    private static final Logger log = LoggerFactory.getLogger(MqttGateway.class);

    private static final List<String> INBOUND_LEAVES = List.of(
            Topics.HEARTBEAT,
            Topics.TELEMETRY,
            Topics.EVENT,
            Topics.ACK,
            Topics.RESULT
    );

    private final IMqttClient mqttClient;
    private final MqttConnectOptions connectOptions;
    private final ObjectMapper objectMapper;
    private final List<DeviceInboundHandler> inboundHandlers;

    public MqttGateway(
            ObjectProvider<IMqttClient> mqttClientProvider,
            MqttConnectOptions connectOptions,
            ObjectMapper objectMapper,
            List<DeviceInboundHandler> inboundHandlers
    ) {
        this.mqttClient = mqttClientProvider.getIfAvailable();
        this.connectOptions = connectOptions;
        this.objectMapper = objectMapper;
        this.inboundHandlers = inboundHandlers != null ? List.copyOf(inboundHandlers) : List.of();
    }

    @PostConstruct
    public void start() {
        if (mqttClient == null) {
            log.warn("MQTT client bean is unavailable; MQTT gateway starting in disconnected mode");
            return;
        }
        mqttClient.setCallback(this);
        connectQuietly();
    }

    @PreDestroy
    public void stop() {
        if (mqttClient == null) {
            return;
        }
        try {
            if (mqttClient.isConnected()) {
                mqttClient.disconnect();
            }
            mqttClient.close();
        } catch (MqttException ex) {
            log.debug("Error closing MQTT client: {}", ex.getMessage());
        }
    }

    @Override
    public void publishCommand(String deviceId, Map<String, Object> signedPayload) {
        if (deviceId == null || deviceId.isBlank()) {
            throw new IllegalArgumentException("deviceId is required");
        }
        if (signedPayload == null) {
            throw new IllegalArgumentException("signedPayload is required");
        }
        if (mqttClient == null) {
            throw new IllegalStateException("MQTT client is not initialized");
        }

        ensureConnected();

        String topic = Topics.forDevice(deviceId.trim(), Topics.COMMAND);
        try {
            byte[] bytes = objectMapper.writeValueAsBytes(signedPayload);
            MqttMessage message = new MqttMessage(bytes);
            message.setQos(1);
            message.setRetained(false);
            mqttClient.publish(topic, message);
            log.debug("Published signed command to topic {}", topic);
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to publish command to topic " + topic, ex);
        }
    }

    @Override
    public void connectComplete(boolean reconnect, String serverURI) {
        log.info("MQTT {} to {}", reconnect ? "reconnected" : "connected", serverURI);
        subscribeAll();
    }

    @Override
    public void connectionLost(Throwable cause) {
        log.warn("MQTT connection lost: {}", cause != null ? cause.getMessage() : "unknown reason");
    }

    @Override
    public void messageArrived(String topic, MqttMessage message) {
        byte[] raw = message != null ? message.getPayload() : null;
        handleInbound(topic, raw);
    }

    @Override
    public void deliveryComplete(IMqttDeliveryToken token) {
        // Delivery acknowledged by broker.
    }

    void handleInbound(String topic, byte[] rawPayload) {
        String deviceId = Topics.deviceIdOf(topic);
        String leaf = Topics.leafOf(topic);
        if (deviceId == null || leaf == null) {
            log.warn("Ignoring MQTT message on unexpected topic: {}", topic);
            return;
        }
        if (rawPayload == null || rawPayload.length == 0) {
            log.warn("Ignoring empty MQTT payload on topic {}", topic);
            return;
        }

        JsonNode payload;
        try {
            payload = objectMapper.readTree(new String(rawPayload, StandardCharsets.UTF_8));
        } catch (Exception ex) {
            log.warn("Ignoring malformed JSON on topic {}: {}", topic, ex.getMessage());
            return;
        }

        if (payload == null) {
            log.warn("Ignoring null JSON node on topic {}", topic);
            return;
        }

        for (DeviceInboundHandler handler : inboundHandlers) {
            if (leaf.equals(handler.leaf())) {
                try {
                    handler.handle(deviceId, payload);
                } catch (Exception ex) {
                    log.error("Handler {} failed for topic {}: {}",
                            handler.getClass().getSimpleName(), topic, ex.getMessage(), ex);
                }
            }
        }
    }

    private void connectQuietly() {
        try {
            if (!mqttClient.isConnected()) {
                mqttClient.connect(connectOptions);
                subscribeAll();
            }
        } catch (Exception ex) {
            log.warn("MQTT broker unavailable at startup; continuing without active MQTT link: {}", ex.getMessage());
        }
    }

    private synchronized void ensureConnected() {
        if (mqttClient.isConnected()) {
            return;
        }
        try {
            mqttClient.connect(connectOptions);
            subscribeAll();
        } catch (MqttException ex) {
            throw new IllegalStateException("MQTT broker is not reachable: " + ex.getMessage(), ex);
        }
    }

    private void subscribeAll() {
        if (mqttClient == null || !mqttClient.isConnected()) {
            return;
        }
        for (String leaf : INBOUND_LEAVES) {
            String filter = Topics.wildcard(leaf);
            try {
                mqttClient.subscribe(filter, 1);
                log.debug("Subscribed to MQTT topic filter {}", filter);
            } catch (MqttException ex) {
                log.warn("Failed to subscribe to MQTT topic filter {}: {}", filter, ex.getMessage());
            }
        }
    }
}
