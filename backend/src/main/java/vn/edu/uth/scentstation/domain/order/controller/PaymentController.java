package vn.edu.uth.scentstation.domain.order.controller;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import vn.edu.uth.scentstation.domain.order.dto.PaymentCallbackRequest;
import vn.edu.uth.scentstation.domain.order.dto.PaymentResponse;
import vn.edu.uth.scentstation.domain.order.service.PaymentService;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentService paymentService;

    public PaymentController(PaymentService paymentService) {
        this.paymentService = paymentService;
    }

    @PostMapping("/webhook")
    public PaymentResponse handleWebhook(@Valid @RequestBody PaymentCallbackRequest request) {
        return paymentService.handleWebhook(request);
    }

    @PostMapping("/dev/simulate")
    public PaymentResponse simulateDevPayment(@Valid @RequestBody DevSimulatePaymentRequest request) {
        boolean succeed = request.succeed() == null || request.succeed();
        return paymentService.simulateDevPayment(request.paymentRef(), succeed);
    }

    public record DevSimulatePaymentRequest(
            @NotBlank(message = "paymentRef is required")
            String paymentRef,
            Boolean succeed
    ) {
    }
}
