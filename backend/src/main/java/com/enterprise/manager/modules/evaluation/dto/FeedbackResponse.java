package com.enterprise.manager.modules.evaluation.dto;

import java.time.Instant;

public record FeedbackResponse(
        Long id,
        Long requirementId,
        Long requesterId,
        String requesterName,
        int satisfactionScore,
        int timelinessScore,
        String commentText,
        Instant createdAt) {
}
