package vn.edu.uth.scentstation.domain.audit.repository;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import vn.edu.uth.scentstation.domain.audit.model.AuditLog;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

@Repository
public class AuditLogRepository {

    private static final String SELECT_COLUMNS = """
            SELECT id, actor_id, actor_identifier, brand_id, action, target_type, target_id,
                   machine_id, occurred_at, source, severity, before_values::text, after_values::text, reason
            FROM audit_logs
            """;

    private static final RowMapper<AuditLog> ROW_MAPPER = (rs, rowNum) -> {
        Timestamp occurredTs = rs.getTimestamp("occurred_at");
        return new AuditLog(
                rs.getLong("id"),
                rs.getObject("actor_id", Long.class),
                rs.getString("actor_identifier"),
                rs.getObject("brand_id", Long.class),
                rs.getString("action"),
                rs.getString("target_type"),
                rs.getObject("target_id", Long.class),
                rs.getObject("machine_id", Long.class),
                occurredTs != null ? occurredTs.toInstant() : null,
                rs.getString("source"),
                rs.getString("severity"),
                rs.getString("before_values"),
                rs.getString("after_values"),
                rs.getString("reason")
        );
    };

    private final JdbcTemplate jdbcTemplate;

    public AuditLogRepository(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    public AuditLog append(AuditLog entry) {
        String sql = """
                INSERT INTO audit_logs (
                    actor_id, actor_identifier, brand_id, action, target_type, target_id,
                    machine_id, occurred_at, source, severity, before_values, after_values, reason
                ) VALUES (
                    ?, ?, ?, ?, ?, ?, ?, COALESCE(?, clock_timestamp()), ?, ?,
                    CAST(? AS jsonb), CAST(? AS jsonb), ?
                )
                RETURNING id, actor_id, actor_identifier, brand_id, action, target_type, target_id,
                          machine_id, occurred_at, source, severity, before_values::text, after_values::text, reason
                """;
        Timestamp occurredTs = entry.occurredAt() != null ? Timestamp.from(entry.occurredAt()) : null;
        return jdbcTemplate.queryForObject(
                sql,
                ROW_MAPPER,
                entry.actorId(),
                entry.actorIdentifier(),
                entry.brandId(),
                entry.action(),
                entry.targetType(),
                entry.targetId(),
                entry.machineId(),
                occurredTs,
                entry.source(),
                entry.severity(),
                entry.beforeValues(),
                entry.afterValues(),
                entry.reason()
        );
    }

    public List<AuditLog> findRecent(int limit) {
        int safeLimit = Math.max(1, limit);
        String sql = SELECT_COLUMNS + " ORDER BY occurred_at DESC, id DESC LIMIT ?";
        return jdbcTemplate.query(sql, ROW_MAPPER, safeLimit);
    }

    public List<AuditLog> search(
            Long brandId,
            String action,
            String targetType,
            Long targetId,
            Long machineId,
            Long actorId,
            Instant from,
            Instant to,
            int limit
    ) {
        StringBuilder sql = new StringBuilder(SELECT_COLUMNS).append(" WHERE 1=1");
        List<Object> params = new ArrayList<>();

        if (brandId != null) {
            sql.append(" AND brand_id = ?");
            params.add(brandId);
        }
        if (action != null && !action.isBlank()) {
            sql.append(" AND action = ?");
            params.add(action);
        }
        if (targetType != null && !targetType.isBlank()) {
            sql.append(" AND target_type = ?");
            params.add(targetType);
        }
        if (targetId != null) {
            sql.append(" AND target_id = ?");
            params.add(targetId);
        }
        if (machineId != null) {
            sql.append(" AND machine_id = ?");
            params.add(machineId);
        }
        if (actorId != null) {
            sql.append(" AND actor_id = ?");
            params.add(actorId);
        }
        if (from != null) {
            sql.append(" AND occurred_at >= ?");
            params.add(Timestamp.from(from));
        }
        if (to != null) {
            sql.append(" AND occurred_at <= ?");
            params.add(Timestamp.from(to));
        }

        int safeLimit = Math.max(1, limit);
        sql.append(" ORDER BY occurred_at DESC, id DESC LIMIT ?");
        params.add(safeLimit);

        return jdbcTemplate.query(sql.toString(), ROW_MAPPER, params.toArray());
    }
}
