package com.enterprise.manager.modules.requirement.dto;

import jakarta.validation.constraints.NotNull;

public record AssignRequirementRequest(
        @NotNull(message = "执行人不能为空")
        Long assigneeId) {
}
