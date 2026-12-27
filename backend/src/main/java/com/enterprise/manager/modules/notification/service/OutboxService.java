package com.enterprise.manager.modules.notification.service;

import com.enterprise.manager.common.api.PageResult;
import com.enterprise.manager.common.exception.ConflictException;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.common.json.JsonCodec;
import com.enterprise.manager.modules.notification.dto.OutboxEventResponse;
import com.enterprise.manager.modules.notification.entity.OutboxEvent;
import com.enterprise.manager.modules.notification.enums.OutboxStatus;
import com.enterprise.manager.modules.notification.repository.OutboxEventRepository;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/** Outbox 写入与运维查询（仅平台管理员可查看/重试）。 */
@Service
public class OutboxService {

    private final OutboxEventRepository outboxEventRepository;
    private final JsonCodec jsonCodec;

    public OutboxService(OutboxEventRepository outboxEventRepository, JsonCodec jsonCodec) {
        this.outboxEventRepository = outboxEventRepository;
        this.jsonCodec = jsonCodec;
    }

    /** 在业务事务内写入待投递事件（必须已有事务，保证与业务数据同事务提交/回滚）。 */
    @Transactional(propagation = Propagation.MANDATORY)
    public OutboxEvent enqueue(String aggregateType, Long aggregateId, String eventType, Object payload) {
        OutboxEvent event = new OutboxEvent(aggregateType, aggregateId, eventType, jsonCodec.write(payload),
                Instant.now());
        return outboxEventRepository.save(event);
    }

    @Transactional(readOnly = true)
    public PageResult<OutboxEventResponse> search(CurrentUser actor, OutboxStatus status, int page, int size) {
        requirePlatformAdmin(actor);
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "id"));
        Page<OutboxEvent> result = status == null
                ? outboxEventRepository.findAll(pageable)
                : outboxEventRepository.findByStatus(status, pageable);
        return PageResult.from(result, OutboxEventResponse::from);
    }

    @Transactional
    public OutboxEventResponse retry(Long id, CurrentUser actor) {
        requirePlatformAdmin(actor);
        OutboxEvent event = outboxEventRepository.findById(id)
                .orElseThrow(() -> new NotFoundException("Outbox 事件不存在"));
        if (event.getStatus() == OutboxStatus.PENDING) {
            throw new ConflictException("事件处于待投递状态，无需重试");
        }
        event.resetForRetry(Instant.now());
        return OutboxEventResponse.from(event);
    }

    private static void requirePlatformAdmin(CurrentUser actor) {
        if (!actor.isPlatformAdmin()) {
            throw new ForbiddenException("仅平台管理员可查看或重试 Outbox 事件");
        }
    }
}
