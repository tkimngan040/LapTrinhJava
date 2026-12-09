package vn.edu.uth.scentstation.domain.report.dto;

import java.math.BigDecimal;
import java.time.LocalDate;

public record RevenueByDayResponse(
        LocalDate day,
        long orderCount,
        BigDecimal revenue,
        String currency
) {
}
