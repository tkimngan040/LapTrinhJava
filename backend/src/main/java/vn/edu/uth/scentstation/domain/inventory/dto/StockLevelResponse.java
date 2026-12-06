package vn.edu.uth.scentstation.domain.inventory.dto;

public record StockLevelResponse(
        Long machineId,
        String machineSerial,
        String deviceId,
        Long slotId,
        Integer slotNumber,
        String slotStatus,
        Long productId,
        String productName,
        Long bottleId,
        String bottleCode,
        String bottleStatus,
        Integer initialQuantityMl,
        Integer remainingQuantityMl,
        Integer lowStockThresholdMl,
        Double fillPercentage,
        boolean lowStock
) {
}
