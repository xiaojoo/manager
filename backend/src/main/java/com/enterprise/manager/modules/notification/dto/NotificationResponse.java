package com.enterprise.manager.modules.notification.dto;

import com.enterprise.manager.modules.notification.entity.Notification;

import java.time.Instant;

public record NotificationResponse(
        Long id,
        Long recipientId,
        String notificationType,
        String title,
        String body,
        String link,
        Instant readAt,
        Instant sentAt,
        Instant createdAt) {

    public static NotificationResponse from(Notification n) {
        return new NotificationResponse(n.getId(), n.getRecipientId(), n.getNotificationType(), n.getTitle(),
                n.getBody(), n.getLink(), n.getReadAt(), n.getSentAt(), n.getCreatedAt());
    }
}
