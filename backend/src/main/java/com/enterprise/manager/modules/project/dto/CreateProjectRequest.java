package com.enterprise.manager.modules.project.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.List;

public record CreateProjectRequest(
        @NotBlank(message = "项目编码不能为空")
        @Pattern(regexp = "[A-Za-z0-9_-]{2,32}", message = "项目编码为 2-32 位字母、数字、下划线或连字符")
        String code,

        @NotBlank(message = "项目名称不能为空")
        @Size(max = 160, message = "项目名称不超过 160 字")
        String name,

        @Size(max = 2000, message = "项目描述不超过 2000 字")
        String description,

        Long projectGroupId,

        @NotNull(message = "初始项目管理员不能为空")
        Long initialAdminId,

        @Size(max = 10, message = "最多上传 10 个附件")
        List<Long> attachmentIds) {

    /** 兼容未指定项目组的旧调用。 */
    public CreateProjectRequest(String code, String name, String description, Long initialAdminId,
                                List<Long> attachmentIds) {
        this(code, name, description, null, initialAdminId, attachmentIds);
    }
}
