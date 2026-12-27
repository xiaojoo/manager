package com.enterprise.manager.modules.project.dto;

import com.enterprise.manager.modules.project.enums.ProjectRole;
import jakarta.validation.constraints.NotNull;

public record AddMemberRequest(
        @NotNull(message = "员工不能为空")
        Long employeeId,

        @NotNull(message = "项目角色不能为空")
        ProjectRole role) {
}
