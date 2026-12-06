package vn.edu.uth.scentstation.domain.order.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.stereotype.Component;
import vn.edu.uth.scentstation.iot.DeviceInboundHandler;
import vn.edu.uth.scentstation.iot.Topics;

@Component
public class DispenseAckHandler implements DeviceInboundHandler {

    private final DispenseService dispenseService;

    public DispenseAckHandler(DispenseService dispenseService) {
        this.dispenseService = dispenseService;
    }

    @Override
    public String leaf() {
        return Topics.ACK;
    }

    @Override
    public void handle(String deviceId, JsonNode payload) {
        dispenseService.handleAck(deviceId, payload);
    }
}
