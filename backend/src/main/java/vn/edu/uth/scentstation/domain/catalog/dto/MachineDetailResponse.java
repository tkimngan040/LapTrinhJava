package vn.edu.uth.scentstation.domain.catalog.dto;

import vn.edu.uth.scentstation.domain.catalog.entity.Location;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;

import java.time.Instant;
import java.util.List;

public record MachineDetailResponse(
        Long machineId,
        Long brandId,
        Long locationId,
        LocationResponse location,
        String serialNumber,
        String deviceId,
        String firmwareVersion,
        String connectivityStatus,
        String operatingStatus,
        Instant lastSeenAt,
        Instant createdAt,
        String configVersion,
        List<SlotResponse> slots
) {

    public static MachineDetailResponse from(Machine machine, Location location, List<SlotResponse> slots) {
        return new MachineDetailResponse(
                machine.getMachineId(),
                machine.getBrandId(),
                machine.getLocationId(),
                location != null ? LocationResponse.from(location) : null,
                machine.getSerialNumber(),
                machine.getDeviceId(),
                machine.getFirmwareVersion(),
                machine.getConnectivityStatus(),
                machine.getOperatingStatus(),
                machine.getLastSeenAt(),
                machine.getCreatedAt(),
                machine.getConfigVersion(),
                slots != null ? List.copyOf(slots) : List.of()
        );
    }
}
