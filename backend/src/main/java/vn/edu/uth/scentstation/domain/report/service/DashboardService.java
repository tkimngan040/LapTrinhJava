package vn.edu.uth.scentstation.domain.report.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.domain.report.dto.DashboardSummaryResponse;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.math.BigDecimal;
import java.util.Objects;

@Service
public class DashboardService {

    private final JdbcTemplate jdbcTemplate;

    public DashboardService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional(readOnly = true)
    public DashboardSummaryResponse getSummary(Long requestedBrandId) {
        Long scopedBrandId = resolveScopedBrandId(requestedBrandId);

        OrderMetrics orderMetrics = queryOrderMetrics(scopedBrandId);
        MachineMetrics machineMetrics = queryMachineMetrics(scopedBrandId);
        long openAlerts = queryOpenAlerts(scopedBrandId);
        long openMaintenanceTickets = queryOpenMaintenanceTickets(scopedBrandId);

        return new DashboardSummaryResponse(
                orderMetrics.totalRevenue(),
                orderMetrics.dispensedOrders(),
                orderMetrics.failedOrders(),
                orderMetrics.uncertainOrders(),
                orderMetrics.refundedOrders(),
                machineMetrics.onlineMachines(),
                machineMetrics.totalMachines(),
                openAlerts,
                openMaintenanceTickets
        );
    }

    private OrderMetrics queryOrderMetrics(Long brandId) {
        StringBuilder sql = new StringBuilder("""
                SELECT
                    COALESCE(SUM(CASE WHEN status = 'DISPENSED' THEN price_snapshot ELSE 0 END), 0) AS total_revenue,
                    COUNT(*) FILTER (WHERE status = 'DISPENSED') AS dispensed_orders,
                    COUNT(*) FILTER (WHERE status = 'FAILED') AS failed_orders,
                    COUNT(*) FILTER (WHERE status = 'UNCERTAIN') AS uncertain_orders,
                    COUNT(*) FILTER (WHERE status = 'REFUNDED') AS refunded_orders
                FROM orders
                """);
        Object[] args;
        if (brandId != null) {
            sql.append(" WHERE brand_id = ?");
            args = new Object[]{brandId};
        } else {
            args = new Object[0];
        }

        OrderMetrics result = jdbcTemplate.queryForObject(
                sql.toString(),
                (rs, rowNum) -> new OrderMetrics(
                        rs.getBigDecimal("total_revenue") != null ? rs.getBigDecimal("total_revenue") : BigDecimal.ZERO,
                        rs.getLong("dispensed_orders"),
                        rs.getLong("failed_orders"),
                        rs.getLong("uncertain_orders"),
                        rs.getLong("refunded_orders")
                ),
                args
        );
        return result != null ? result : new OrderMetrics(BigDecimal.ZERO, 0L, 0L, 0L, 0L);
    }

    private MachineMetrics queryMachineMetrics(Long brandId) {
        StringBuilder sql = new StringBuilder("""
                SELECT
                    COUNT(*) FILTER (WHERE connectivity_status = 'ONLINE') AS online_machines,
                    COUNT(*) AS total_machines
                FROM machines
                """);
        Object[] args;
        if (brandId != null) {
            sql.append(" WHERE brand_id = ?");
            args = new Object[]{brandId};
        } else {
            args = new Object[0];
        }

        MachineMetrics result = jdbcTemplate.queryForObject(
                sql.toString(),
                (rs, rowNum) -> new MachineMetrics(
                        rs.getLong("online_machines"),
                        rs.getLong("total_machines")
                ),
                args
        );
        return result != null ? result : new MachineMetrics(0L, 0L);
    }

    private long queryOpenAlerts(Long brandId) {
        StringBuilder sql = new StringBuilder("SELECT COUNT(*) FROM alerts WHERE status <> 'RESOLVED'");
        Long count;
        if (brandId != null) {
            sql.append(" AND brand_id = ?");
            count = jdbcTemplate.queryForObject(sql.toString(), Long.class, brandId);
        } else {
            count = jdbcTemplate.queryForObject(sql.toString(), Long.class);
        }
        return count != null ? count : 0L;
    }

    private long queryOpenMaintenanceTickets(Long brandId) {
        StringBuilder sql = new StringBuilder("SELECT COUNT(*) FROM maintenance_tickets WHERE status <> 'CLOSED'");
        Long count;
        if (brandId != null) {
            sql.append(" AND brand_id = ?");
            count = jdbcTemplate.queryForObject(sql.toString(), Long.class, brandId);
        } else {
            count = jdbcTemplate.queryForObject(sql.toString(), Long.class);
        }
        return count != null ? count : 0L;
    }

    private Long resolveScopedBrandId(Long requestedBrandId) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (user.isPlatformAdmin()) {
            return requestedBrandId;
        }
        if (user.brandId() == null) {
            throw ApiException.forbidden("Brand scope is required to view dashboard summary");
        }
        if (requestedBrandId != null && !Objects.equals(requestedBrandId, user.brandId())) {
            throw ApiException.forbidden("Cannot query dashboard summary for another brand");
        }
        return user.brandId();
    }

    private record OrderMetrics(
            BigDecimal totalRevenue,
            long dispensedOrders,
            long failedOrders,
            long uncertainOrders,
            long refundedOrders
    ) {
    }

    private record MachineMetrics(long onlineMachines, long totalMachines) {
    }
}
