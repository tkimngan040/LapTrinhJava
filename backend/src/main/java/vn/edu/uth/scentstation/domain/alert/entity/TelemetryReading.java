package vn.edu.uth.scentstation.domain.alert.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.Instant;

@Entity
@Table(name = "telemetry_readings")
public class TelemetryReading {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "reading_id")
    private Long readingId;

    @Column(name = "brand_id", nullable = false)
    private Long brandId;

    @Column(name = "machine_id", nullable = false)
    private Long machineId;

    @Column(name = "slot_id")
    private Long slotId;

    @Column(name = "reading_reference", nullable = false, length = 255)
    private String readingReference;

    @Column(name = "weight_g", precision = 12, scale = 3)
    private BigDecimal weightG;

    @Column(name = "estimated_remaining", precision = 12, scale = 3)
    private BigDecimal estimatedRemaining;

    @Column(name = "door_open")
    private Boolean doorOpen;

    @Column(name = "leak_detected")
    private Boolean leakDetected;

    @Column(name = "actuator_state", length = 50)
    private String actuatorState;

    @Column(name = "power_status", length = 50)
    private String powerStatus;

    @Column(name = "occurred_at", nullable = false)
    private Instant occurredAt;

    @Column(name = "received_at", nullable = false)
    private Instant receivedAt;

    public TelemetryReading() {
    }

    public Long getReadingId() {
        return readingId;
    }

    public void setReadingId(Long readingId) {
        this.readingId = readingId;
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

    public Long getSlotId() {
        return slotId;
    }

    public void setSlotId(Long slotId) {
        this.slotId = slotId;
    }

    public String getReadingReference() {
        return readingReference;
    }

    public void setReadingReference(String readingReference) {
        this.readingReference = readingReference;
    }

    public BigDecimal getWeightG() {
        return weightG;
    }

    public void setWeightG(BigDecimal weightG) {
        this.weightG = weightG;
    }

    public BigDecimal getEstimatedRemaining() {
        return estimatedRemaining;
    }

    public void setEstimatedRemaining(BigDecimal estimatedRemaining) {
        this.estimatedRemaining = estimatedRemaining;
    }

    public Boolean getDoorOpen() {
        return doorOpen;
    }

    public void setDoorOpen(Boolean doorOpen) {
        this.doorOpen = doorOpen;
    }

    public Boolean getLeakDetected() {
        return leakDetected;
    }

    public void setLeakDetected(Boolean leakDetected) {
        this.leakDetected = leakDetected;
    }

    public String getActuatorState() {
        return actuatorState;
    }

    public void setActuatorState(String actuatorState) {
        this.actuatorState = actuatorState;
    }

    public String getPowerStatus() {
        return powerStatus;
    }

    public void setPowerStatus(String powerStatus) {
        this.powerStatus = powerStatus;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }

    public void setOccurredAt(Instant occurredAt) {
        this.occurredAt = occurredAt;
    }

    public Instant getReceivedAt() {
        return receivedAt;
    }

    public void setReceivedAt(Instant receivedAt) {
        this.receivedAt = receivedAt;
    }
}
