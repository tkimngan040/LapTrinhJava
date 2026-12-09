package vn.edu.uth.scentstation.domain.report.dto;

import java.math.BigDecimal;

public record DashboardSummaryResponse(
        BigDecimal totalRevenue,
        long dispensedOrders,
        long failedOrders,
        long uncertainOrders,
        long refundedOrders,
        long onlineMachines,
        long totalMachines,
        long openAlerts,
        long openMaintenanceTickets
) {
}
