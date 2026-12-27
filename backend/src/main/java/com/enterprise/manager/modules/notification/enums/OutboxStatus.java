package com.enterprise.manager.modules.notification.enums;

/** Outbox 事件状态：PENDING（待投递 / 待重试）、SENT（已投递）、FAILED（超过最大重试次数）。 */
public enum OutboxStatus {
    PENDING,
    SENT,
    FAILED
}
