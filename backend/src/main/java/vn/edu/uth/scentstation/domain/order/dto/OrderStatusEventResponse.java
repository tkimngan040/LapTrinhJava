package vn.edu.uth.scentstation.domain.order.dto;

import vn.edu.uth.scentstation.domain.order.entity.OrderStatusEvent;

import java.time.Instant;

public record OrderStatusEventResponse(
        Long id,
        Long orderId,
        String previousStatus,
        String status,
        Instant occurredAt
) {

    public static OrderStatusEventResponse from(OrderStatusEvent event) {
        return new OrderStatusEventResponse(
                event.getId(),
                event.getOrderId(),
                event.getPreviousStatus(),
                event.getStatus(),
                event.getOccurredAt()
        );
    }
}
