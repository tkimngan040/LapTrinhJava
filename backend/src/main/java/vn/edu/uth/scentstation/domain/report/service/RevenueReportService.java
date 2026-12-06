package vn.edu.uth.scentstation.domain.report.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.domain.report.dto.MachineUtilizationResponse;
import vn.edu.uth.scentstation.domain.report.dto.ReportFilterRequest;
import vn.edu.uth.scentstation.domain.report.dto.RevenueByDayResponse;
import vn.edu.uth.scentstation.domain.report.dto.RevenueReportResponse;
import vn.edu.uth.scentstation.domain.report.dto.TopProductResponse;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.sql.Date;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

@Service
public class RevenueReportService {

    private static final String DEFAULT_CURRENCY = "VND";
    private static final int DEFAULT_LIMIT = 10;
    private static final int MAX_LIMIT = 100;

    private static final RowMapper<RevenueByDayResponse> REVENUE_BY_DAY_MAPPER = (rs, rowNum) -> {
        Date daySql = rs.getDate("report_day");
        LocalDate day = daySql != null ? daySql.toLocalDate() : null;
        BigDecimal revenue = rs.getBigDecimal("revenue");
        String currency = rs.getString("currency");
        return new RevenueByDayResponse(
                day,
                rs.getLong("order_count"),
                revenue != null ? revenue : BigDecimal.ZERO,
                currency != null ? currency : DEFAULT_CURRENCY
        );
    };

    private static final RowMapper<TopProductResponse> TOP_PRODUCT_MAPPER = (rs, rowNum) -> {
        BigDecimal revenue = rs.getBigDecimal("revenue");
        return new TopProductResponse(
                rs.getLong("product_id"),
                rs.getString("product_name"),
                rs.getLong("order_count"),
                revenue != null ? revenue : BigDecimal.ZERO
        );
    };

    private static final RowMapper<MachineUtilizationResponse> MACHINE_UTILIZATION_MAPPER = (rs, rowNum) -> {
        BigDecimal revenue = rs.getBigDecimal("revenue");
        return new MachineUtilizationResponse(
                rs.getLong("machine_id"),
                rs.getString("serial_number"),
                rs.getString("device_id"),
                rs.getString("connectivity_status"),
                rs.getString("operating_status"),
                rs.getLong("total_orders"),
                rs.getLong("dispensed_orders"),
                rs.getLong("failed_orders"),
                rs.getLong("uncertain_orders"),
                revenue != null ? revenue : BigDecimal.ZERO
        );
    };

    private final JdbcTemplate jdbcTemplate;

    public RevenueReportService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public RevenueReportResponse getRevenueReport(ReportFilterRequest filter) {
        ReportFilterRequest safeFilter = filter != null ? filter : new ReportFilterRequest(null, null, null, null);
        validateDateRange(safeFilter.from(), safeFilter.to());
        Long scopedBrandId = resolveScopedBrandId(safeFilter.brandId());

        List<RevenueByDayResponse> daily = queryRevenueByDay(scopedBrandId, safeFilter.from(), safeFilter.to());
        BigDecimal totalRevenue = daily.stream()
                .map(RevenueByDayResponse::revenue)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        long totalOrders = daily.stream()
                .mapToLong(RevenueByDayResponse::orderCount)
                .sum();
        String currency = daily.isEmpty() ? DEFAULT_CURRENCY : daily.get(0).currency();

        return new RevenueReportResponse(
                safeFilter.from(),
                safeFilter.to(),
                scopedBrandId,
                totalRevenue,
                totalOrders,
                currency,
                daily
        );
    }

    @Transactional(readOnly = true)
    public List<RevenueByDayResponse> getRevenueByDay(ReportFilterRequest filter) {
        ReportFilterRequest safeFilter = filter != null ? filter : new ReportFilterRequest(null, null, null, null);
        validateDateRange(safeFilter.from(), safeFilter.to());
        Long scopedBrandId = resolveScopedBrandId(safeFilter.brandId());
        return queryRevenueByDay(scopedBrandId, safeFilter.from(), safeFilter.to());
    }

    @Transactional(readOnly = true)
    public List<TopProductResponse> getTopProducts(ReportFilterRequest filter) {
        ReportFilterRequest safeFilter = filter != null ? filter : new ReportFilterRequest(null, null, null, null);
        validateDateRange(safeFilter.from(), safeFilter.to());
        Long scopedBrandId = resolveScopedBrandId(safeFilter.brandId());
        int limit = resolveLimit(safeFilter.limit());

        StringBuilder sql = new StringBuilder("""
                SELECT
                    p.product_id,
                    p.name AS product_name,
                    COUNT(o.order_id) AS order_count,
                    COALESCE(SUM(o.price_snapshot), 0) AS revenue
                FROM orders o
                JOIN products p ON p.product_id = o.product_id
                WHERE o.status = 'DISPENSED'
                """);
        List<Object> params = new ArrayList<>();
        appendOrderFilters(sql, params, scopedBrandId, safeFilter.from(), safeFilter.to());
        sql.append(" GROUP BY p.product_id, p.name ORDER BY revenue DESC, order_count DESC, p.product_id ASC LIMIT ?");
        params.add(limit);

        return jdbcTemplate.query(sql.toString(), TOP_PRODUCT_MAPPER, params.toArray());
    }

