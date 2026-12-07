package vn.edu.uth.scentstation.domain.catalog.dto;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateMachineRequest(
        Long brandId,
        Long locationId,
        @NotBlank(message = "Serial number is required")
        @Size(max = 60, message = "Serial number must be at most 60 characters")
        String serialNumber,
        @NotBlank(message = "Device ID is required")
        @Size(max = 60, message = "Device ID must be at most 60 characters")
        String deviceId,
        @Size(max = 40, message = "Firmware version must be at most 40 characters")
        String firmwareVersion,
        String operatingStatus,
        @Size(max = 60, message = "Config version must be at most 60 characters")
        String configVersion,
        @Min(value = 1, message = "Slot count must be at least 1")
        @Max(value = 32, message = "Slot count must be at most 32")
        Integer slotCount
) {
}
