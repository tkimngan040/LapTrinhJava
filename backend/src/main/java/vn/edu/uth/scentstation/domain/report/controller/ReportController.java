package vn.edu.uth.scentstation.domain.report.controller;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.report.dto.MachineUtilizationResponse;
import vn.edu.uth.scentstation.domain.report.dto.ReportFilterRequest;
import vn.edu.uth.scentstation.domain.report.dto.RevenueReportResponse;
import vn.edu.uth.scentstation.domain.report.dto.TopProductResponse;
import vn.edu.uth.scentstation.domain.report.service.RevenueReportService;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/api/reports")
@PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','VIEWER')")
public class ReportController {

    private final RevenueReportService revenueReportService;

    public ReportController(RevenueReportService revenueReportService) {
        this.revenueReportService = revenueReportService;
    }

    @GetMapping("/revenue")
    public RevenueReportResponse getRevenue(
            @RequestParam(name = "brandId", required = false) Long brandId,
            @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        return revenueReportService.getRevenueReport(new ReportFilterRequest(brandId, from, to, null));
    }

    @GetMapping(value = "/revenue/csv", produces = "text/csv")
    public ResponseEntity<String> exportRevenueCsv(
            @RequestParam(name = "brandId", required = false) Long brandId,
            @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        String csv = revenueReportService.exportRevenueCsv(new ReportFilterRequest(brandId, from, to, null));
        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, "attachment; filename=\"revenue-report.csv\"")
                .contentType(MediaType.parseMediaType("text/csv; charset=UTF-8"))
                .body(csv);
    }

    @GetMapping("/top-products")
    public List<TopProductResponse> getTopProducts(
            @RequestParam(name = "brandId", required = false) Long brandId,
            @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to,
            @RequestParam(name = "limit", required = false) Integer limit
    ) {
        return revenueReportService.getTopProducts(new ReportFilterRequest(brandId, from, to, limit));
    }

    @GetMapping("/machine-utilization")
    public List<MachineUtilizationResponse> getMachineUtilization(
            @RequestParam(name = "brandId", required = false) Long brandId,
            @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate to
    ) {
        return revenueReportService.getMachineUtilization(new ReportFilterRequest(brandId, from, to, null));
    }
}
