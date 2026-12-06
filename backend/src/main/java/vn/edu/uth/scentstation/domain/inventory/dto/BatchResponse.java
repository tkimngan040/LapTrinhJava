package vn.edu.uth.scentstation.domain.inventory.dto;

import vn.edu.uth.scentstation.domain.inventory.entity.InventoryBatch;

import java.time.Instant;
import java.time.LocalDate;

public record BatchResponse(
        Long batchId,
        Long brandId,
        Long productId,
        String batchNumber,
        Integer quantity,
        Instant receivedAt,
        LocalDate receivedDate,
        LocalDate expiryDate,
        String status
) {
    public static BatchResponse from(InventoryBatch batch) {
        return new BatchResponse(
                batch.getBatchId(),
                batch.getBrandId(),
                batch.getProductId(),
                batch.getBatchNumber(),
                batch.getQuantity(),
                batch.getReceivedAt(),
                batch.getReceivedDate(),
                batch.getExpiryDate(),
                batch.getStatus()
        );
    }
}
