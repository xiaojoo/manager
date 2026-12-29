package com.enterprise.manager.modules.taskhall.dto;

import com.enterprise.manager.modules.attachment.api.AttachmentResponse;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** 任务大厅悬赏卡片 / 详情视图。 */
public record TaskHallTaskResponse(
        Long id,
        String title,
        String summary,
        String description,
        List<String> requirements,
        String category,
        String categoryLabel,
        String rarity,
        String rarityLabel,
        int rewardPoints,
        String rewardTitle,
        LocalDate deadline,
        long remainingDays,
        String status,
        String statusLabel,
        String issuerName,
        Long claimerId,
        String claimerName,
        Instant claimedAt,
        Instant completedAt,
        boolean claimedByMe,
        boolean claimable,
        boolean issuedByMe,
        String submissionNote,
        Instant submittedAt,
        String reviewNote,
        Integer reviewScore,
        Instant reviewedAt,
        Instant closedAt,
        boolean commentsClosed,
        boolean canManageComments,
        List<AttachmentResponse> attachments,
        List<TaskHallEventResponse> events,
        List<TaskHallCommentResponse> comments) {
}