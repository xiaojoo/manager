package com.enterprise.manager.modules.project.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProjectRequest(
        @NotBlank(message = "项目名称不能为空")
        @Size(max = 160, message = "项目名称不超过 160 字")
        String name,

        @Size(max = 2000, message = "项目描述不超过 2000 字")
        String description) {
}
