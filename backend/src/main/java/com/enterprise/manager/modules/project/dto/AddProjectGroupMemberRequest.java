package com.enterprise.manager.modules.project.dto;

import jakarta.validation.constraints.NotNull;

public record AddProjectGroupMemberRequest(
        @NotNull(message = "请选择要加入项目组的员工")
        Long employeeId) {
}
