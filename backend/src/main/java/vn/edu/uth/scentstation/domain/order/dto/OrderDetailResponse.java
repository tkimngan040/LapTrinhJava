package vn.edu.uth.scentstation.domain.order.dto;

import java.util.List;

public record OrderDetailResponse(
        OrderResponse order,
        List<PaymentResponse> payments,
        List<DispenseCommandResponse> commands,
        List<OrderStatusEventResponse> events
) {
}
