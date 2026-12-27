package com.enterprise.manager.modules.notification.service;

import com.enterprise.manager.modules.notification.config.DiscourseProperties;
import com.enterprise.manager.modules.notification.dto.DiscourseGroupSyncPayload;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.HttpStatusCode;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientResponseException;

import java.util.Locale;
import java.util.Map;

/**
 * Discourse 项目群组同步客户端（由 Outbox 调度器调用，失败会触发重试）。
 * 约定：群组名为 {@code groupPrefix + 项目编码小写}；论坛用户名默认取员工号小写（需与 Discourse 侧 OIDC 用户名一致）。
 * 未启用集成时为空操作（事件仍正常记录并标记已投递），便于本地演示不依赖论坛实例。
 */
@Component
public class DiscourseGroupSyncClient {

    private static final Logger log = LoggerFactory.getLogger(DiscourseGroupSyncClient.class);
    private static final ParameterizedTypeReference<Map<String, Object>> MAP_TYPE =
            new ParameterizedTypeReference<>() {
            };

    private final DiscourseProperties properties;

    public DiscourseGroupSyncClient(DiscourseProperties properties) {
        this.properties = properties;
    }

    public void syncMembership(DiscourseGroupSyncPayload payload) {
        if (!properties.isEnabled()) {
            log.debug("Discourse 集成未启用，跳过群组同步：project={}, employeeNo={}, changeType={}",
                    payload.projectCode(), payload.employeeNo(), payload.changeType());
            return;
        }
        if (properties.getApiKey() == null || properties.getApiKey().isBlank()) {
            throw new IllegalStateException("Discourse 集成已启用但未配置 API Key");
        }
        String groupName = properties.getGroupPrefix() + payload.projectCode().toLowerCase(Locale.ROOT);
        String username = payload.employeeNo().toLowerCase(Locale.ROOT);
        RestClient client = RestClient.builder()
                .baseUrl(properties.getBaseUrl())
                .defaultHeader("Api-Username", properties.getApiUsername())
                .defaultHeader("Api-Key", properties.getApiKey())
                .defaultHeader("Content-Type", "application/json")
                .build();

        Long groupId = findGroupId(client, groupName);
        if (groupId == null) {
            try {
                client.post().uri("/admin/groups.json").body(Map.of("group", Map.of("name", groupName)))
                        .retrieve().toBodilessEntity();
            } catch (RestClientResponseException ex) {
                // 并发创建时可能已存在，后续重新查询群组 ID
                log.debug("创建 Discourse 群组 {} 返回 {}：{}", groupName, ex.getStatusCode().value(),
                        ex.getResponseBodyAsString());
            }
            groupId = findGroupId(client, groupName);
        }
        if (groupId == null) {
            throw new IllegalStateException("无法在 Discourse 创建或定位项目群组：" + groupName);
        }

        if ("REMOVED".equalsIgnoreCase(payload.changeType())) {
            try {
                client.delete().uri("/admin/groups/{groupId}/members/{username}.json", groupId, username)
                        .retrieve().toBodilessEntity();
            } catch (RestClientResponseException ex) {
                if (ex.getStatusCode().value() != 404) {
                    throw ex;
                }
            }
        } else {
            client.put().uri("/admin/groups/{groupId}/members.json", groupId)
                    .body(Map.of("usernames", username))
                    .retrieve().toBodilessEntity();
        }
    }

    private Long findGroupId(RestClient client, String groupName) {
        try {
            Map<String, Object> body = client.get().uri("/groups/{groupName}.json", groupName)
                    .retrieve().body(MAP_TYPE);
            if (body != null && body.get("group") instanceof Map<?, ?> group
                    && group.get("id") instanceof Number id) {
                return id.longValue();
            }
            return null;
        } catch (RestClientResponseException ex) {
            HttpStatusCode status = ex.getStatusCode();
            if (status.value() == 404) {
                return null;
            }
            throw ex;
        }
    }
}
