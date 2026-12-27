package com.enterprise.manager.modules.evaluation.dto;

public record ChecklistItemResponse(
        Long id,
        Long requirementId,
        String title,
        int weight,
        boolean done,
        int sortOrder) {
}
