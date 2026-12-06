package vn.edu.uth.scentstation.domain.review.controller;

import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.review.dto.RefundRequest;
import vn.edu.uth.scentstation.domain.review.dto.RefundResponse;
import vn.edu.uth.scentstation.domain.review.dto.RefundWebhookRequest;
import vn.edu.uth.scentstation.domain.review.dto.SimulateRefundRequest;
import vn.edu.uth.scentstation.domain.review.service.RefundService;

import java.util.List;

@RestController
public class RefundController {

    private final RefundService refundService;

    public RefundController(RefundService refundService) {
        this.refundService = refundService;
    }

    @PostMapping("/api/orders/{id}/refunds")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER')")
    public RefundResponse requestRefund(
            @PathVariable("id") Long orderId,
            @Valid @RequestBody RefundRequest request
    ) {
        return refundService.requestRefund(orderId, request);
    }

    @GetMapping("/api/refunds")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','VIEWER')")
    public List<RefundResponse> listRefunds() {
        return refundService.listRefunds();
    }

    @GetMapping("/api/refunds/{id}")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER','VIEWER')")
    public RefundResponse getRefund(@PathVariable("id") Long id) {
        return refundService.getRefund(id);
    }

    @PostMapping("/api/refunds/{id}/retry")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER')")
    public RefundResponse retryRefund(@PathVariable("id") Long id) {
        return refundService.retryRefund(id);
    }

    @PostMapping("/api/refunds/webhook")
    public RefundResponse handleWebhook(@Valid @RequestBody RefundWebhookRequest request) {
        return refundService.applyWebhookOutcome(
                request.refundReference(),
                request.status(),
                request.providerReference(),
                request.resultCode()
        );
    }

    @PostMapping("/api/dev/refunds/{id}/simulate")
    @PreAuthorize("hasAnyRole('PLATFORM_SUPER_ADMIN','BRAND_ADMIN','OPERATIONS_MANAGER')")
    public RefundResponse simulateRefund(
            @PathVariable("id") Long id,
            @RequestBody(required = false) SimulateRefundRequest request
    ) {
        String outcome = request != null ? request.outcome() : "SUCCEEDED";
        String resultCode = request != null ? request.resultCode() : null;
        return refundService.simulateRefund(id, outcome, resultCode);
    }
}
