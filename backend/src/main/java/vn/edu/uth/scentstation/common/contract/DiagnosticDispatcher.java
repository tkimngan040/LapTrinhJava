package vn.edu.uth.scentstation.common.contract;

/**
 * Shared contract allowing Maintenance (Group 4) to trigger a signed
 * DIAGNOSTIC spray command via DispenseService (Group 3) after a repair.
 */
public interface DiagnosticDispatcher {

    Long issueDiagnosticSpray(Long slotId, Long operatorId);
}
