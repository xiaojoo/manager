package com.enterprise.manager.common.json;

import org.springframework.stereotype.Component;
import tools.jackson.databind.ObjectMapper;

/** JSON 编解码门面：统一封装 Jackson 3（tools.jackson），便于 Outbox 载荷与快照序列化。 */
@Component
public class JsonCodec {

    private final ObjectMapper objectMapper;

    public JsonCodec(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    public String write(Object value) {
        try {
            return objectMapper.writeValueAsString(value);
        } catch (Exception ex) {
            throw new IllegalStateException("JSON 序列化失败", ex);
        }
    }

    public <T> T read(String json, Class<T> type) {
        try {
            return objectMapper.readValue(json, type);
        } catch (Exception ex) {
            throw new IllegalStateException("JSON 反序列化失败", ex);
        }
    }
}
