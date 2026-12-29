package com.enterprise.manager.modules.project.api;

import com.enterprise.manager.modules.project.enums.ProjectStatus;

/** 跨模块只读项目视图。 */
public record ProjectRef(Long id, String code, String name, ProjectStatus status, String projectGroupName) {
}
