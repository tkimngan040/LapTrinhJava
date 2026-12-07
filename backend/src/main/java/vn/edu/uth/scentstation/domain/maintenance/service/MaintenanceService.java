package vn.edu.uth.scentstation.domain.maintenance.service;

import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.common.contract.DiagnosticDispatcher;
import vn.edu.uth.scentstation.domain.alert.entity.Alert;
import vn.edu.uth.scentstation.domain.alert.repository.AlertRepository;
import vn.edu.uth.scentstation.domain.catalog.entity.Machine;
import vn.edu.uth.scentstation.domain.catalog.entity.MachineSlot;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineRepository;
import vn.edu.uth.scentstation.domain.catalog.repository.MachineSlotRepository;
import vn.edu.uth.scentstation.domain.maintenance.dto.CreateTicketRequest;
import vn.edu.uth.scentstation.domain.maintenance.dto.TaskResponse;
import vn.edu.uth.scentstation.domain.maintenance.dto.TicketResponse;
import vn.edu.uth.scentstation.domain.maintenance.dto.UpdateTicketStatusRequest;
import vn.edu.uth.scentstation.domain.maintenance.entity.MaintenanceTask;
import vn.edu.uth.scentstation.domain.maintenance.entity.MaintenanceTicket;
import vn.edu.uth.scentstation.domain.maintenance.repository.MaintenanceTaskRepository;
import vn.edu.uth.scentstation.domain.maintenance.repository.MaintenanceTicketRepository;
import vn.edu.uth.scentstation.domain.order.entity.DispenseCommand;
import vn.edu.uth.scentstation.domain.order.repository.DispenseCommandRepository;
import vn.edu.uth.scentstation.domain.user.entity.User;
import vn.edu.uth.scentstation.domain.user.repository.UserRepository;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

@Service
public class MaintenanceService {

    public static final String STATUS_OPEN = "OPEN";
    public static final String STATUS_ASSIGNED = "ASSIGNED";
    public static final String STATUS_IN_PROGRESS = "IN_PROGRESS";
    public static final String STATUS_REPAIRED = "REPAIRED";
    public static final String STATUS_TESTING = "TESTING";
    public static final String STATUS_CLOSED = "CLOSED";

    private static final Set<String> VALID_PRIORITIES = Set.of("LOW", "NORMAL", "HIGH", "CRITICAL");
    private static final Set<String> VALID_SEVERITIES = Set.of("INFO", "WARNING", "CRITICAL");
    private static final Set<String> VALID_STATUSES = Set.of(
            STATUS_OPEN, STATUS_ASSIGNED, STATUS_IN_PROGRESS, STATUS_REPAIRED, STATUS_TESTING, STATUS_CLOSED
    );
    private static final Set<String> FAILED_COMMAND_STATUSES = Set.of("FAILED", "REJECTED", "TIMED_OUT");

    private static final List<String> DEFAULT_CHECKLIST = List.of(
            "Inspect hardware and connections",
            "Perform repair or component replacement",
            "Verify post-repair diagnostic spray"
    );

    private final MaintenanceTicketRepository ticketRepository;
    private final MaintenanceTaskRepository taskRepository;
    private final MachineRepository machineRepository;
    private final MachineSlotRepository machineSlotRepository;
    private final AlertRepository alertRepository;
    private final DispenseCommandRepository dispenseCommandRepository;
    private final UserRepository userRepository;
    private final ObjectProvider<DiagnosticDispatcher> diagnosticDispatcherProvider;
    private final AuditWriter auditWriter;
    private final Clock clock;

