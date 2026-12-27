package com.enterprise.manager.common.exception;

import org.springframework.http.HttpStatus;

public class UnauthorizedException extends PlatformException {
    public UnauthorizedException(String message) {
        super(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", message);
    }
}
