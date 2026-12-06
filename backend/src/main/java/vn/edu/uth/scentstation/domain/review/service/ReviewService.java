package vn.edu.uth.scentstation.domain.review.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.common.audit.AuditEntry;
import vn.edu.uth.scentstation.common.audit.AuditWriter;
import vn.edu.uth.scentstation.domain.order.entity.CustomerOrder;
import vn.edu.uth.scentstation.domain.order.entity.OrderReview;
import vn.edu.uth.scentstation.domain.order.entity.Refund;
import vn.edu.uth.scentstation.domain.order.repository.CustomerOrderRepository;
import vn.edu.uth.scentstation.domain.order.repository.OrderReviewRepository;
import vn.edu.uth.scentstation.domain.order.repository.RefundRepository;
import vn.edu.uth.scentstation.domain.review.dto.ResolveReviewRequest;
import vn.edu.uth.scentstation.domain.review.dto.ReviewQueueResponse;
import vn.edu.uth.scentstation.security.AuthenticatedUser;
import vn.edu.uth.scentstation.security.TenantContext;

import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;

@Service
public class ReviewService {

    private static final String STATUS_UNCERTAIN = "UNCERTAIN";
    private static final String STATUS_FAILED = "FAILED";
    private static final String STATUS_DISPENSED = "DISPENSED";
    private static final Set<String> VALID_DECISIONS = Set.of(STATUS_DISPENSED, STATUS_FAILED);

    private final CustomerOrderRepository orderRepository;
    private final OrderReviewRepository orderReviewRepository;
    private final RefundRepository refundRepository;
    private final AuditWriter auditWriter;
    private final Clock clock;

