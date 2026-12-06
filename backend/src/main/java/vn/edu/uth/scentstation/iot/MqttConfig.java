package vn.edu.uth.scentstation.iot;

import org.eclipse.paho.client.mqttv3.IMqttClient;
import org.eclipse.paho.client.mqttv3.MqttClient;
import org.eclipse.paho.client.mqttv3.MqttConnectOptions;
import org.eclipse.paho.client.mqttv3.MqttException;
import org.eclipse.paho.client.mqttv3.persist.MemoryPersistence;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import vn.edu.uth.scentstation.config.AppProperties;

@Configuration
public class MqttConfig {

    private static final Logger log = LoggerFactory.getLogger(MqttConfig.class);

    @Bean
    public MqttConnectOptions mqttConnectOptions() {
        MqttConnectOptions options = new MqttConnectOptions();
        options.setAutomaticReconnect(true);
        options.setCleanSession(true);
        options.setConnectionTimeout(5);
        options.setKeepAliveInterval(30);
        return options;
    }

    @Bean
    public IMqttClient mqttClient(AppProperties appProperties) {
        AppProperties.Mqtt mqtt = appProperties.mqtt();
        try {
            return new MqttClient(mqtt.brokerUrl(), mqtt.clientId(), new MemoryPersistence());
        } catch (MqttException ex) {
            log.warn("Failed to initialize MQTT client for broker {}: {}", mqtt.brokerUrl(), ex.getMessage());
            return null;
        }
    }
}
