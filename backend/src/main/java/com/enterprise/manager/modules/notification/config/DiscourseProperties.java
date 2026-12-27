package com.enterprise.manager.modules.notification.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Discourse 论坛集成配置（前缀 app.integrations.discourse）。 */
@ConfigurationProperties(prefix = "app.integrations.discourse")
public class DiscourseProperties {

    /** 是否真正调用 Discourse API；关闭时 Outbox 事件仅记录并标记已处理（不发起外部请求）。 */
    private boolean enabled = false;

    private String baseUrl = "http://localhost:3000";

    private String apiUsername = "system";

    private String apiKey = "";

    /** 论坛群组名前缀，例如 project- + 项目编码小写。 */
    private String groupPrefix = "project-";

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public String getBaseUrl() {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl) {
        this.baseUrl = baseUrl;
    }

    public String getApiUsername() {
        return apiUsername;
    }

    public void setApiUsername(String apiUsername) {
        this.apiUsername = apiUsername;
    }

    public String getApiKey() {
        return apiKey;
    }

    public void setApiKey(String apiKey) {
        this.apiKey = apiKey;
    }

    public String getGroupPrefix() {
        return groupPrefix;
    }

    public void setGroupPrefix(String groupPrefix) {
        this.groupPrefix = groupPrefix;
    }
}
