package vn.edu.uth.scentstation.domain.review.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.order.entity.CustomerOrder;
import vn.edu.uth.scentstation.domain.order.entity.Payment;
import vn.edu.uth.scentstation.domain.order.entity.Refund;
import vn.edu.uth.scentstation.domain.order.entity.RefundDispatch;
import vn.edu.uth.scentstation.domain.order.entity.SimulatedRefundRequest;
import vn.edu.uth.scentstation.domain.order.entity.SimulatedRefundRequestId;
import vn.edu.uth.scentstation.domain.order.repository.CustomerOrderRepository;
import vn.edu.uth.scentstation.domain.order.repository.PaymentRepository;
import vn.edu.uth.scentstation.domain.order.repository.RefundDispatchRepository;
import vn.edu.uth.scentstation.domain.order.repository.RefundRepository;
import vn.edu.uth.scentstation.domain.order.repository.SimulatedRefundRequestRepository;
import vn.edu.uth.scentstation.domain.review.dto.RefundDispatchResponse;
import vn.edu.uth.scentstation.domain.review.dto.RefundRequest;
import vn.edu.uth.scentstation.domain.review.dto.RefundResponse;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.UUID;

@Service
public class RefundService {

    private static final String ORDER_STATUS_FAILED = "FAILED";
    private static final String ORDER_STATUS_REFUNDED = "REFUNDED";
    private static final String PAYMENT_STATUS_SUCCEEDED = "SUCCEEDED";
    private static final String PAYMENT_STATUS_REFUNDED = "REFUNDED";
    private static final String REFUND_STATUS_PENDING = "PENDING";
    private static final String REFUND_STATUS_SUCCEEDED = "SUCCEEDED";
    private static final String REFUND_STATUS_FAILED = "FAILED";
    private static final String DISPATCH_STATUS_PENDING = "PENDING";
    private static final String DISPATCH_STATUS_DELIVERED = "DELIVERED";
    private static final String DEFAULT_PROVIDER = "DEV_SIMULATOR";

    private final CustomerOrderRepository orderRepository;
    private final PaymentRepository paymentRepository;
    private final RefundRepository refundRepository;
    private final RefundDispatchRepository refundDispatchRepository;
    private final SimulatedRefundRequestRepository simulatedRefundRequestRepository;
    private final AuditWriter auditWriter;
    private final Clock clock;

    public RefundService(
            CustomerOrderRepository orderRepository,
            PaymentRepository paymentRepository,
            RefundRepository refundRepository,
            RefundDispatchRepository refundDispatchRepository,
            SimulatedRefundRequestRepository simulatedRefundRequestRepository,
            AuditWriter auditWriter,
            Clock clock
    ) {
        this.orderRepository = orderRepository;
        this.paymentRepository = paymentRepository;
        this.refundRepository = refundRepository;
        this.refundDispatchRepository = refundDispatchRepository;
        this.simulatedRefundRequestRepository = simulatedRefundRequestRepository;
        this.auditWriter = auditWriter;
        this.clock = clock;
    }

