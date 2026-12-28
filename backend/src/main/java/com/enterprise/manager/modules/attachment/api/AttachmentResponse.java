package com.enterprise.manager.modules.attachment.api;

import com.enterprise.manager.modules.attachment.enums.AttachmentScope;

import java.time.Instant;

/** 附件只读视图（跨模块使用，控制器与需求/验收聚合响应共用）。 */
public record AttachmentResponse(
        Long id,
        String originalName,
        String contentType,
        long sizeBytes,
        String kind,
        AttachmentScope scope,
        Long requirementId,
        Long acceptanceRecordId,
        Long uploadedBy,
        Instant createdAt) {
}