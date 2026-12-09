package vn.edu.uth.scentstation.domain.audit;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Component;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.audit.model.AuditLog;
import vn.edu.uth.scentstation.domain.audit.repository.AuditLogRepository;

import java.util.Map;

/**
 * Shared foundation implementation of {@link AuditWriter} (Group 0).
 * Every module calls {@code auditWriter.write(...)} inside its own transaction;
 * the row is appended to {@code audit_logs}, which a database trigger keeps
 * append-only. Nobody updates or deletes audit rows.
 */
@Component
public class JdbcAuditWriter implements AuditWriter {

    private final AuditLogRepository repository;
    private final ObjectMapper objectMapper;

    public JdbcAuditWriter(AuditLogRepository repository, ObjectMapper objectMapper) {
        this.repository = repository;
        this.objectMapper = objectMapper;
    }

    @Override
    public void write(AuditEntry e) {
        repository.append(new AuditLog(
                null,
                e.actorId(),
                e.actorIdentifier(),
                e.brandId(),
                e.action(),
                e.targetType(),
                e.targetId(),
                e.machineId(),
                null,
                e.source(),
                e.severity(),
                toJson(e.beforeValues()),
                toJson(e.afterValues()),
                e.reason()));
    }

    private String toJson(Map<String, Object> values) {
        if (values == null) {
            return null;
        }
        try {
            return objectMapper.writeValueAsString(values);
        } catch (JsonProcessingException ex) {
            throw new IllegalArgumentException("Audit values are not serialisable", ex);
        }
    }
}