    @Transactional
    public RefundResponse requestRefund(Long orderId, RefundRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (request == null) {
            throw ApiException.badRequest("Refund request body is required");
        }
        String reason = request.reason() == null ? "" : request.reason().trim();
        if (reason.isEmpty()) {
            throw ApiException.badRequest("REASON_REQUIRED", "reason must not be blank");
        }

        CustomerOrder order = orderRepository.findById(orderId)
                .orElseThrow(() -> ApiException.notFound("Order not found: " + orderId));

        assertTenantAccess(user, order.getBrandId());

        String requestKey = (request.requestKey() != null && !request.requestKey().isBlank())
                ? request.requestKey().trim()
                : "REFUND-ORDER-" + orderId;

        Optional<Refund> existingByKey = refundRepository.findByBrandIdAndRequestKey(order.getBrandId(), requestKey);
        if (existingByKey.isPresent()) {
            Refund existing = existingByKey.get();
            if (Objects.equals(existing.getOrderId(), orderId)) {
                return toResponse(existing);
            }
            throw ApiException.conflict(
                    "IDEMPOTENCY_CONFLICT",
                    "requestKey '" + requestKey + "' is already used by another order"
            );
        }

        if (refundRepository.findByOrderId(orderId).isPresent()) {
            throw ApiException.conflict("REFUND_ALREADY_EXISTS", "A refund already exists for order " + orderId);
        }

        if (!ORDER_STATUS_FAILED.equals(order.getStatus())) {
            throw ApiException.conflict(
                    "INVALID_ORDER_STATE",
                    "Only FAILED orders can be refunded (current status: " + order.getStatus() + ")"
            );
        }

        List<Payment> payments = paymentRepository.findByOrderId(orderId);
        Payment payment = payments.stream()
                .filter(p -> PAYMENT_STATUS_SUCCEEDED.equals(p.getStatus()))
                .findFirst()
                .or(() -> payments.stream().findFirst())
                .orElseThrow(() -> ApiException.conflict("NO_PAYMENT_FOUND", "No payment record found for order " + orderId));

        if (refundRepository.findByPaymentId(payment.getPaymentId()).isPresent()) {
            throw ApiException.conflict("PAYMENT_ALREADY_REFUNDED", "A refund already exists for payment " + payment.getPaymentId());
        }

        long amount = payment.getAmount() != null
                ? payment.getAmount().longValue()
                : (order.getPriceSnapshot() != null ? order.getPriceSnapshot().longValue() : 0L);
        if (amount <= 0L) {
            throw ApiException.badRequest("INVALID_REFUND_AMOUNT", "Refund amount must be greater than zero");
        }

        Instant now = Instant.now(clock);
        String provider = (request.provider() != null && !request.provider().isBlank())
                ? request.provider().trim()
                : DEFAULT_PROVIDER;
        String refundReference = "REF-" + orderId + "-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase(Locale.ROOT);

        Refund refund = new Refund();
        refund.setBrandId(order.getBrandId());
        refund.setOrderId(order.getOrderId());
        refund.setPaymentId(payment.getPaymentId());
        refund.setRefundReference(refundReference);
        refund.setRequestKey(requestKey);
        refund.setProvider(provider);
        refund.setAmount(amount);
        refund.setCurrency(payment.getCurrency() != null ? payment.getCurrency() : order.getCurrency());
        refund.setStatus(REFUND_STATUS_PENDING);
        refund.setReason(reason);
        refund.setRequestedBy(user.userId());
        refund.setAttempt(1);
        refund.setCreatedAt(now);
        refund.setUpdatedAt(now);
        Refund savedRefund = refundRepository.save(refund);

        RefundDispatch dispatch = new RefundDispatch();
        dispatch.setRefundId(savedRefund.getId());
        dispatch.setAttempt(1);
        dispatch.setStatus(DISPATCH_STATUS_PENDING);
        refundDispatchRepository.save(dispatch);

        createSimulatedRequestIfApplicable(savedRefund, payment.getProviderReference(), now);

        Map<String, Object> afterValues = new LinkedHashMap<>();
        afterValues.put("refundId", savedRefund.getId());
        afterValues.put("orderId", savedRefund.getOrderId());
        afterValues.put("paymentId", savedRefund.getPaymentId());
        afterValues.put("refundReference", savedRefund.getRefundReference());
        afterValues.put("requestKey", savedRefund.getRequestKey());
        afterValues.put("amount", savedRefund.getAmount());
        afterValues.put("currency", savedRefund.getCurrency());
        afterValues.put("status", savedRefund.getStatus());

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                savedRefund.getBrandId(),
                "REFUND_REQUESTED",
                "REFUND",
                savedRefund.getId(),
                order.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                null,
                afterValues,
                reason
        ));

        return toResponse(savedRefund);
    }

    @Transactional(readOnly = true)
    public List<RefundResponse> listRefunds() {
        AuthenticatedUser user = TenantContext.requireUser();
        List<Refund> refunds;
        if (user.isPlatformAdmin()) {
            refunds = refundRepository.findAll().stream()
                    .sorted(Comparator.comparing(Refund::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                    .toList();
        } else {
            if (user.brandId() == null) {
                throw ApiException.forbidden("Brand scope is required to list refunds");
            }
            refunds = refundRepository.findByBrandIdOrderByCreatedAtDesc(user.brandId());
        }
        return refunds.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public RefundResponse getRefund(Long id) {
        AuthenticatedUser user = TenantContext.requireUser();
        Refund refund = refundRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Refund not found: " + id));
        assertTenantAccess(user, refund.getBrandId());
        return toResponse(refund);
    }

    @Transactional
    public RefundResponse retryRefund(Long id) {
        AuthenticatedUser user = TenantContext.requireUser();
        Refund refund = refundRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Refund not found: " + id));
        assertTenantAccess(user, refund.getBrandId());

        if (!REFUND_STATUS_FAILED.equals(refund.getStatus())) {
            throw ApiException.conflict(
                    "INVALID_REFUND_STATE",
                    "Only FAILED refunds can be retried (current status: " + refund.getStatus() + ")"
            );
        }

        Instant now = Instant.now(clock);
        int previousAttempt = refund.getAttempt();
        int nextAttempt = previousAttempt + 1;

        refund.setAttempt(nextAttempt);
        refund.setStatus(REFUND_STATUS_PENDING);
        refund.setResultCode(null);
        refund.setCompletedAt(null);
        refund.setUpdatedAt(now);
        Refund savedRefund = refundRepository.save(refund);

        RefundDispatch dispatch = new RefundDispatch();
        dispatch.setRefundId(savedRefund.getId());
        dispatch.setAttempt(nextAttempt);
        dispatch.setStatus(DISPATCH_STATUS_PENDING);
        refundDispatchRepository.save(dispatch);

        paymentRepository.findById(savedRefund.getPaymentId())
                .ifPresent(payment -> createSimulatedRequestIfApplicable(savedRefund, payment.getProviderReference(), now));

        Map<String, Object> beforeValues = new LinkedHashMap<>();
        beforeValues.put("status", REFUND_STATUS_FAILED);
        beforeValues.put("attempt", previousAttempt);

        Map<String, Object> afterValues = new LinkedHashMap<>();
        afterValues.put("status", savedRefund.getStatus());
        afterValues.put("attempt", savedRefund.getAttempt());

        Long machineId = orderRepository.findById(savedRefund.getOrderId())
                .map(CustomerOrder::getMachineId)
                .orElse(null);

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                savedRefund.getBrandId(),
                "REFUND_RETRIED",
                "REFUND",
                savedRefund.getId(),
                machineId,
                "API",
                AuditEntry.SEVERITY_INFO,
                beforeValues,
                afterValues,
                "Manual refund retry attempt " + nextAttempt
        ));

        return toResponse(savedRefund);
    }

    @Transactional
    public RefundResponse applyWebhookOutcome(
            String refundReference,
            String status,
            String providerReference,
            String resultCode
    ) {
        if (refundReference == null || refundReference.isBlank()) {
            throw ApiException.badRequest("refundReference is required");
        }
        String normalizedStatus = status == null ? "" : status.trim().toUpperCase(Locale.ROOT);
        if (!REFUND_STATUS_SUCCEEDED.equals(normalizedStatus) && !REFUND_STATUS_FAILED.equals(normalizedStatus)) {
            throw ApiException.badRequest("INVALID_REFUND_OUTCOME", "status must be SUCCEEDED or FAILED");
        }

        Refund refund = refundRepository.findByRefundReference(refundReference.trim())
                .orElseThrow(() -> ApiException.notFound("Refund not found for reference: " + refundReference));

        if (REFUND_STATUS_SUCCEEDED.equals(refund.getStatus())) {
            return toResponse(refund);
        }

        Instant now = Instant.now(clock);
        String previousStatus = refund.getStatus();

        refund.setStatus(normalizedStatus);
        if (providerReference != null && !providerReference.isBlank()) {
            refund.setProviderReference(providerReference.trim());
        }
        if (resultCode != null && !resultCode.isBlank()) {
            refund.setResultCode(resultCode.trim());
        }
        refund.setCompletedAt(now);
        refund.setUpdatedAt(now);
        Refund savedRefund = refundRepository.save(refund);

        refundDispatchRepository.findByRefundIdAndAttempt(savedRefund.getId(), savedRefund.getAttempt())
                .ifPresent(dispatch -> {
                    dispatch.setStatus(DISPATCH_STATUS_DELIVERED);
                    dispatch.setDeliveredAt(now);
                    refundDispatchRepository.save(dispatch);
                });

        SimulatedRefundRequestId simId = new SimulatedRefundRequestId(savedRefund.getRefundReference(), savedRefund.getAttempt());
        simulatedRefundRequestRepository.findById(simId).ifPresent(sim -> {
            sim.setStatus(normalizedStatus);
            sim.setCompletedAt(now);
            simulatedRefundRequestRepository.save(sim);
        });

        Long machineId = null;
        Optional<CustomerOrder> orderOpt = orderRepository.findById(savedRefund.getOrderId());
        if (orderOpt.isPresent()) {
            CustomerOrder order = orderOpt.get();
            machineId = order.getMachineId();
            if (REFUND_STATUS_SUCCEEDED.equals(normalizedStatus)) {
                order.setStatus(ORDER_STATUS_REFUNDED);
                orderRepository.save(order);
            }
        }

        if (REFUND_STATUS_SUCCEEDED.equals(normalizedStatus)) {
            paymentRepository.findById(savedRefund.getPaymentId()).ifPresent(payment -> {
                payment.setStatus(PAYMENT_STATUS_REFUNDED);
                paymentRepository.save(payment);
            });
        }

        Optional<AuthenticatedUser> actor = TenantContext.get();
        Long actorId = actor.map(AuthenticatedUser::userId).orElse(null);
        String actorIdentifier = actor.map(AuthenticatedUser::email).orElse("SYSTEM:REFUND_WEBHOOK");

        Map<String, Object> beforeValues = new LinkedHashMap<>();
        beforeValues.put("status", previousStatus);

        Map<String, Object> afterValues = new LinkedHashMap<>();
        afterValues.put("status", savedRefund.getStatus());
        afterValues.put("providerReference", savedRefund.getProviderReference());
        afterValues.put("resultCode", savedRefund.getResultCode());

        auditWriter.write(new AuditEntry(
                actorId,
                actorIdentifier,
                savedRefund.getBrandId(),
                "REFUND_OUTCOME_APPLIED",
                "REFUND",
                savedRefund.getId(),
                machineId,
                actor.isPresent() ? "API" : "WEBHOOK",
                REFUND_STATUS_SUCCEEDED.equals(normalizedStatus) ? AuditEntry.SEVERITY_INFO : AuditEntry.SEVERITY_WARNING,
                beforeValues,
                afterValues,
                "Refund outcome " + normalizedStatus + (resultCode != null ? " (" + resultCode + ")" : "")
        ));

        return toResponse(savedRefund);
    }

    @Transactional
    public RefundResponse simulateRefund(Long id, String outcome, String resultCode) {
        AuthenticatedUser user = TenantContext.requireUser();
        Refund refund = refundRepository.findById(id)
                .orElseThrow(() -> ApiException.notFound("Refund not found: " + id));
        assertTenantAccess(user, refund.getBrandId());

        String normalizedOutcome = (outcome == null || outcome.isBlank())
                ? REFUND_STATUS_SUCCEEDED
                : outcome.trim().toUpperCase(Locale.ROOT);
        String providerRef = "SIM-" + refund.getRefundReference() + "-A" + refund.getAttempt();
        String code = (resultCode != null && !resultCode.isBlank())
                ? resultCode.trim()
                : (REFUND_STATUS_SUCCEEDED.equals(normalizedOutcome) ? "SIM_OK" : "SIM_DECLINED");

        return applyWebhookOutcome(refund.getRefundReference(), normalizedOutcome, providerRef, code);
    }

    private void createSimulatedRequestIfApplicable(Refund refund, String paymentProviderRef, Instant now) {
        if (!DEFAULT_PROVIDER.equalsIgnoreCase(refund.getProvider())) {
            return;
        }
        SimulatedRefundRequestId simId = new SimulatedRefundRequestId(refund.getRefundReference(), refund.getAttempt());
        if (simulatedRefundRequestRepository.findById(simId).isPresent()) {
            return;
        }
        SimulatedRefundRequest sim = new SimulatedRefundRequest();
        sim.setId(simId);
        sim.setProvider(refund.getProvider());
        sim.setPaymentReference(paymentProviderRef != null ? paymentProviderRef : "PAY-" + refund.getPaymentId());
        sim.setAmount(refund.getAmount());
        sim.setCurrency(refund.getCurrency());
        sim.setStatus(REFUND_STATUS_PENDING);
        sim.setProviderReference("SIM-" + refund.getRefundReference() + "-A" + refund.getAttempt());
        sim.setRequestedAt(now);
        simulatedRefundRequestRepository.save(sim);
    }

    private RefundResponse toResponse(Refund refund) {
        List<RefundDispatchResponse> dispatches = new ArrayList<>();
        int maxAttempt = refund.getAttempt() != null ? refund.getAttempt() : 1;
        for (int attempt = 1; attempt <= maxAttempt; attempt++) {
            refundDispatchRepository.findByRefundIdAndAttempt(refund.getId(), attempt)
                    .map(d -> new RefundDispatchResponse(
                            d.getId(),
                            d.getRefundId(),
                            d.getAttempt(),
                            d.getStatus(),
                            d.getDeliveredAt()
                    ))
                    .ifPresent(dispatches::add);
        }
        return new RefundResponse(
                refund.getId(),
                refund.getBrandId(),
                refund.getOrderId(),
                refund.getPaymentId(),
                refund.getRefundReference(),
                refund.getRequestKey(),
                refund.getProvider(),
                refund.getAmount(),
                refund.getCurrency(),
                refund.getStatus(),
                refund.getReason(),
                refund.getRequestedBy(),
                refund.getAttempt(),
                refund.getProviderReference(),
                refund.getResultCode(),
                refund.getCompletedAt(),
                refund.getCreatedAt(),
                refund.getUpdatedAt(),
                dispatches
        );
    }

    private void assertTenantAccess(AuthenticatedUser user, Long targetBrandId) {
        if (user.isPlatformAdmin()) {
            return;
        }
        if (user.brandId() == null || !Objects.equals(user.brandId(), targetBrandId)) {
            throw ApiException.forbidden("Access denied for refund belonging to another brand");
        }
    }
}
