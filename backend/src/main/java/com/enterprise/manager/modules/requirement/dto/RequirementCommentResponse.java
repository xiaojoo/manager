package com.enterprise.manager.modules.requirement.dto;

import java.time.Instant;

public record RequirementCommentResponse(
        Long id,
        Long requirementId,
        Long authorId,
        String authorName,
        String body,
        Instant createdAt) {
}
