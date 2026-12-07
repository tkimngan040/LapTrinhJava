package vn.edu.uth.scentstation.domain.catalog.dto;

import jakarta.validation.constraints.Size;

public record UpdateMachineRequest(
        Long locationId,
        @Size(max = 40, message = "Firmware version must be at most 40 characters")
        String firmwareVersion,
        String operatingStatus,
        @Size(max = 60, message = "Config version must be at most 60 characters")
        String configVersion
) {
}
