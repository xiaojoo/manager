package com.enterprise.manager.modules.evaluation.dto;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** 整表替换验收清单（清单在提交验收后冻结，不可再修改）。 */
public record SaveChecklistRequest(
        @NotNull(message = "清单条目集合不能为空（清空请传空数组）")
        @Size(max = 50, message = "验收清单最多 50 条")
        List<@Valid ChecklistItemRequest> items) {
}
