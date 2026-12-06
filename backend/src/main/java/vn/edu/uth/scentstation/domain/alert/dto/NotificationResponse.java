package vn.edu.uth.scentstation.domain.alert.dto;

import vn.edu.uth.scentstation.domain.alert.entity.Notification;

import java.time.Instant;

public record NotificationResponse(
        Long notificationId,
        Long brandId,
        Long userId,
        Long alertId,
        String notificationType,
        String message,
        String status,
        Instant createdAt,
        Instant readAt
) {
    public static NotificationResponse from(Notification notification) {
        return new NotificationResponse(
                notification.getNotificationId(),
                notification.getBrandId(),
                notification.getUserId(),
                notification.getAlertId(),
                notification.getNotificationType(),
                notification.getMessage(),
                notification.getStatus(),
                notification.getCreatedAt(),
                notification.getReadAt()
        );
    }
}
