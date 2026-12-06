package vn.edu.uth.scentstation.domain.report.dto;

import java.math.BigDecimal;

public record MachineUtilizationResponse(
        Long machineId,
        String serialNumber,
        String deviceId,
        String connectivityStatus,
        String operatingStatus,
        long totalOrders,
        long dispensedOrders,
        long failedOrders,
        long uncertainOrders,
        BigDecimal revenue
) {
}
