package vn.edu.uth.scentstation.domain.audit.controller;

import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.audit.dto.AuditLogFilterRequest;
import vn.edu.uth.scentstation.domain.audit.dto.AuditLogResponse;
import vn.edu.uth.scentstation.domain.audit.service.AuditQueryService;

import java.time.Instant;
import java.util.List;

@RestController
@RequestMapping("/api/audit-logs")
@PreAuthorize("hasRole('PLATFORM_SUPER_ADMIN')")
public class AuditController {

    private final AuditQueryService auditQueryService;

    public AuditController(AuditQueryService auditQueryService) {
        this.auditQueryService = auditQueryService;
    }

    @GetMapping
    public List<AuditLogResponse> search(
            @RequestParam(name = "brandId", required = false) Long brandId,
            @RequestParam(name = "action", required = false) String action,
            @RequestParam(name = "targetType", required = false) String targetType,
            @RequestParam(name = "targetId", required = false) Long targetId,
            @RequestParam(name = "machineId", required = false) Long machineId,
            @RequestParam(name = "actorId", required = false) Long actorId,
            @RequestParam(name = "from", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant from,
            @RequestParam(name = "to", required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE_TIME) Instant to,
            @RequestParam(name = "limit", required = false) Integer limit
    ) {
        AuditLogFilterRequest filter = new AuditLogFilterRequest(
                brandId,
                action,
                targetType,
                targetId,
                machineId,
                actorId,
                from,
                to,
                limit
        );
        return auditQueryService.search(filter);
    }
}
