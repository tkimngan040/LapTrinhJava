package vn.edu.uth.scentstation.common.audit;

/**
 * Shared contract for appending immutable audit log records across all modules.
 */
public interface AuditWriter {

    void write(AuditEntry entry);
}
