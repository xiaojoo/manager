package com.enterprise.manager.modules.project.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateProjectGroupRequest(
        @NotBlank(message = "项目组名称不能为空")
        @Size(max = 100, message = "项目组名称不超过 100 字")
        String name,

        Long parentId) {
}
