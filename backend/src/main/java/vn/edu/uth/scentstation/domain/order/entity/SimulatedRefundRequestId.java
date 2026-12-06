package vn.edu.uth.scentstation.domain.order.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.io.Serializable;
import java.util.Objects;

@Embeddable
public class SimulatedRefundRequestId implements Serializable {

    @Column(name = "refund_reference", nullable = false, length = 80)
    private String refundReference;

    @Column(name = "attempt", nullable = false)
    private Integer attempt;

    public SimulatedRefundRequestId() {
    }

    public SimulatedRefundRequestId(String refundReference, Integer attempt) {
        this.refundReference = refundReference;
        this.attempt = attempt;
    }

    public String getRefundReference() {
        return refundReference;
    }

    public void setRefundReference(String refundReference) {
        this.refundReference = refundReference;
    }

    public Integer getAttempt() {
        return attempt;
    }

    public void setAttempt(Integer attempt) {
        this.attempt = attempt;
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) {
            return true;
        }
        if (!(o instanceof SimulatedRefundRequestId that)) {
            return false;
        }
        return Objects.equals(refundReference, that.refundReference)
                && Objects.equals(attempt, that.attempt);
    }

    @Override
    public int hashCode() {
        return Objects.hash(refundReference, attempt);
    }
}
