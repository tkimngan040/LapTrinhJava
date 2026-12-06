package vn.edu.uth.scentstation.domain.catalog.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.catalog.dto.SlotResponse;
import vn.edu.uth.scentstation.domain.catalog.dto.UpdateSlotRequest;
import vn.edu.uth.scentstation.domain.catalog.service.MachineSlotService;

import java.math.BigDecimal;
import java.util.List;

@RestController
public class SlotController {

    private final MachineSlotService machineSlotService;

    public SlotController(MachineSlotService machineSlotService) {
        this.machineSlotService = machineSlotService;
    }

    @GetMapping("/api/machines/{id}/slots")
    @PreAuthorize("isAuthenticated()")
    public List<SlotResponse> listSlots(@PathVariable("id") Long machineId) {
        return machineSlotService.listSlotsByMachine(machineId);
    }

    @PutMapping("/api/machines/{id}/slots/{slotId}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN', 'OPERATIONS_MANAGER', 'TECHNICIAN')")
    public SlotResponse updateSlot(
            @PathVariable("id") Long machineId,
            @PathVariable Long slotId,
            @Valid @RequestBody UpdateSlotRequest request
    ) {
        return machineSlotService.updateSlot(machineId, slotId, request);
    }

    @PatchMapping("/api/machines/{id}/slots/{slotId}/status")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN', 'OPERATIONS_MANAGER', 'TECHNICIAN')")
    public SlotResponse updateSlotStatus(
            @PathVariable("id") Long machineId,
            @PathVariable Long slotId,
            @Valid @RequestBody UpdateSlotStatusRequest request
    ) {
        return machineSlotService.updateSlotStatus(machineId, slotId, request.status());
    }

    @PatchMapping("/api/slots/{id}/price")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN', 'OPERATIONS_MANAGER')")
    public SlotResponse updateSlotPrice(
            @PathVariable("id") Long slotId,
            @Valid @RequestBody UpdateSlotPriceRequest request
    ) {
        return machineSlotService.updateSlotPrice(slotId, request.price());
    }

    @PatchMapping("/api/slots/{id}/product")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN', 'BRAND_ADMIN', 'OPERATIONS_MANAGER', 'INVENTORY_STAFF')")
    public SlotResponse updateSlotProduct(
            @PathVariable("id") Long slotId,
            @RequestBody UpdateSlotProductRequest request
    ) {
        return machineSlotService.updateSlotProduct(slotId, request.productId());
    }

    public record UpdateSlotStatusRequest(
            @NotBlank(message = "Status is required") String status
    ) {
    }

    public record UpdateSlotPriceRequest(
            @DecimalMin(value = "0.00", message = "Price must be >= 0") BigDecimal price
    ) {
    }

    public record UpdateSlotProductRequest(Long productId) {
    }
}
