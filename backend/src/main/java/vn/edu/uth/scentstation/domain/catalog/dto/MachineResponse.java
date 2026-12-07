package vn.edu.uth.scentstation.domain.catalog.dto;

import vn.edu.uth.scentstation.domain.catalog.entity.Machine;

import java.time.Instant;

public record MachineResponse(
        Long machineId,
        Long brandId,
        Long locationId,
        String serialNumber,
        String deviceId,
        String firmwareVersion,
        String connectivityStatus,
        String operatingStatus,
        Instant lastSeenAt,
        Instant createdAt,
        String configVersion
) {

    public static MachineResponse from(Machine machine) {
        return new MachineResponse(
                machine.getMachineId(),
                machine.getBrandId(),
                machine.getLocationId(),
                machine.getSerialNumber(),
                machine.getDeviceId(),
                machine.getFirmwareVersion(),
                machine.getConnectivityStatus(),
                machine.getOperatingStatus(),
                machine.getLastSeenAt(),
                machine.getCreatedAt(),
                machine.getConfigVersion()
        );
    }
}
