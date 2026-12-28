package com.enterprise.manager.modules.taskhall.dto;

import java.util.List;

/** 任务大厅总览响应：任务卡片、天骄榜、统计与我的战绩。 */
public record TaskHallOverviewResponse(
        List<TaskHallTaskResponse> tasks,
        List<TaskHallRankingResponse> rankings,
        TaskHallStatsResponse stats,
        TaskHallMeResponse me) {
}