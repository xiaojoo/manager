package com.enterprise.manager.modules.notification.service;

import com.enterprise.manager.common.api.PageResult;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.common.exception.NotFoundException;
import com.enterprise.manager.modules.notification.api.events.RequirementLifecycleEvent;
import com.enterprise.manager.modules.notification.dto.NotificationResponse;
import com.enterprise.manager.modules.notification.entity.Notification;
import com.enterprise.manager.modules.notification.repository.NotificationRepository;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/** 站内通知服务：生成需求生命周期通知、个人通知查询与已读标记。 */
@Service
public class NotificationService {

    private final NotificationRepository notificationRepository;

    public NotificationService(NotificationRepository notificationRepository) {
        this.notificationRepository = notificationRepository;
    }

    /** 在发布方事务内同步调用：为每个接收人生成一条站内通知。 */
    @Transactional
    public void notifyRecipients(RequirementLifecycleEvent event) {
        if (event.recipientIds() == null || event.recipientIds().isEmpty()) {
            return;
        }
        Instant now = Instant.now();
        String title = titleFor(event);
        String body = bodyFor(event);
        String link = "/requirements/" + event.requirementId();
        for (Long recipientId : event.recipientIds()) {
            if (recipientId == null || recipientId.equals(event.actorId())) {
                continue;
            }
            notificationRepository.save(new Notification(recipientId, event.type().name(),
                    abbreviate(title, 200), abbreviate(body, 600), link, now));
        }
    }

    @Transactional(readOnly = true)
    public PageResult<NotificationResponse> list(CurrentUser actor, boolean unreadOnly, int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), 100);
        Pageable pageable = PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "id"));
        Page<Notification> result = unreadOnly
                ? notificationRepository.findByRecipientIdAndReadAtIsNullOrderByIdDesc(actor.employeeId(), pageable)
                : notificationRepository.findByRecipientIdOrderByIdDesc(actor.employeeId(), pageable);
        return PageResult.from(result, NotificationResponse::from);
    }

    @Transactional(readOnly = true)
    public long unreadCount(CurrentUser actor) {
        return notificationRepository.countByRecipientIdAndReadAtIsNull(actor.employeeId());
    }

    @Transactional
    public NotificationResponse markRead(Long id, CurrentUser actor) {
        Notification notification = notificationRepository.findByIdAndRecipientId(id, actor.employeeId())
                .orElseThrow(() -> new NotFoundException("通知不存在"));
        notification.markRead(Instant.now());
        return NotificationResponse.from(notification);
    }

    @Transactional
    public int markAllRead(CurrentUser actor) {
        return notificationRepository.markAllRead(actor.employeeId(), Instant.now());
    }

    private static String titleFor(RequirementLifecycleEvent e) {
        return switch (e.type()) {
            case SUBMITTED -> "有需求已提交，等待分诊";
            case WITHDRAWN -> "需求已撤回为草稿";
            case TRIAGE_STARTED -> "需求已开始分诊";
            case ACCEPTED_FOR_POOL -> "有新的待领取需求";
            case ASSIGNED -> "需求已分派";
            case REJECTED -> "需求已被拒绝";
            case CLAIMED -> "需求已被领取";
            case STARTED -> "需求已开始执行";
            case HELD -> "需求已挂起";
            case RESUMED -> "需求已恢复";
            case SUBMITTED_FOR_ACCEPTANCE -> "需求待验收";
            case ACCEPTED_DONE -> "需求验收通过并完成";
            case RETURNED_FOR_REWORK -> "需求被退回返工";
            case AI_EVALUATED -> "AI 评估完成，待确认结单";
            case REOPENED -> "需求已重新打开";
            case CANCELLED -> "需求已取消";
            case TRANSFERRED -> "需求已转派";
        };
    }

    private static String bodyFor(RequirementLifecycleEvent e) {
        StringBuilder sb = new StringBuilder();
        sb.append(e.actorName() == null ? "系统" : e.actorName()).append("：需求「")
                .append(e.title() == null ? "" : e.title()).append("」");
        if (e.detail() != null && !e.detail().isBlank()) {
            sb.append("，").append(e.detail());
        }
        return sb.toString();
    }

    private static String abbreviate(String value, int max) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.length() <= max ? trimmed : trimmed.substring(0, max - 1) + "…";
    }
}
