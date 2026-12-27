package com.enterprise.manager.security;

/**
 * 平台级治理角色（与项目内角色 {@code ProjectRole} 分离）。
 * 普通员工没有平台级角色，仅以项目成员身份与需求关系参与业务。
 */
public enum PlatformRole {
    /** 平台管理员：全局身份接入、系统配置、审计查询；默认不参与日常需求决策 */
    PLATFORM_ADMIN,
    /** 组织管理员：组织目录、项目管理人员授权、人员停用 */
    ORG_ADMIN
}
