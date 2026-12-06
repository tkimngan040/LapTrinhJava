package vn.edu.uth.scentstation.domain.audit.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.domain.audit.dto.AuditLogFilterRequest;
import vn.edu.uth.scentstation.domain.audit.dto.AuditLogResponse;
import vn.edu.uth.scentstation.domain.audit.repository.AuditLogRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.util.List;

@Service
public class AuditQueryService {

    private static final int DEFAULT_LIMIT = 100;
    private static final int MAX_LIMIT = 500;

    private final AuditLogRepository auditLogRepository;

    public AuditQueryService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Transactional(readOnly = true)
    public List<AuditLogResponse> search(AuditLogFilterRequest filter) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (!user.isPlatformAdmin()) {
            throw ApiException.forbidden("Only Platform Super Administrators can query audit logs");
        }

        AuditLogFilterRequest safeFilter = filter != null
                ? filter
                : new AuditLogFilterRequest(null, null, null, null, null, null, null, null, null);

        if (safeFilter.from() != null && safeFilter.to() != null && safeFilter.from().isAfter(safeFilter.to())) {
            throw ApiException.badRequest("INVALID_TIME_RANGE", "'from' timestamp must not be after 'to' timestamp");
        }

        int limit = safeFilter.limit() == null
                ? DEFAULT_LIMIT
                : Math.max(1, Math.min(safeFilter.limit(), MAX_LIMIT));

        return auditLogRepository.search(
                        safeFilter.brandId(),
                        safeFilter.action(),
                        safeFilter.targetType(),
                        safeFilter.targetId(),
                        safeFilter.machineId(),
                        safeFilter.actorId(),
                        safeFilter.from(),
                        safeFilter.to(),
                        limit
                ).stream()
                .map(AuditLogResponse::from)
                .toList();
    }
}
