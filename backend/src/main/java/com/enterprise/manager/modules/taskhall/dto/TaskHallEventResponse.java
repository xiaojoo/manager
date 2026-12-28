package com.enterprise.manager.modules.taskhall.dto;

import java.time.Instant;

/** 任务大厅交互动态视图。 */
public record TaskHallEventResponse(
        Long id,
        String type,
        String typeLabel,
        Long actorId,
        String actorName,
        String content,
        Instant createdAt) {
}