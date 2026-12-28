package com.enterprise.manager.modules.taskhall.dto;

/** 任务大厅顶部统计。 */
public record TaskHallStatsResponse(
        int totalCount,
        int openCount,
        int claimedCount,
        int doneCount,
        long openRewardPoints) {
}