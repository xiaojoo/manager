package com.enterprise.manager.modules.notification.entity;

import com.enterprise.manager.common.model.BaseEntity;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Table;

import java.time.Instant;

/** 站内通知：与触发它的业务操作在同一事务内落库（同步事件监听）。 */
@Entity
@Table(name = "notifications")
public class Notification extends BaseEntity {

    @Column(name = "recipient_id", nullable = false)
    private Long recipientId;

    @Column(name = "notification_type", nullable = false, length = 48)
    private String notificationType;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(nullable = false, length = 600)
    private String body;

    @Column(length = 200)
    private String link;

    @Column(name = "read_at")
    private Instant readAt;

    @Column(name = "sent_at")
    private Instant sentAt;

    protected Notification() {
    }

    public Notification(Long recipientId, String notificationType, String title, String body, String link,
                        Instant sentAt) {
        this.recipientId = recipientId;
        this.notificationType = notificationType;
        this.title = title;
        this.body = body;
        this.link = link;
        this.sentAt = sentAt;
    }

    public void markRead(Instant now) {
        if (this.readAt == null) {
            this.readAt = now;
        }
    }

    public Long getRecipientId() {
        return recipientId;
    }

    public String getNotificationType() {
        return notificationType;
    }

    public String getTitle() {
        return title;
    }

    public String getBody() {
        return body;
    }

    public String getLink() {
        return link;
    }

    public Instant getReadAt() {
        return readAt;
    }

    public Instant getSentAt() {
        return sentAt;
    }
}
