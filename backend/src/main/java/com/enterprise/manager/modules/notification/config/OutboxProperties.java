package com.enterprise.manager.modules.notification.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** Outbox 后台投递配置（前缀 app.outbox）。 */
@ConfigurationProperties(prefix = "app.outbox")
public class OutboxProperties {

    /** 是否启用后台投递调度器（未启用时事件仍会写入 outbox_events 表，处于 PENDING）。 */
    private boolean enabled = true;

    /** 调度轮询间隔（毫秒）。 */
    private long pollIntervalMs = 5000;

    /** 最大尝试次数，超过后标记为 FAILED。 */
    private int maxAttempts = 3;

    /** 单次拉取事件数量。 */
    private int batchSize = 20;

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public long getPollIntervalMs() {
        return pollIntervalMs;
    }

    public void setPollIntervalMs(long pollIntervalMs) {
        this.pollIntervalMs = pollIntervalMs;
    }

    public int getMaxAttempts() {
        return maxAttempts;
    }

    public void setMaxAttempts(int maxAttempts) {
        this.maxAttempts = maxAttempts;
    }

    public int getBatchSize() {
        return batchSize;
    }

    public void setBatchSize(int batchSize) {
        this.batchSize = batchSize;
    }
}
