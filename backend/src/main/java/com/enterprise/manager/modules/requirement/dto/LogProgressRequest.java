package com.enterprise.manager.modules.requirement.dto;

import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.math.BigDecimal;

/** 登记实际投入工时（累加到已投入工时）。 */
public record LogProgressRequest(
        @NotNull(message = "工时不能为空")
        @DecimalMin(value = "0.25", message = "单次登记工时不少于 0.25 小时")
        @DecimalMax(value = "24.0", message = "单次登记工时不超过 24 小时")
        BigDecimal hours,

        @Size(max = 500, message = "进度说明不超过 500 字")
        String note) {
}
