package com.enterprise.manager.modules.identity.enums;

/**
 * 外部身份提供方/账号来源。
 * 统一映射规则：provider + tenantId + externalUserId -> 内部员工（employeeId），禁止仅凭邮箱自动合并。
 */
public enum ExternalProvider {
    /** 企业微信 */
    WECOM,
    /** 钉钉 */
    DINGTALK,
    /** 飞书 */
    FEISHU,
    /** Keycloak 上游身份代理/联邦身份 */
    KEYCLOAK_UPSTREAM,
    /** HR 主数据 */
    HR,
    /** LDAP / AD */
    LDAP,
    /** Discourse 论坛账号 */
    DISCOURSE,
    OTHER
}
