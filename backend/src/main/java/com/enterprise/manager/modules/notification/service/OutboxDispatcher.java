package com.enterprise.manager.modules.notification.service;

import com.enterprise.manager.common.json.JsonCodec;
import com.enterprise.manager.modules.notification.config.OutboxProperties;
import com.enterprise.manager.modules.notification.dto.DiscourseGroupSyncPayload;
import com.enterprise.manager.modules.notification.entity.OutboxEvent;
import com.enterprise.manager.modules.notification.enums.OutboxStatus;
import com.enterprise.manager.modules.notification.repository.OutboxEventRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.List;

/**
 * Outbox 后台投递调度器：定时拉取到期的 PENDING 事件逐条投递；
 * 每条事件在独立事务内完成“投递 + 状态更新”，失败则增加尝试次数并按退避时间重试，超过上限标记 FAILED。
 * 通过 {@code app.outbox.enabled=false} 可关闭（测试与仅写入场景）。
 */
@Component
@ConditionalOnProperty(name = "app.outbox.enabled", havingValue = "true", matchIfMissing = true)
public class OutboxDispatcher {

    public static final String EVENT_DISCOURSE_GROUP_SYNC = "discourse.group.sync";

    private static final Logger log = LoggerFactory.getLogger(OutboxDispatcher.class);

    private final OutboxEventRepository outboxEventRepository;
    private final OutboxProperties properties;
    private final DiscourseGroupSyncClient discourseGroupSyncClient;
    private final JsonCodec jsonCodec;
    private final TransactionTemplate transactionTemplate;

    public OutboxDispatcher(OutboxEventRepository outboxEventRepository, OutboxProperties properties,
                            DiscourseGroupSyncClient discourseGroupSyncClient, JsonCodec jsonCodec,
                            TransactionTemplate transactionTemplate) {
        this.outboxEventRepository = outboxEventRepository;
        this.properties = properties;
        this.discourseGroupSyncClient = discourseGroupSyncClient;
        this.jsonCodec = jsonCodec;
        this.transactionTemplate = transactionTemplate;
    }

    @Scheduled(fixedDelayString = "${app.outbox.poll-interval-ms:5000}")
    public void poll() {
        try {
            int processed = dispatchPending();
            if (processed > 0) {
                log.debug("Outbox 本轮投递成功 {} 条", processed);
            }
        } catch (RuntimeException ex) {
            log.warn("Outbox 轮询异常：{}", ex.getMessage());
        }
    }

    /** 拉取一批到期事件并逐条投递，返回成功投递数量。 */
    public int dispatchPending() {
        int limit = Math.min(Math.max(properties.getBatchSize(), 1), 200);
        List<OutboxEvent> due = outboxEventRepository.findByStatusAndAvailableAtLessThanEqualOrderByIdAsc(
                OutboxStatus.PENDING, Instant.now(), PageRequest.of(0, limit));
        int success = 0;
        for (OutboxEvent event : due) {
            if (Boolean.TRUE.equals(processOne(event.getId()))) {
                success++;
            }
        }
        return success;
    }

    private Boolean processOne(Long id) {
        return transactionTemplate.execute(status -> {
            OutboxEvent event = outboxEventRepository.findById(id).orElse(null);
            if (event == null || event.getStatus() != OutboxStatus.PENDING) {
                return false;
            }
            Instant now = Instant.now();
            try {
                deliver(event);
                event.markSent(now);
                outboxEventRepository.save(event);
                return true;
            } catch (RuntimeException ex) {
                log.warn("Outbox 事件投递失败 id={} type={}：{}", event.getId(), event.getEventType(),
                        ex.getMessage());
                event.markFailed(ex.getMessage() == null ? ex.getClass().getSimpleName() : ex.getMessage(),
                        properties.getMaxAttempts(), now);
                outboxEventRepository.save(event);
                return false;
            }
        });
    }

    private void deliver(OutboxEvent event) {
        if (EVENT_DISCOURSE_GROUP_SYNC.equals(event.getEventType())) {
            DiscourseGroupSyncPayload payload = jsonCodec.read(event.getPayload(), DiscourseGroupSyncPayload.class);
            discourseGroupSyncClient.syncMembership(payload);
            return;
        }
        throw new IllegalStateException("未知 Outbox 事件类型：" + event.getEventType());
    }
}
