package vn.edu.uth.scentstation.domain.order.dto;

import java.math.BigDecimal;
import java.util.List;

public record KioskMenuResponse(
        Long machineId,
        String deviceId,
        String serialNumber,
        String connectivityStatus,
        String operatingStatus,
        boolean acceptingOrders,
        List<KioskSlotItem> slots
) {

    public record KioskSlotItem(
            Long slotId,
            Integer slotNumber,
            String status,
            boolean available,
            Long productId,
            String productName,
            String description,
            String imageUrl,
            String fragranceNotes,
            BigDecimal price,
            String currency,
            Integer sprayDurationMs
    ) {
    }
}
