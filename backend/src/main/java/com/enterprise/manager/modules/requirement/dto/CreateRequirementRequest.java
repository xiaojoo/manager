package com.enterprise.manager.modules.requirement.dto;

import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;
import java.util.List;

public record CreateRequirementRequest(
        @NotNull(message = "所属项目不能为空")
        Long projectId,

        @NotBlank(message = "需求标题不能为空")
        @Size(max = 160, message = "需求标题不超过 160 字")
        String title,

        @Size(max = 4000, message = "需求描述不超过 4000 字")
        String description,

        @NotNull(message = "需求类型不能为空")
        RequirementType requirementType,

        @NotNull(message = "优先级不能为空")
        RequirementPriority priority,

        Long businessOwnerId,

        LocalDate dueDate,

        @Size(max = 4000, message = "验收标准不超过 4000 字")
        String acceptanceCriteria,

        /** 上级任务 ID（可选），用于建立主子任务层级。 */
        Long parentRequirementId,

        @Size(max = 10, message = "单次最多上传 10 个附件")
        List<Long> attachmentIds) {

    /** 兼容未指定上级任务的旧调用。 */
    public CreateRequirementRequest(Long projectId, String title, String description, RequirementType requirementType,
                                    RequirementPriority priority, Long businessOwnerId, LocalDate dueDate,
                                    String acceptanceCriteria, List<Long> attachmentIds) {
        this(projectId, title, description, requirementType, priority, businessOwnerId, dueDate, acceptanceCriteria,
                null, attachmentIds);
    }
}
