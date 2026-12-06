package vn.edu.uth.scentstation.domain.report;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.domain.report.dto.ReportFilterRequest;
import vn.edu.uth.scentstation.domain.report.dto.RevenueByDayResponse;
import vn.edu.uth.scentstation.domain.report.dto.RevenueReportResponse;
import vn.edu.uth.scentstation.domain.report.service.RevenueReportService;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.Roles;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class RevenueReportServiceTest {

    @Mock
    private JdbcTemplate jdbcTemplate;

    private RevenueReportService revenueReportService;

    @BeforeEach
    void setUp() {
        revenueReportService = new RevenueReportService(jdbcTemplate);
    }

    @AfterEach
    void tearDown() {
        TenantContext.clear();
    }

    @Test
    @SuppressWarnings("unchecked")
    void getRevenueReport_aggregatesDailyRevenueAndOrders() {
        TenantContext.set(new AuthenticatedUser(
                1L, null, "admin@scentstation.local", "Platform Admin", 0, Set.of(Roles.PLATFORM_SUPER_ADMIN)
        ));

        List<RevenueByDayResponse> dailyRows = List.of(
                new RevenueByDayResponse(LocalDate.of(2026, 12, 1), 3L, new BigDecimal("75000.00"), "VND"),
                new RevenueByDayResponse(LocalDate.of(2026, 12, 2), 5L, new BigDecimal("125000.00"), "VND")
        );

        when(jdbcTemplate.query(anyString(), any(RowMapper.class), any(Object[].class)))
                .thenReturn(dailyRows);

        ReportFilterRequest filter = new ReportFilterRequest(
                null, LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 2), null
        );
        RevenueReportResponse report = revenueReportService.getRevenueReport(filter);

        assertThat(report.totalRevenue()).isEqualByComparingTo("200000.00");
        assertThat(report.totalOrders()).isEqualTo(8L);
        assertThat(report.currency()).isEqualTo("VND");
        assertThat(report.brandId()).isNull();
        assertThat(report.daily()).hasSize(2);
    }

    @Test
    @SuppressWarnings("unchecked")
    void exportRevenueCsv_formatsHeaderAndRows() {
        TenantContext.set(new AuthenticatedUser(
                1L, null, "admin@scentstation.local", "Platform Admin", 0, Set.of(Roles.PLATFORM_SUPER_ADMIN)
        ));

        List<RevenueByDayResponse> dailyRows = List.of(
                new RevenueByDayResponse(LocalDate.of(2026, 12, 1), 2L, new BigDecimal("50000.00"), "VND"),
                new RevenueByDayResponse(LocalDate.of(2026, 12, 2), 4L, new BigDecimal("100000.00"), "VND")
        );

        when(jdbcTemplate.query(anyString(), any(RowMapper.class), any(Object[].class)))
                .thenReturn(dailyRows);

        String csv = revenueReportService.exportRevenueCsv(new ReportFilterRequest(null, null, null, null));

        assertThat(csv).isEqualTo(
                "date,order_count,revenue,currency\n"
                        + "2026-12-01,2,50000.00,VND\n"
                        + "2026-12-02,4,100000.00,VND\n"
        );
    }

    @Test
    @SuppressWarnings("unchecked")
    void getRevenueReport_brandAdminIsScopedToOwnBrand() {
        TenantContext.set(new AuthenticatedUser(
                10L, 42L, "brand.admin@acme.local", "Acme Admin", 0, Set.of(Roles.BRAND_ADMIN)
        ));

        when(jdbcTemplate.query(anyString(), any(RowMapper.class), any(Object[].class)))
                .thenReturn(List.of());

        RevenueReportResponse report = revenueReportService.getRevenueReport(
                new ReportFilterRequest(null, null, null, null)
        );

        assertThat(report.brandId()).isEqualTo(42L);

        ArgumentCaptor<String> sqlCaptor = ArgumentCaptor.forClass(String.class);
        ArgumentCaptor<Object[]> argsCaptor = ArgumentCaptor.forClass(Object[].class);
        verify(jdbcTemplate).query(sqlCaptor.capture(), any(RowMapper.class), argsCaptor.capture());

        assertThat(sqlCaptor.getValue()).contains("o.brand_id = ?");
        assertThat(argsCaptor.getValue()).contains(42L);
    }

    @Test
    void getRevenueReport_brandAdminCannotQueryAnotherBrand() {
        TenantContext.set(new AuthenticatedUser(
                10L, 42L, "brand.admin@acme.local", "Acme Admin", 0, Set.of(Roles.BRAND_ADMIN)
        ));

        assertThatThrownBy(() -> revenueReportService.getRevenueReport(
                new ReportFilterRequest(99L, null, null, null)
        ))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
    }

    @Test
    void getRevenueReport_rejectsInvalidDateRange() {
        TenantContext.set(new AuthenticatedUser(
                1L, null, "admin@scentstation.local", "Platform Admin", 0, Set.of(Roles.PLATFORM_SUPER_ADMIN)
        ));

        assertThatThrownBy(() -> revenueReportService.getRevenueReport(
                new ReportFilterRequest(null, LocalDate.of(2026, 12, 10), LocalDate.of(2026, 12, 1), null)
        ))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.BAD_REQUEST));
    }
}
