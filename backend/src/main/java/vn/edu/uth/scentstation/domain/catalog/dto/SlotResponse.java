package vn.edu.uth.scentstation.domain.catalog.dto;

import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.entity.Product;

import java.math.BigDecimal;

public record SlotResponse(
        Long slotId,
        Long brandId,
        Long machineId,
        Long productId,
        String productName,
        BigDecimal effectivePrice,
        Integer slotNumber,
        BigDecimal price,
        BigDecimal lowStockThreshold,
        Integer sprayDurationMs,
        String status
) {

    public static SlotResponse from(MachineSlot slot, Product product) {
        BigDecimal effective = slot.getPrice() != null
                ? slot.getPrice()
                : (product != null ? product.getPricePerSpray() : null);
        return new SlotResponse(
                slot.getSlotId(),
                slot.getBrandId(),
                slot.getMachineId(),
                slot.getProductId(),
                product != null ? product.getName() : null,
                effective,
                slot.getSlotNumber(),
                slot.getPrice(),
                slot.getLowStockThreshold(),
                slot.getSprayDurationMs(),
                slot.getStatus()
        );
    }
}
