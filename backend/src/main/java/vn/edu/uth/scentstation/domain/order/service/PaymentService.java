package vn.edu.uth.scentstation.domain.order.service;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.edu.uth.scentstation.common.ApiException;
import vn.edu.uth.scentstation.config.AppProperties;
import vn.edu.uth.scentstation.domain.order.dto.PaymentCallbackRequest;
import vn.edu.uth.scentstation.domain.order.dto.PaymentResponse;
import vn.edu.uth.scentstation.domain.order.entity.CustomerOrder;
import vn.edu.uth.scentstation.domain.order.entity.Payment;
import vn.edu.uth.scentstation.domain.order.repository.CustomerOrderRepository;
import vn.edu.uth.scentstation.domain.order.repository.PaymentRepository;
import vn.edu.uth.scentstation.iot.CommandSigner;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

@Service
public class PaymentService {

    public static final String STATUS_SUCCEEDED = "SUCCEEDED";
    public static final String STATUS_FAILED = "FAILED";

    private final PaymentRepository paymentRepository;
    private final CustomerOrderRepository orderRepository;
    private final OrderService orderService;
    private final DispenseService dispenseService;
    private final AppProperties appProperties;
    private final Clock clock;

    public PaymentService(
            PaymentRepository paymentRepository,
            CustomerOrderRepository orderRepository,
            OrderService orderService,
            DispenseService dispenseService,
            AppProperties appProperties,
            Clock clock
    ) {
        this.paymentRepository = paymentRepository;
        this.orderRepository = orderRepository;
        this.orderService = orderService;
        this.dispenseService = dispenseService;
        this.appProperties = appProperties;
        this.clock = clock;
    }

    @Transactional
    public PaymentResponse handleWebhook(PaymentCallbackRequest request) {
        verifyWebhookSignature(request);

        // NFR3.3 idempotency: duplicate providerReference returns existing payment without re-triggering dispense
        Optional<Payment> existing = paymentRepository.findByProviderReference(request.providerReference());
        if (existing.isPresent()) {
            return PaymentResponse.from(existing.get());
        }

        CustomerOrder order = orderRepository.findByPaymentRef(request.paymentRef())
                .orElseThrow(() -> ApiException.notFound("ORDER_NOT_FOUND",
                        "Order not found for paymentRef: " + request.paymentRef()));

        if (request.amount().compareTo(order.getPriceSnapshot()) != 0) {
            throw ApiException.badRequest("PAYMENT_AMOUNT_MISMATCH",
                    "Payment amount " + request.amount() + " does not match order price " + order.getPriceSnapshot());
        }

        if (!order.getCurrency().equalsIgnoreCase(request.currency())) {
            throw ApiException.badRequest("PAYMENT_CURRENCY_MISMATCH",
                    "Payment currency " + request.currency() + " does not match order currency " + order.getCurrency());
        }

        String normalizedStatus = request.status().trim().toUpperCase(Locale.ROOT);
        if (!STATUS_SUCCEEDED.equals(normalizedStatus) && !STATUS_FAILED.equals(normalizedStatus)) {
            throw ApiException.badRequest("INVALID_PAYMENT_STATUS",
                    "Unsupported payment callback status: " + request.status());
        }

        if (!OrderService.STATUS_PENDING.equals(order.getStatus())) {
            throw ApiException.conflict("ORDER_NOT_PENDING",
                    "Order is no longer pending payment (status=" + order.getStatus() + ")");
        }

        Instant now = Instant.now(clock);
        if (now.isAfter(order.getExpiresAt())) {
            throw ApiException.conflict("ORDER_EXPIRED", "Order payment window has expired");
        }

        Payment payment = new Payment();
        payment.setBrandId(order.getBrandId());
        payment.setOrderId(order.getOrderId());
        payment.setProviderReference(request.providerReference());
        payment.setPaymentMethod(request.paymentMethod());
        payment.setAmount(request.amount());
        payment.setCurrency(order.getCurrency());
        payment.setStatus(normalizedStatus);
        payment.setPaidAt(STATUS_SUCCEEDED.equals(normalizedStatus) ? now : null);
        payment.setCreatedAt(now);

        Payment savedPayment = paymentRepository.save(payment);

        if (STATUS_SUCCEEDED.equals(normalizedStatus)) {
            CustomerOrder paidOrder = orderService.transition(order, OrderService.STATUS_PAID, null);
            dispenseService.issueForPaidOrder(paidOrder);
        }

        return PaymentResponse.from(savedPayment);
    }

    /**
     * Local dev/demo helper: builds a properly HMAC-signed callback and delegates through the real webhook path.
     */
    @Transactional
    public PaymentResponse simulateDevPayment(String paymentRef, boolean succeed) {
        if (paymentRef == null || paymentRef.isBlank()) {
            throw ApiException.badRequest("paymentRef is required");
        }
        CustomerOrder order = orderRepository.findByPaymentRef(paymentRef.trim())
                .orElseThrow(() -> ApiException.notFound("ORDER_NOT_FOUND",
                        "Order not found for paymentRef: " + paymentRef));

        String providerRef = "DEV-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12)
                .toUpperCase(Locale.ROOT);
        String status = succeed ? STATUS_SUCCEEDED : STATUS_FAILED;
        String paymentMethod = "DEV_QR";

        String signature = signWebhookPayload(
                providerRef,
                order.getPaymentRef(),
                paymentMethod,
                order.getPriceSnapshot(),
                order.getCurrency(),
                status
        );

        PaymentCallbackRequest callback = new PaymentCallbackRequest(
                providerRef,
                order.getPaymentRef(),
                paymentMethod,
                order.getPriceSnapshot(),
                order.getCurrency(),
                status,
                signature
        );
        return handleWebhook(callback);
    }

    public String signWebhookPayload(
            String providerReference,
            String paymentRef,
            String paymentMethod,
            BigDecimal amount,
            String currency,
            String status
    ) {
        CommandSigner signer = new CommandSigner(appProperties.payment().webhookSecret());
        return signer.sign(buildCanonicalPayload(
                providerReference, paymentRef, paymentMethod, amount, currency, status, null));
    }

    private void verifyWebhookSignature(PaymentCallbackRequest request) {
        CommandSigner signer = new CommandSigner(appProperties.payment().webhookSecret());
        Map<String, Object> payload = buildCanonicalPayload(
                request.providerReference(),
                request.paymentRef(),
                request.paymentMethod(),
                request.amount(),
                request.currency(),
                request.status(),
                request.signature()
        );
        if (!signer.verify(payload)) {
            throw ApiException.unauthorized("INVALID_WEBHOOK_SIGNATURE",
                    "Payment webhook HMAC signature verification failed");
        }
    }

    private Map<String, Object> buildCanonicalPayload(
            String providerReference,
            String paymentRef,
            String paymentMethod,
            BigDecimal amount,
            String currency,
            String status,
            String signature
    ) {
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("providerReference", providerReference);
        payload.put("paymentRef", paymentRef);
        payload.put("paymentMethod", paymentMethod);
        payload.put("amount", amount.setScale(2, RoundingMode.HALF_UP).toPlainString());
        payload.put("currency", currency);
        payload.put("status", status);
        if (signature != null) {
            payload.put(CommandSigner.SIGNATURE_FIELD, signature);
        }
        return payload;
    }
}
