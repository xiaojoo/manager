package com.enterprise.manager.common.exception;

import org.springframework.http.HttpStatus;

public class ConflictException extends PlatformException {
    public ConflictException(String message) {
        super(HttpStatus.CONFLICT, "CONFLICT", message);
    }
}
