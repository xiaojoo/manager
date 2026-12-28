package com.enterprise.manager.modules.taskhall.dto;

/** 当前登录者在任务大厅的战绩。 */
public record TaskHallMeResponse(
        Long employeeId,
        String name,
        int rank,
        int points,
        int completedTasks,
        int streakDays,
        String honorTitle,
        long claimedCount,
        long inProgressCount) {
}