    public ReviewService(
            CustomerOrderRepository orderRepository,
            OrderReviewRepository orderReviewRepository,
            RefundRepository refundRepository,
            AuditWriter auditWriter,
            Clock clock
    ) {
        this.orderRepository = orderRepository;
        this.orderReviewRepository = orderReviewRepository;
        this.refundRepository = refundRepository;
        this.auditWriter = auditWriter;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<ReviewQueueResponse> getReviewQueue() {
        AuthenticatedUser user = TenantContext.requireUser();

        List<CustomerOrder> orders;
        if (user.isPlatformAdmin()) {
            orders = Stream.concat(
                            orderRepository.findByStatus(STATUS_UNCERTAIN).stream(),
                            orderRepository.findByStatus(STATUS_FAILED).stream()
                    )
                    .sorted(Comparator.comparing(CustomerOrder::getCreatedAt, Comparator.nullsLast(Comparator.reverseOrder())))
                    .toList();
        } else {
            Long brandId = user.brandId();
            if (brandId == null) {
                throw ApiException.forbidden("Brand scope is required to access review queue");
            }
            orders = orderRepository.findByBrandIdOrderByCreatedAtDesc(brandId).stream()
                    .filter(order -> STATUS_UNCERTAIN.equals(order.getStatus()) || STATUS_FAILED.equals(order.getStatus()))
                    .toList();
        }

        return orders.stream()
                .map(this::toQueueResponse)
                .toList();
    }

    @Transactional
    public ReviewQueueResponse resolveUncertain(Long orderId, ResolveReviewRequest request) {
        AuthenticatedUser user = TenantContext.requireUser();
        if (request == null) {
            throw ApiException.badRequest("Review request body is required");
        }

        String decision = request.decision() == null ? "" : request.decision().trim().toUpperCase(Locale.ROOT);
        if (!VALID_DECISIONS.contains(decision)) {
            throw ApiException.badRequest("INVALID_DECISION", "decision must be either DISPENSED or FAILED");
        }
        String evidence = request.evidence() == null ? "" : request.evidence().trim();
        if (evidence.isEmpty()) {
            throw ApiException.badRequest("EVIDENCE_REQUIRED", "evidence must not be blank");
        }
        String note = request.note() == null ? "" : request.note().trim();
        if (note.isEmpty()) {
            throw ApiException.badRequest("NOTE_REQUIRED", "note must not be blank");
        }

        CustomerOrder order = orderRepository.findById(orderId)
                .orElseThrow(() -> ApiException.notFound("Order not found: " + orderId));

        assertTenantAccess(user, order.getBrandId());

        if (!STATUS_UNCERTAIN.equals(order.getStatus())) {
            throw ApiException.conflict(
                    "INVALID_ORDER_STATE",
                    "Only UNCERTAIN orders can be manually reviewed (current status: " + order.getStatus() + ")"
            );
        }

        if (orderReviewRepository.findByOrderId(orderId).isPresent()) {
            throw ApiException.conflict("ORDER_ALREADY_REVIEWED", "Order " + orderId + " has already been reviewed");
        }

        Instant now = Instant.now(clock);
        String previousStatus = order.getStatus();
        String previousNote = order.getReviewNote();

        OrderReview review = new OrderReview();
        review.setOrderId(order.getOrderId());
        review.setReviewedBy(user.userId());
        review.setDecision(decision);
        review.setEvidence(evidence);
        review.setNote(note);
        review.setReviewedAt(now);
        OrderReview savedReview = orderReviewRepository.save(review);

        // Manual resolution updates order state and review note only — NEVER issues a new dispense command.
        order.setStatus(decision);
        order.setReviewNote(note);
        CustomerOrder savedOrder = orderRepository.save(order);

        Map<String, Object> beforeValues = new LinkedHashMap<>();
        beforeValues.put("status", previousStatus);
        beforeValues.put("reviewNote", previousNote);

        Map<String, Object> afterValues = new LinkedHashMap<>();
        afterValues.put("status", savedOrder.getStatus());
        afterValues.put("reviewNote", savedOrder.getReviewNote());
        afterValues.put("reviewId", savedReview.getId());
        afterValues.put("decision", savedReview.getDecision());
        afterValues.put("evidence", savedReview.getEvidence());

        auditWriter.write(new AuditEntry(
                user.userId(),
                user.email(),
                savedOrder.getBrandId(),
                "ORDER_REVIEW_RESOLVED",
                "ORDER",
                savedOrder.getOrderId(),
                savedOrder.getMachineId(),
                "API",
                AuditEntry.SEVERITY_INFO,
                beforeValues,
                afterValues,
                note
        ));

        return toQueueResponse(savedOrder, Optional.of(savedReview), refundRepository.findByOrderId(savedOrder.getOrderId()));
    }

    private ReviewQueueResponse toQueueResponse(CustomerOrder order) {
        Optional<OrderReview> review = orderReviewRepository.findByOrderId(order.getOrderId());
        Optional<Refund> refund = refundRepository.findByOrderId(order.getOrderId());
        return toQueueResponse(order, review, refund);
    }

    private ReviewQueueResponse toQueueResponse(
            CustomerOrder order,
            Optional<OrderReview> review,
            Optional<Refund> refund
    ) {
        return new ReviewQueueResponse(
                order.getOrderId(),
                order.getBrandId(),
                order.getMachineId(),
                order.getSlotId(),
                order.getProductId(),
                order.getStatus(),
                order.getPriceSnapshot(),
                order.getCurrency(),
                order.getPaymentRef(),
                order.getFailureReason(),
                order.getReviewNote(),
                order.getCreatedAt(),
                review.map(OrderReview::getId).orElse(null),
                review.map(OrderReview::getDecision).orElse(null),
                review.map(OrderReview::getEvidence).orElse(null),
                review.map(OrderReview::getReviewedAt).orElse(null),
                refund.map(Refund::getId).orElse(null),
                refund.map(Refund::getStatus).orElse(null)
        );
    }

    private void assertTenantAccess(AuthenticatedUser user, Long targetBrandId) {
        if (user.isPlatformAdmin()) {
            return;
        }
        if (user.brandId() == null || !Objects.equals(user.brandId(), targetBrandId)) {
            throw ApiException.forbidden("Access denied for order belonging to another brand");
        }
    }
}
