package vn.edu.uth.scentstation.iot;

import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import vn.edu.uth.scentstation.domain.catalog.service.MachineService;

@Component
public class HeartbeatListener implements DeviceInboundHandler {

    private static final Logger log = LoggerFactory.getLogger(HeartbeatListener.class);

    private final MachineService machineService;

    public HeartbeatListener(MachineService machineService) {
        this.machineService = machineService;
    }

    @Override
    public String leaf() {
        return Topics.HEARTBEAT;
    }

    @Override
    public void handle(String deviceId, JsonNode payload) {
        if (deviceId == null || deviceId.isBlank()) {
            log.warn("Ignoring heartbeat with blank deviceId");
            return;
        }
        if (payload == null || !payload.isObject()) {
            log.warn("Ignoring malformed heartbeat payload for device {}", deviceId);
            return;
        }
        try {
            boolean updated = machineService.recordHeartbeat(deviceId);
            if (!updated) {
                log.debug("Ignored heartbeat for unknown deviceId={}", deviceId);
            }
        } catch (Exception ex) {
            log.warn("Failed to process heartbeat for deviceId={}: {}", deviceId, ex.getMessage());
        }
    }
}