    @Transactional(readOnly = true)
    public List<MachineUtilizationResponse> getMachineUtilization(ReportFilterRequest filter) {
        ReportFilterRequest safeFilter = filter != null ? filter : new ReportFilterRequest(null, null, null, null);
        validateDateRange(safeFilter.from(), safeFilter.to());
        Long scopedBrandId = resolveScopedBrandId(safeFilter.brandId());

        StringBuilder sql = new StringBuilder("""
                SELECT
                    m.machine_id,
                    m.serial_number,
                    m.device_id,
                    m.connectivity_status,
                    m.operating_status,
                    COUNT(o.order_id) AS total_orders,
                    COUNT(o.order_id) FILTER (WHERE o.status = 'DISPENSED') AS dispensed_orders,
                    COUNT(o.order_id) FILTER (WHERE o.status = 'FAILED') AS failed_orders,
                    COUNT(o.order_id) FILTER (WHERE o.status = 'UNCERTAIN') AS uncertain_orders,
                    COALESCE(SUM(CASE WHEN o.status = 'DISPENSED' THEN o.price_snapshot ELSE 0 END), 0) AS revenue
                FROM machines m
                LEFT JOIN orders o ON o.machine_id = m.machine_id
                """);
        List<Object> params = new ArrayList<>();
        if (safeFilter.from() != null) {
            sql.append(" AND o.created_at >= ?");
            params.add(toStartOfDayTimestamp(safeFilter.from()));
        }
        if (safeFilter.to() != null) {
            sql.append(" AND o.created_at < ?");
            params.add(toNextDayStartTimestamp(safeFilter.to()));
        }
        if (scopedBrandId != null) {
            sql.append(" WHERE m.brand_id = ?");
            params.add(scopedBrandId);
        }
        sql.append("""
                 GROUP BY m.machine_id, m.serial_number, m.device_id, m.connectivity_status, m.operating_status
                 ORDER BY dispensed_orders DESC, m.machine_id ASC
                """);

        return jdbcTemplate.query(sql.toString(), MACHINE_UTILIZATION_MAPPER, params.toArray());
    }

    @Transactional(readOnly = true)
    public String exportRevenueCsv(ReportFilterRequest filter) {
        List<RevenueByDayResponse> rows = getRevenueByDay(filter);
        StringBuilder csv = new StringBuilder("date,order_count,revenue,currency\n");
        for (RevenueByDayResponse row : rows) {
            csv.append(row.day() != null ? row.day().toString() : "")
                    .append(',')
                    .append(row.orderCount())
                    .append(',')
                    .append(row.revenue() != null ? row.revenue().toPlainString() : "0")
                    .append(',')
                    .append(escapeCsv(row.currency() != null ? row.currency() : DEFAULT_CURRENCY))
                    .append('\n');
        }
        return csv.toString();
    }

    private List<RevenueByDayResponse> queryRevenueByDay(Long scopedBrandId, LocalDate from, LocalDate to) {
        StringBuilder sql = new StringBuilder("""
                SELECT
                    CAST(o.created_at AT TIME ZONE 'UTC' AS DATE) AS report_day,
                    COUNT(o.order_id) AS order_count,
                    COALESCE(SUM(o.price_snapshot), 0) AS revenue,
                    MAX(o.currency) AS currency
                FROM orders o
                WHERE o.status = 'DISPENSED'
                """);
        List<Object> params = new ArrayList<>();
        appendOrderFilters(sql, params, scopedBrandId, from, to);
        sql.append(" GROUP BY CAST(o.created_at AT TIME ZONE 'UTC' AS DATE) ORDER BY report_day ASC");

        return jdbcTemplate.query(sql.toString(), REVENUE_BY_DAY_MAPPER, params.toArray());
    }

    private void appendOrderFilters(
            StringBuilder sql,
            List<Object> params,
            Long scopedBrandId,
            LocalDate from,
            LocalDate to
    ) {
        if (scopedBrandId != null) {
            sql.append(" AND o.brand_id = ?");
            params.add(scopedBrandId);
        }
        if (from != null) {
            sql.append(" AND o.created_at >= ?");
            params.add(toStartOfDayTimestamp(from));
        }
        if (to != null) {
            sql.append(" AND o.created_at < ?");
            params.add(toNextDayStartTimestamp(to));
        }
    }

    private Long resolveScopedBrandId(Long requestedBrandId) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (user.isPlatformAdmin()) {
            return requestedBrandId;
        }
        if (user.brandId() == null) {
            throw ApiException.forbidden("Brand scope is required to view reports");
        }
        if (requestedBrandId != null && !Objects.equals(requestedBrandId, user.brandId())) {
            throw ApiException.forbidden("Cannot query reports for another brand");
        }
        return user.brandId();
    }

    private void validateDateRange(LocalDate from, LocalDate to) {
        if (from != null && to != null && from.isAfter(to)) {
            throw ApiException.badRequest("INVALID_DATE_RANGE", "'from' date must not be after 'to' date");
        }
    }

    private int resolveLimit(Integer limit) {
        if (limit == null) {
            return DEFAULT_LIMIT;
        }
        return Math.max(1, Math.min(limit, MAX_LIMIT));
    }

    private Timestamp toStartOfDayTimestamp(LocalDate date) {
        Instant start = date.atStartOfDay().toInstant(ZoneOffset.UTC);
        return Timestamp.from(start);
    }

    private Timestamp toNextDayStartTimestamp(LocalDate date) {
        Instant nextDayStart = date.plusDays(1).atStartOfDay().toInstant(ZoneOffset.UTC);
        return Timestamp.from(nextDayStart);
    }

    private String escapeCsv(String value) {
        if (value == null) {
            return "";
        }
        if (value.contains(",") || value.contains("\"") || value.contains("\n") || value.contains("\r")) {
            return "\"" + value.replace("\"", "\"\"") + "\"";
        }
        return value;
    }
}
