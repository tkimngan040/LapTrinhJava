package vn.edu.uth.scentstation.domain.inventory.dto;

import vn.edu.uth.scentstation.domain.inventory.entity.InventoryMovement;

import java.time.Instant;

public record MovementResponse(
        Long movementId,
        Long brandId,
        Long bottleId,
        Long performedBy,
        Long commandId,
        String movementType,
        Integer quantityMl,
        Integer quantityBeforeMl,
        Integer quantityAfterMl,
        String reason,
        Instant createdAt,
        Long machineId,
        Long slotId,
        Long previousBottleId,
        Long newBottleId
) {
    public static MovementResponse from(InventoryMovement movement) {
        return new MovementResponse(
                movement.getMovementId(),
                movement.getBrandId(),
                movement.getBottleId(),
                movement.getPerformedBy(),
                movement.getCommandId(),
                movement.getMovementType(),
                movement.getQuantityMl(),
                movement.getQuantityBeforeMl(),
                movement.getQuantityAfterMl(),
                movement.getReason(),
                movement.getCreatedAt(),
                movement.getMachineId(),
                movement.getSlotId(),
                movement.getPreviousBottleId(),
                movement.getNewBottleId()
        );
    }
}
