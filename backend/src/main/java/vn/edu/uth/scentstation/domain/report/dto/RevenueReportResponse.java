package vn.edu.uth.scentstation.domain.report.dto;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

public record RevenueReportResponse(
        LocalDate from,
        LocalDate to,
        Long brandId,
        BigDecimal totalRevenue,
        long totalOrders,
        String currency,
        List<RevenueByDayResponse> daily
) {
}
