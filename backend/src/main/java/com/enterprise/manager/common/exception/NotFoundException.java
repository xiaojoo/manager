package com.enterprise.manager.common.exception;

import org.springframework.http.HttpStatus;

public class NotFoundException extends PlatformException {
    public NotFoundException(String message) {
        super(HttpStatus.NOT_FOUND, "NOT_FOUND", message);
    }
}
