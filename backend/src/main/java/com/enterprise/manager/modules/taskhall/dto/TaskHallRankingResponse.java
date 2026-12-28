package com.enterprise.manager.modules.taskhall.dto;

/** 天骄榜行。 */
public record TaskHallRankingResponse(
        int rank,
        Long employeeId,
        String name,
        String employeeTitle,
        int points,
        int completedTasks,
        int streakDays,
        String honorTitle,
        boolean isMe) {
}