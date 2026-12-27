package com.enterprise.manager.security;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.ArrayList;
import java.util.List;

@ConfigurationProperties(prefix = "app.security")
public class SecurityProperties {

    /** dev：X-Dev-User 演示身份；oidc：Keycloak 签发的 JWT。 */
    private String mode = "dev";

    /** 允许跨域的前端来源（开发环境 Vite：http://localhost:5173）。 */
    private List<String> allowedOrigins = new ArrayList<>(List.of("http://localhost:5173", "http://127.0.0.1:5173"));

    /** dev 模式下未携带 X-Dev-User 时使用的默认员工号。 */
    private String devDefaultUser = "E1001";

    public boolean isOidc() {
        return "oidc".equalsIgnoreCase(mode);
    }

    public boolean isDev() {
        return !isOidc();
    }

    public String getMode() {
        return mode;
    }

    public void setMode(String mode) {
        this.mode = mode;
    }

    public List<String> getAllowedOrigins() {
        return allowedOrigins;
    }

    public void setAllowedOrigins(List<String> allowedOrigins) {
        this.allowedOrigins = allowedOrigins;
    }

    public String getDevDefaultUser() {
        return devDefaultUser;
    }

    public void setDevDefaultUser(String devDefaultUser) {
        this.devDefaultUser = devDefaultUser;
    }
}
