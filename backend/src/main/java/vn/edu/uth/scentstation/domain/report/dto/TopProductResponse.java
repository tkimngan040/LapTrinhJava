package vn.edu.uth.scentstation.domain.report.dto;

import java.math.BigDecimal;

public record TopProductResponse(
        Long productId,
        String productName,
        long orderCount,
        BigDecimal revenue
) {
}
