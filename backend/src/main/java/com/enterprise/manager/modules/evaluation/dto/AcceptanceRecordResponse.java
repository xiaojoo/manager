package com.enterprise.manager.modules.evaluation.dto;

import com.enterprise.manager.modules.attachment.api.AttachmentResponse;
import com.enterprise.manager.modules.evaluation.enums.AcceptanceConclusion;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;

public record AcceptanceRecordResponse(
        Long id,
        Long requirementId,
        Long reviewerId,
        String reviewerName,
        int reviewRound,
        AcceptanceConclusion conclusion,
        int qualityScore,
        BigDecimal completionPercent,
        String commentText,
        Instant createdAt,
        List<AttachmentResponse> attachments) {
}
