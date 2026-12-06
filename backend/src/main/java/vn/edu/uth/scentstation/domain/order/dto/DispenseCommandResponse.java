package vn.edu.uth.scentstation.domain.order.dto;

import vn.edu.uth.scentstation.domain.order.entity.DispenseCommand;

import java.time.Instant;

public record DispenseCommandResponse(
        Long commandId,
        Long brandId,
        Long orderId,
        Long machineId,
        Long slotId,
        String commandReference,
        String idempotencyKey,
        String status,
        String purpose,
        Integer doseMl,
        Integer sprayDurationMs,
        Instant expiresAt,
        Instant issuedAt,
        Instant acknowledgedAt,
        Instant completedAt,
        String resultCode,
        String failureReason,
        Boolean inventoryApplied,
        Instant createdAt
) {

    public static DispenseCommandResponse from(DispenseCommand command) {
        return new DispenseCommandResponse(
                command.getCommandId(),
                command.getBrandId(),
                command.getOrderId(),
                command.getMachineId(),
                command.getSlotId(),
                command.getCommandReference(),
                command.getIdempotencyKey(),
                command.getStatus(),
                command.getPurpose(),
                command.getDoseMl(),
                command.getSprayDurationMs(),
                command.getExpiresAt(),
                command.getIssuedAt(),
                command.getAcknowledgedAt(),
                command.getCompletedAt(),
                command.getResultCode(),
                command.getFailureReason(),
                command.getInventoryApplied(),
                command.getCreatedAt()
        );
    }
}
