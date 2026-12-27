package com.enterprise.manager.common.exception;

import org.springframework.http.HttpStatus;

import java.util.Map;

/** 业务异常基类：携带 HTTP 状态、业务错误码与可选详情。 */
public class PlatformException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final Map<String, Object> details;

    public PlatformException(HttpStatus status, String code, String message) {
        this(status, code, message, Map.of());
    }

    public PlatformException(HttpStatus status, String code, String message, Map<String, Object> details) {
        super(message);
        this.status = status;
        this.code = code;
        this.details = details == null ? Map.of() : Map.copyOf(details);
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public Map<String, Object> getDetails() {
        return details;
    }
}
