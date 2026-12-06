package vn.edu.uth.scentstation.domain.maintenance.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "maintenance_tickets")
public class MaintenanceTicket {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "ticket_id")
    private Long ticketId;

    @Column(name = "brand_id", nullable = false)
    private Long brandId;

    @Column(name = "machine_id", nullable = false)
    private Long machineId;

    @Column(name = "alert_id")
    private Long alertId;

    @Column(name = "assigned_to")
    private Long assignedTo;

    @Column(name = "category", length = 100)
    private String category;

    @Column(name = "priority", nullable = false, length = 30)
    private String priority = "NORMAL";

    @Column(name = "status", nullable = false, length = 30)
    private String status = "OPEN";

    @Column(name = "description", columnDefinition = "text")
    private String description;

    @Column(name = "corrective_action", columnDefinition = "text")
    private String correctiveAction;

    @Column(name = "created_at", nullable = false)
    private Instant createdAt;

    @Column(name = "due_at")
    private Instant dueAt;

    @Column(name = "completed_at")
    private Instant completedAt;

    @Column(name = "title", nullable = false, length = 160)
    private String title;

    @Column(name = "severity", nullable = false, length = 20)
    private String severity = "WARNING";

    @Column(name = "created_by")
    private Long createdBy;

    @Column(name = "started_at")
    private Instant startedAt;

    @Column(name = "repair_result", length = 1000)
    private String repairResult;

    @Column(name = "repaired_at")
    private Instant repairedAt;

    @Column(name = "repaired_by")
    private Long repairedBy;

    @Column(name = "test_command_id")
    private Long testCommandId;

    @Column(name = "closed_at")
    private Instant closedAt;

    @Column(name = "closed_by")
    private Long closedBy;

    @Column(name = "previous_operating_status", nullable = false, length = 20)
    private String previousOperatingStatus = "ACTIVE";

    public MaintenanceTicket() {
    }

    public Long getTicketId() {
        return ticketId;
    }

    public void setTicketId(Long ticketId) {
        this.ticketId = ticketId;
    }

    public Long getBrandId() {
        return brandId;
    }

    public void setBrandId(Long brandId) {
        this.brandId = brandId;
    }

    public Long getMachineId() {
        return machineId;
    }

    public void setMachineId(Long machineId) {
        this.machineId = machineId;
    }

    public Long getAlertId() {
        return alertId;
    }

    public void setAlertId(Long alertId) {
        this.alertId = alertId;
    }

    public Long getAssignedTo() {
        return assignedTo;
    }

    public void setAssignedTo(Long assignedTo) {
        this.assignedTo = assignedTo;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public String getPriority() {
        return priority;
    }

    public void setPriority(String priority) {
        this.priority = priority;
    }

    public String getStatus() {
        return status;
    }

    public void setStatus(String status) {
        this.status = status;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getCorrectiveAction() {
        return correctiveAction;
    }

    public void setCorrectiveAction(String correctiveAction) {
        this.correctiveAction = correctiveAction;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Instant getDueAt() {
        return dueAt;
    }

    public void setDueAt(Instant dueAt) {
        this.dueAt = dueAt;
    }

    public Instant getCompletedAt() {
        return completedAt;
    }

    public void setCompletedAt(Instant completedAt) {
        this.completedAt = completedAt;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getSeverity() {
        return severity;
    }

    public void setSeverity(String severity) {
        this.severity = severity;
    }

    public Long getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(Long createdBy) {
        this.createdBy = createdBy;
    }

    public Instant getStartedAt() {
        return startedAt;
    }

    public void setStartedAt(Instant startedAt) {
        this.startedAt = startedAt;
    }

    public String getRepairResult() {
        return repairResult;
    }

    public void setRepairResult(String repairResult) {
        this.repairResult = repairResult;
    }

    public Instant getRepairedAt() {
        return repairedAt;
    }

    public void setRepairedAt(Instant repairedAt) {
        this.repairedAt = repairedAt;
    }

    public Long getRepairedBy() {
        return repairedBy;
    }

    public void setRepairedBy(Long repairedBy) {
        this.repairedBy = repairedBy;
    }

    public Long getTestCommandId() {
        return testCommandId;
    }

    public void setTestCommandId(Long testCommandId) {
        this.testCommandId = testCommandId;
    }

    public Instant getClosedAt() {
        return closedAt;
    }

    public void setClosedAt(Instant closedAt) {
        this.closedAt = closedAt;
    }

    public Long getClosedBy() {
        return closedBy;
    }

    public void setClosedBy(Long closedBy) {
        this.closedBy = closedBy;
    }

    public String getPreviousOperatingStatus() {
        return previousOperatingStatus;
    }

    public void setPreviousOperatingStatus(String previousOperatingStatus) {
        this.previousOperatingStatus = previousOperatingStatus;
    }
}
