package com.enterprise.manager.common.api;

import java.time.Instant;
import java.util.Map;

/** 统一错误响应体（HTTP 状态码同时生效）。 */
public record ErrorResponse(String code, String message, Map<String, Object> details, Instant timestamp) {

    public static ErrorResponse of(String code, String message, Map<String, Object> details) {
        return new ErrorResponse(code, message, details == null ? Map.of() : details, Instant.now());
    }
}
