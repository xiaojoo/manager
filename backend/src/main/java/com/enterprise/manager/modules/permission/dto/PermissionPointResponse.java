package com.enterprise.manager.modules.permission.dto;

public record PermissionPointResponse(
        String code,
        String name,
        String category,
        String description,
        int sortOrder) {
}
