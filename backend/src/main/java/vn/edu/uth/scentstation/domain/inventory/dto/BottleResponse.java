package vn.edu.uth.scentstation.domain.inventory.dto;

import vn.edu.uth.scentstation.domain.inventory.entity.InventoryBottle;

import java.time.Instant;

public record BottleResponse(
        Long bottleId,
        Long brandId,
        Long batchId,
        Long productId,
        Long slotId,
        String bottleCode,
        Integer initialQuantityMl,
        Integer remainingQuantityMl,
        String status,
        Instant installedAt,
        Instant removedAt
) {
    public static BottleResponse from(InventoryBottle bottle) {
        return new BottleResponse(
                bottle.getBottleId(),
                bottle.getBrandId(),
                bottle.getBatchId(),
                bottle.getProductId(),
                bottle.getSlotId(),
                bottle.getBottleCode(),
                bottle.getInitialQuantityMl(),
                bottle.getRemainingQuantityMl(),
                bottle.getStatus(),
                bottle.getInstalledAt(),
                bottle.getRemovedAt()
        );
    }
}
