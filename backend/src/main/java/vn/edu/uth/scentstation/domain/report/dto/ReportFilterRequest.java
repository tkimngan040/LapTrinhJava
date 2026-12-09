package vn.edu.uth.scentstation.domain.report.dto;

import java.time.LocalDate;

public record ReportFilterRequest(
        Long brandId,
        LocalDate from,
        LocalDate to,
        Integer limit
) {
}
