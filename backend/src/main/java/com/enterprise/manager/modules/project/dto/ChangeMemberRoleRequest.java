package com.enterprise.manager.modules.project.dto;

import com.enterprise.manager.modules.project.enums.ProjectRole;
import jakarta.validation.constraints.NotNull;

public record ChangeMemberRoleRequest(
        @NotNull(message = "项目角色不能为空")
        ProjectRole role) {
}
