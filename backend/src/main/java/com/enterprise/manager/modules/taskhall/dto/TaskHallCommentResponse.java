package com.enterprise.manager.modules.taskhall.dto;

import com.enterprise.manager.modules.attachment.api.AttachmentResponse;

import java.time.Instant;
import java.util.List;

/** 悬赏评论视图。 */
public record TaskHallCommentResponse(
        Long id,
        Long authorId,
        String authorName,
        String content,
        Integer rating,
        List<AttachmentResponse> attachments,
        Instant createdAt) {
}
