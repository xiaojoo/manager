package com.enterprise.manager.modules.taskhall.dto;

import com.enterprise.manager.modules.taskhall.enums.TaskCategory;
import com.enterprise.manager.modules.taskhall.enums.TaskRarity;
import jakarta.validation.constraints.FutureOrPresent;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDate;

/** 员工发榜请求：任何在职员工都可以发布任务大厅悬赏。 */
public record TaskHallCreateRequest(
        @NotBlank(message = "悬赏标题不能为空")
        @Size(max = 120, message = "悬赏标题不超过 120 字")
        String title,

        @NotBlank(message = "悬赏简介不能为空")
        @Size(max = 240, message = "悬赏简介不超过 240 字")
        String summary,

        @NotBlank(message = "悬赏缘起不能为空")
        @Size(max = 2000, message = "悬赏缘起不超过 2000 字")
        String description,

        @NotBlank(message = "试炼要求不能为空")
        @Size(max = 2000, message = "试炼要求不超过 2000 字")
        String requirements,

        @NotNull(message = "请选择任务类别")
        TaskCategory category,

        @NotNull(message = "请选择悬赏等级")
        TaskRarity rarity,

        @NotNull(message = "请填写功勋奖励")
        @Min(value = 1, message = "功勋奖励至少为 1")
        @Max(value = 99999, message = "功勋奖励不超过 99999")
        Integer rewardPoints,

        @Size(max = 64, message = "称号奖励不超过 64 字")
        String rewardTitle,

        @NotNull(message = "请选择截止日期")
        @FutureOrPresent(message = "截止日期不能早于今天")
        LocalDate deadline) {
}