    public MaintenanceService(
            MaintenanceTicketRepository ticketRepository,
            MaintenanceTaskRepository taskRepository,
            MachineRepository machineRepository,
            MachineSlotRepository machineSlotRepository,
            AlertRepository alertRepository,
            DispenseCommandRepository dispenseCommandRepository,
            UserRepository userRepository,
            ObjectProvider<DiagnosticDispatcher> diagnosticDispatcherProvider,
            AuditWriter auditWriter,
            Clock clock
    ) {
        this.ticketRepository = ticketRepository;
        this.taskRepository = taskRepository;
        this.machineRepository = machineRepository;
        this.machineSlotRepository = machineSlotRepository;
        this.alertRepository = alertRepository;
        this.dispenseCommandRepository = dispenseCommandRepository;
        this.userRepository = userRepository;
        this.diagnosticDispatcherProvider = diagnosticDispatcherProvider;
        this.auditWriter = auditWriter;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<TicketResponse> listTickets(String status, Long machineId, Long assignedTo) {
        AuthenticatedUser user = TenantContext.requireUser();
        List<MaintenanceTicket> tickets = user.isPlatformAdmin()
                ? ticketRepository.findAllByOrderByCreatedAtDesc()
                : ticketRepository.findByBrandIdOrderByCreatedAtDesc(user.brandId());

        return tickets.stream()
                .filter(t -> status == null || status.isBlank() || status.equalsIgnoreCase(t.getStatus()))
                .filter(t -> machineId == null || Objects.equals(machineId, t.getMachineId()))
                .filter(t -> assignedTo == null || Objects.equals(assignedTo, t.getAssignedTo()))
                .map(TicketResponse::from)
                .toList();
    }

    @Transactional(readOnly = true)
    public TicketResponse getTicket(Long ticketId) {
        AuthenticatedUser user = TenantContext.requireUser();
        return TicketResponse.from(loadTicketForTenant(ticketId, user));
    }

    @Transactional
    public TicketResponse createTicket(CreateTicketRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        Machine machine = machineRepository.findById(request.machineId())
                .orElseThrow(() -> ApiException.notFound("MACHINE_NOT_FOUND",
                        "Machine not found: " + request.machineId()));
        if (!user.isPlatformAdmin() && !Objects.equals(machine.getBrandId(), user.brandId())) {
            throw ApiException.forbidden("Machine does not belong to your brand");
        }

        String priority = normalizeOption(request.priority(), VALID_PRIORITIES, "NORMAL", "priority");
        String severity = normalizeOption(request.severity(), VALID_SEVERITIES, "WARNING", "severity");

        Long assignedTo = request.assignedTo();
        if (assignedTo != null) {
            validateAssignee(assignedTo, machine.getBrandId(), user);
        }

        Alert linkedAlert = null;
        if (request.alertId() != null) {
            linkedAlert = alertRepository.findById(request.alertId())
                    .orElseThrow(() -> ApiException.notFound("ALERT_NOT_FOUND",
                            "Alert not found: " + request.alertId()));
            if (!Objects.equals(linkedAlert.getBrandId(), machine.getBrandId())) {
                throw ApiException.forbidden("Alert does not belong to the machine's brand");
            }
        }

        Instant now = Instant.now(clock);
        MaintenanceTicket ticket = new MaintenanceTicket();
        ticket.setBrandId(machine.getBrandId());
        ticket.setMachineId(machine.getMachineId());
        ticket.setAlertId(request.alertId());
        ticket.setAssignedTo(assignedTo);
        ticket.setCategory(request.category() != null && !request.category().isBlank()
                ? request.category().trim() : "GENERAL");
        ticket.setPriority(priority);
        ticket.setSeverity(severity);
        ticket.setStatus(assignedTo != null ? STATUS_ASSIGNED : STATUS_OPEN);
        ticket.setTitle(request.title().trim());
        ticket.setDescription(request.description());
        ticket.setCreatedBy(user.userId());
        ticket.setCreatedAt(now);
        ticket.setDueAt(request.dueAt());
        ticket.setPreviousOperatingStatus(
                machine.getOperatingStatus() != null && !"MAINTENANCE".equals(machine.getOperatingStatus())
                        ? machine.getOperatingStatus()
                        : "ACTIVE"
        );
        if ("CRITICAL".equals(severity) || "CRITICAL".equals(priority)
                || (linkedAlert != null && "CRITICAL".equals(linkedAlert.getSeverity()))) {
            machine.setOperatingStatus("MAINTENANCE");
            machineRepository.save(machine);
        }
        MaintenanceTicket saved = ticketRepository.save(ticket);

        if (linkedAlert != null) {
            linkedAlert.setMaintenanceTicketId(saved.getTicketId());
            alertRepository.save(linkedAlert);
        }

        List<String> taskNames = (request.tasks() != null && !request.tasks().isEmpty())
                ? request.tasks().stream().filter(s -> s != null && !s.isBlank()).map(String::trim).toList()
                : DEFAULT_CHECKLIST;
        int order = 1;
        for (String name : taskNames) {
            MaintenanceTask task = new MaintenanceTask();
            task.setBrandId(saved.getBrandId());
            task.setTicketId(saved.getTicketId());
            task.setAssignedUserId(assignedTo);
            task.setSortOrder(order++);
            task.setTaskName(name);
            task.setStatus("PENDING");
            taskRepository.save(task);
        }

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "MAINTENANCE_TICKET_CREATED",
                "MAINTENANCE_TICKET",
                saved.getTicketId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                snapshot(saved),
                saved.getTitle()
        ));
        return TicketResponse.from(saved);
    }

    @Transactional
    public TicketResponse assignTicket(Long ticketId, Long assignedTo) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (assignedTo == null) {
            throw ApiException.badRequest("assignedTo is required");
        }
        MaintenanceTicket ticket = loadTicketForTenant(ticketId, user);
        if (STATUS_CLOSED.equals(ticket.getStatus())) {
            throw ApiException.conflict("TICKET_CLOSED", "Cannot assign a closed maintenance ticket");
        }
        validateAssignee(assignedTo, ticket.getBrandId(), user);

        Map<String, Object> before = snapshot(ticket);
        ticket.setAssignedTo(assignedTo);
        if (STATUS_OPEN.equals(ticket.getStatus())) {
            ticket.setStatus(STATUS_ASSIGNED);
        }
        MaintenanceTicket saved = ticketRepository.save(ticket);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "MAINTENANCE_TICKET_ASSIGNED",
                "MAINTENANCE_TICKET",
                saved.getTicketId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                "Assigned to user " + assignedTo
        ));
        return TicketResponse.from(saved);
    }

    @Transactional
    public TicketResponse startTicket(Long ticketId) {
        AuthenticatedUser user = TenantContext.requireUser();
        MaintenanceTicket ticket = loadTicketForTenant(ticketId, user);
        if (STATUS_CLOSED.equals(ticket.getStatus())) {
            throw ApiException.conflict("TICKET_CLOSED", "Cannot start a closed maintenance ticket");
        }
        if (!STATUS_OPEN.equals(ticket.getStatus()) && !STATUS_ASSIGNED.equals(ticket.getStatus())) {
            throw ApiException.conflict("INVALID_TICKET_TRANSITION",
                    "Ticket must be OPEN or ASSIGNED to start (current: " + ticket.getStatus() + ")");
        }

        Map<String, Object> before = snapshot(ticket);
        Instant now = Instant.now(clock);
        if (ticket.getAssignedTo() == null) {
            ticket.setAssignedTo(user.userId());
        }
        ticket.setStatus(STATUS_IN_PROGRESS);
        ticket.setStartedAt(now);

        machineRepository.findById(ticket.getMachineId()).ifPresent(machine -> {
            if (!"MAINTENANCE".equals(machine.getOperatingStatus())) {
                ticket.setPreviousOperatingStatus(machine.getOperatingStatus());
                machine.setOperatingStatus("MAINTENANCE");
                machineRepository.save(machine);
            }
        });

        MaintenanceTicket saved = ticketRepository.save(ticket);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "MAINTENANCE_TICKET_STARTED",
                "MAINTENANCE_TICKET",
                saved.getTicketId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                "Maintenance started"
        ));
        return TicketResponse.from(saved);
    }

    @Transactional
    public TicketResponse recordRepair(Long ticketId, UpdateTicketStatusRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        MaintenanceTicket ticket = loadTicketForTenant(ticketId, user);
        if (STATUS_CLOSED.equals(ticket.getStatus())) {
            throw ApiException.conflict("TICKET_CLOSED", "Cannot record repair on a closed ticket");
        }
        if (STATUS_OPEN.equals(ticket.getStatus()) || STATUS_ASSIGNED.equals(ticket.getStatus())) {
            throw ApiException.conflict("TICKET_NOT_STARTED",
                    "Start the maintenance ticket before recording repair notes");
        }

        String repairResult = request != null && request.repairResult() != null && !request.repairResult().isBlank()
                ? request.repairResult().trim()
                : (request != null && request.note() != null && !request.note().isBlank() ? request.note().trim() : null);
        if (repairResult == null) {
            throw ApiException.badRequest("REPAIR_NOTES_REQUIRED",
                    "repairResult is required when recording a repair");
        }

        Map<String, Object> before = snapshot(ticket);
        Instant now = Instant.now(clock);
        ticket.setRepairResult(repairResult);
        if (request.correctiveAction() != null && !request.correctiveAction().isBlank()) {
            ticket.setCorrectiveAction(request.correctiveAction().trim());
        }
        ticket.setRepairedAt(now);
        ticket.setRepairedBy(user.userId());
        ticket.setStatus(STATUS_REPAIRED);
        MaintenanceTicket saved = ticketRepository.save(ticket);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "MAINTENANCE_REPAIR_RECORDED",
                "MAINTENANCE_TICKET",
                saved.getTicketId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                repairResult
        ));
        return TicketResponse.from(saved);
    }

    @Transactional
    public TicketResponse triggerDiagnosticTest(Long ticketId, Long slotId) {
        AuthenticatedUser user = TenantContext.requireUser();
        MaintenanceTicket ticket = loadTicketForTenant(ticketId, user);
        if (STATUS_CLOSED.equals(ticket.getStatus())) {
            throw ApiException.conflict("TICKET_CLOSED", "Cannot run diagnostic test on a closed ticket");
        }
        if (STATUS_OPEN.equals(ticket.getStatus()) || STATUS_ASSIGNED.equals(ticket.getStatus())) {
            throw ApiException.conflict("TICKET_NOT_STARTED",
                    "Start the maintenance ticket before running a diagnostic test");
        }
        if (ticket.getRepairResult() == null || ticket.getRepairResult().isBlank()
                || ticket.getRepairedAt() == null) {
            throw ApiException.conflict("REPAIR_NOT_RECORDED",
                    "Record a repair result before running a diagnostic test");
        }

        DiagnosticDispatcher dispatcher = diagnosticDispatcherProvider.getIfAvailable();
        if (dispatcher == null) {
            throw ApiException.conflict("DIAGNOSTIC_DISPATCHER_UNAVAILABLE",
                    "Diagnostic spray dispatcher is not available in this environment");
        }

        Long targetSlotId = slotId;
        if (targetSlotId == null) {
            List<MachineSlot> slots = machineSlotRepository.findByMachineIdOrderBySlotNumberAsc(ticket.getMachineId());
            if (slots.isEmpty()) {
                throw ApiException.conflict("NO_SLOTS_FOUND",
                        "Machine " + ticket.getMachineId() + " has no slots for diagnostic spray");
            }
            targetSlotId = slots.get(0).getSlotId();
        } else {
            MachineSlot slot = machineSlotRepository.findById(targetSlotId)
                    .orElseThrow(() -> ApiException.notFound("SLOT_NOT_FOUND", "Slot not found: " + slotId));
            if (!Objects.equals(slot.getMachineId(), ticket.getMachineId())) {
                throw ApiException.badRequest("Slot " + slotId + " does not belong to machine " + ticket.getMachineId());
            }
        }

        Map<String, Object> before = snapshot(ticket);
        Long commandId = dispatcher.issueDiagnosticSpray(targetSlotId, user.userId());
        ticket.setTestCommandId(commandId);
        ticket.setStatus(STATUS_TESTING);
        MaintenanceTicket saved = ticketRepository.save(ticket);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "MAINTENANCE_DIAGNOSTIC_TEST_TRIGGERED",
                "MAINTENANCE_TICKET",
                saved.getTicketId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                "Diagnostic command #" + commandId + " issued on slot " + targetSlotId
        ));
        return TicketResponse.from(saved);
    }

    @Transactional
    public TicketResponse closeTicket(Long ticketId, String note) {
        AuthenticatedUser user = TenantContext.requireUser();
        MaintenanceTicket ticket = loadTicketForTenant(ticketId, user);
        if (STATUS_CLOSED.equals(ticket.getStatus())) {
            throw ApiException.conflict("TICKET_ALREADY_CLOSED", "Maintenance ticket is already closed");
        }
        if (ticket.getRepairResult() == null || ticket.getRepairResult().isBlank()) {
            throw ApiException.conflict("REPAIR_NOTES_REQUIRED",
                    "Repair notes must be recorded before closing a maintenance ticket");
        }

        if (ticket.getTestCommandId() == null) {
            throw ApiException.conflict("DIAGNOSTIC_TEST_REQUIRED",
                    "A device-confirmed diagnostic test is required before closing the ticket");
        }
        DispenseCommand command = dispenseCommandRepository.findById(ticket.getTestCommandId())
                .orElseThrow(() -> ApiException.conflict("DIAGNOSTIC_TEST_NOT_FOUND",
                        "Diagnostic test command #" + ticket.getTestCommandId() + " was not found"));
        if (FAILED_COMMAND_STATUSES.contains(command.getStatus())) {
            throw ApiException.conflict("DIAGNOSTIC_TEST_FAILED",
                    "Cannot close ticket because diagnostic test command #" + ticket.getTestCommandId()
                            + " ended with status " + command.getStatus());
        }
        if (!"DIAGNOSTIC".equalsIgnoreCase(command.getPurpose())
                || !"SUCCEEDED".equalsIgnoreCase(command.getStatus())
                || !Boolean.TRUE.equals(command.getInventoryApplied())
                || command.getIssuedAt() == null
                || command.getCompletedAt() == null
                || ticket.getRepairedAt() == null
                || !command.getIssuedAt().isAfter(ticket.getRepairedAt())
                || !command.getCompletedAt().isAfter(ticket.getRepairedAt())) {
            throw ApiException.conflict("DIAGNOSTIC_TEST_NOT_PASSED",
                    "The diagnostic must succeed and apply inventory after the latest repair record");
        }

        Map<String, Object> before = snapshot(ticket);
        Instant now = Instant.now(clock);
        ticket.setStatus(STATUS_CLOSED);
        ticket.setClosedAt(now);
        ticket.setCompletedAt(now);
        ticket.setClosedBy(user.userId());
        MaintenanceTicket saved = ticketRepository.save(ticket);

        machineRepository.findById(ticket.getMachineId()).ifPresent(machine -> {
            List<MaintenanceTicket> otherActive = ticketRepository
                    .findByMachineIdAndStatusNot(ticket.getMachineId(), STATUS_CLOSED).stream()
                    .filter(t -> !Objects.equals(t.getTicketId(), saved.getTicketId()))
                    .toList();
            if (otherActive.isEmpty() && "MAINTENANCE".equals(machine.getOperatingStatus())) {
                String restored = saved.getPreviousOperatingStatus() != null
                        ? saved.getPreviousOperatingStatus()
                        : "ACTIVE";
                machine.setOperatingStatus(restored);
                machineRepository.save(machine);
            }
        });

        if (saved.getAlertId() != null) {
            alertRepository.findById(saved.getAlertId()).ifPresent(alert -> {
                if (!"RESOLVED".equals(alert.getStatus())) {
                    alert.setStatus("RESOLVED");
                    alert.setResolvedAt(now);
                    alert.setResolvedBy(user.userId());
                    alert.setConditionActive(false);
                    alert.setResolution("Resolved via maintenance ticket #" + saved.getTicketId());
                    alertRepository.save(alert);
                }
            });
        }

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                saved.getBrandId(),
                "MAINTENANCE_TICKET_CLOSED",
                "MAINTENANCE_TICKET",
                saved.getTicketId(),
                saved.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                before,
                snapshot(saved),
                note != null && !note.isBlank() ? note.trim() : saved.getRepairResult()
        ));
        return TicketResponse.from(saved);
    }

    @Transactional
    public TicketResponse updateStatus(Long ticketId, UpdateTicketStatusRequest request) {
        if (request == null || request.status() == null || request.status().isBlank()) {
            throw ApiException.badRequest("status is required");
        }
        String targetStatus = request.status().trim().toUpperCase(Locale.ROOT);
        if (!VALID_STATUSES.contains(targetStatus)) {
            throw ApiException.badRequest("INVALID_STATUS", "Unsupported ticket status: " + targetStatus);
        }

        return switch (targetStatus) {
            case STATUS_ASSIGNED -> assignTicket(ticketId, request.assignedTo());
            case STATUS_IN_PROGRESS -> startTicket(ticketId);
            case STATUS_REPAIRED -> recordRepair(ticketId, request);
            case STATUS_TESTING -> triggerDiagnosticTest(ticketId, request.slotId());
            case STATUS_CLOSED -> closeTicket(ticketId, request.note());
            default -> {
                AuthenticatedUser user = TenantContext.requireUser();
                MaintenanceTicket ticket = loadTicketForTenant(ticketId, user);
                if (STATUS_CLOSED.equals(ticket.getStatus())) {
                    throw ApiException.conflict("TICKET_CLOSED", "Cannot reopen a closed ticket via status update");
                }
                Map<String, Object> before = snapshot(ticket);
                ticket.setStatus(targetStatus);
                MaintenanceTicket saved = ticketRepository.save(ticket);
                auditWriter.write(new AuditEntry(
                        user.userId(),
                        user.email(),
                        saved.getBrandId(),
                        "MAINTENANCE_TICKET_STATUS_UPDATED",
                        "MAINTENANCE_TICKET",
                        saved.getTicketId(),
                        saved.getMachineId(),
                        "API",
                        AuditEntry.SEVERITY_INFO,
                        before,
                        snapshot(saved),
                        request.note()
                ));
                yield TicketResponse.from(saved);
            }
        };
    }

    @Transactional(readOnly = true)
    public List<TaskResponse> listTasks(Long ticketId) {
        AuthenticatedUser user = TenantContext.requireUser();
        loadTicketForTenant(ticketId, user);
        return taskRepository.findByTicketIdOrderBySortOrderAsc(ticketId).stream()
                .map(TaskResponse::from)
                .toList();
    }

    @Transactional
    public TaskResponse updateTaskStatus(Long ticketId, Long taskId, String status, String taskResult) {
        AuthenticatedUser user = TenantContext.requireUser();
        loadTicketForTenant(ticketId, user);
        MaintenanceTask task = taskRepository.findById(taskId)
                .orElseThrow(() -> ApiException.notFound("TASK_NOT_FOUND", "Maintenance task not found: " + taskId));
        if (!Objects.equals(task.getTicketId(), ticketId)) {
            throw ApiException.badRequest("Task does not belong to ticket " + ticketId);
        }

        String normalized = (status != null && !status.isBlank())
                ? status.trim().toUpperCase(Locale.ROOT)
                : "COMPLETED";
        task.setStatus(normalized);
        if (taskResult != null) {
            task.setTaskResult(taskResult);
        }
        if ("COMPLETED".equals(normalized) || "DONE".equals(normalized)) {
            task.setCompletedAt(Instant.now(clock));
        } else {
            task.setCompletedAt(null);
        }
        return TaskResponse.from(taskRepository.save(task));
    }

    private MaintenanceTicket loadTicketForTenant(Long ticketId, AuthenticatedUser user) {
        MaintenanceTicket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> ApiException.notFound("TICKET_NOT_FOUND",
                        "Maintenance ticket not found: " + ticketId));
        if (!user.isPlatformAdmin() && !Objects.equals(ticket.getBrandId(), user.brandId())) {
            throw ApiException.forbidden("Access denied for maintenance ticket " + ticketId);
        }
        return ticket;
    }

    private void validateAssignee(Long assigneeId, Long brandId, AuthenticatedUser actor) {
        User assignee = userRepository.findById(assigneeId)
                .orElseThrow(() -> ApiException.notFound("USER_NOT_FOUND", "User not found: " + assigneeId));
        if (!actor.isPlatformAdmin() && assignee.getBrandId() != null
                && !Objects.equals(assignee.getBrandId(), brandId)) {
            throw ApiException.forbidden("Assignee does not belong to the ticket's brand");
        }
    }

    private static String normalizeOption(String raw, Set<String> allowed, String defaultValue, String field) {
        if (raw == null || raw.isBlank()) {
            return defaultValue;
        }
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        if (!allowed.contains(upper)) {
            throw ApiException.badRequest("INVALID_" + field.toUpperCase(Locale.ROOT),
                    "Unsupported " + field + ": " + raw);
        }
        return upper;
    }

    private static Map<String, Object> snapshot(MaintenanceTicket ticket) {
        Map<String, Object> map = new LinkedHashMap<>();
        map.put("status", ticket.getStatus());
        map.put("priority", ticket.getPriority());
        map.put("severity", ticket.getSeverity());
        map.put("assignedTo", ticket.getAssignedTo());
        map.put("testCommandId", ticket.getTestCommandId());
        return map;
    }
}
