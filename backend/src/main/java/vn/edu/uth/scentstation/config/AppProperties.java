package vn.edu.uth.scentstation.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.List;

@ConfigurationProperties(prefix = "scentstation")
public record AppProperties(
        Cors cors,
        Security security,
        Order order,
        Payment payment,
        Dispensing dispensing,
        Mqtt mqtt
) {

    public AppProperties {
        cors = cors != null ? cors : new Cors(List.of("http://localhost:3000"));
        security = security != null ? security : new Security("", 28800L);
        order = order != null ? order : new Order(180);
        payment = payment != null ? payment : new Payment("");
        dispensing = dispensing != null ? dispensing : new Dispensing(1, 30, 60);
        mqtt = mqtt != null ? mqtt : new Mqtt("tcp://localhost:1883", "scentstation-backend", "", 45);
    }

    public record Cors(List<String> allowedOrigins) {
        public Cors {
            allowedOrigins = (allowedOrigins == null || allowedOrigins.isEmpty())
                    ? List.of("http://localhost:3000")
                    : List.copyOf(allowedOrigins);
        }
    }

    public record Security(String jwtSecret, long jwtExpirationSeconds) {
        public Security {
            if (jwtExpirationSeconds <= 0) {
                jwtExpirationSeconds = 28800L;
            }
        }
    }

    public record Order(int ttlSeconds) {
        public Order {
            if (ttlSeconds <= 0) {
                ttlSeconds = 180;
            }
        }
    }

    public record Payment(String webhookSecret) {
    }

    public record Dispensing(int doseMl, int commandTtlSeconds, int resultTimeoutSeconds) {
        public Dispensing {
            if (doseMl <= 0) {
                doseMl = 1;
            }
            if (commandTtlSeconds <= 0) {
                commandTtlSeconds = 30;
            }
            if (resultTimeoutSeconds <= 0) {
                resultTimeoutSeconds = 60;
            }
        }
    }

    public record Mqtt(String brokerUrl, String clientId, String commandSecret, int heartbeatTimeoutSeconds) {
        public Mqtt {
            if (brokerUrl == null || brokerUrl.isBlank()) {
                brokerUrl = "tcp://localhost:1883";
            }
            if (clientId == null || clientId.isBlank()) {
                clientId = "scentstation-backend";
            }
            if (heartbeatTimeoutSeconds <= 0) {
                heartbeatTimeoutSeconds = 45;
            }
        }
    }
}
