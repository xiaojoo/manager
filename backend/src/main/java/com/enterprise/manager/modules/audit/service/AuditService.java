package com.enterprise.manager.modules.audit.service;

import com.enterprise.manager.common.api.PageResult;
import com.enterprise.manager.common.exception.ForbiddenException;
import com.enterprise.manager.modules.audit.api.AuditEntry;
import com.enterprise.manager.modules.audit.api.AuditRecorder;
import com.enterprise.manager.modules.audit.dto.AuditLogResponse;
import com.enterprise.manager.modules.audit.entity.AuditLog;
import com.enterprise.manager.modules.audit.repository.AuditLogRepository;
import com.enterprise.manager.security.CurrentUser;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** 审计服务：写入审计与查询审计日志（仅平台管理员/组织管理员可查询全量审计）。 */
@Service
public class AuditService implements AuditRecorder {

    private final AuditLogRepository auditLogRepository;

    public AuditService(AuditLogRepository auditLogRepository) {
        this.auditLogRepository = auditLogRepository;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public void record(AuditEntry entry) {
        auditLogRepository.save(AuditLog.from(entry));
    }

    @Transactional(readOnly = true)
    public PageResult<AuditLogResponse> search(CurrentUser actor, String resourceType, Long resourceId,
                                               Long projectId, Long actorId, String action, int page, int size) {
        if (!actor.isGovernanceAdmin()) {
            throw new ForbiddenException("仅平台管理员或组织管理员可查询审计日志");
        }
        int safeSize = Math.min(Math.max(size, 1), 100);
        int safePage = Math.max(page, 0);
        Pageable pageable = PageRequest.of(safePage, safeSize);
        Page<AuditLog> result = auditLogRepository.search(
                blankToNull(resourceType), resourceId, projectId, actorId, blankToNull(action), pageable);
        return PageResult.from(result, AuditLogResponse::from);
    }

    private static String blankToNull(String value) {
        return value == null || value.isBlank() ? null : value.trim();
    }
}
