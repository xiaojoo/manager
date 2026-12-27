package com.enterprise.manager.security;

import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.annotation.web.configuration.EnableWebSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * 安全配置：
 * <ul>
 *   <li>dev 模式：{@link DevHeaderAuthenticationFilter} 通过 X-Dev-User 模拟登录（便于本地演示）；</li>
 *   <li>oidc 模式：Spring Security OAuth2 Resource Server 校验 Keycloak 签发的 JWT，
 *       员工号来自 {@code preferred_username}，平台角色以核心系统员工目录为准（不使用令牌里的角色做业务授权）。</li>
 * </ul>
 * 认证只负责“你是谁”；资源级授权（角色 + 资源范围 + 关系）在服务端业务层逐次校验。
 */
@Configuration
@EnableWebSecurity
@EnableMethodSecurity
public class SecurityConfig {

    private final SecurityProperties properties;
    private final IdentityQueryApi identityQueryApi;

    public SecurityConfig(SecurityProperties properties, IdentityQueryApi identityQueryApi) {
        this.properties = properties;
        this.identityQueryApi = identityQueryApi;
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) throws Exception {
        http.csrf(csrf -> csrf.disable());
        http.cors(cors -> cors.configurationSource(corsConfigurationSource()));
        http.sessionManagement(session -> session.sessionCreationPolicy(SessionCreationPolicy.STATELESS));
        http.formLogin(form -> form.disable());
        http.httpBasic(basic -> basic.disable());
        http.logout(logout -> logout.disable());

        http.authorizeHttpRequests(auth -> auth
                .requestMatchers(HttpMethod.OPTIONS, "/**").permitAll()
                .requestMatchers("/actuator/health", "/actuator/health/**", "/actuator/info").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/auth/dev-users").permitAll()
                .requestMatchers("/api/**").authenticated()
                .anyRequest().denyAll());

        http.exceptionHandling(ex -> ex
                .authenticationEntryPoint((request, response, e) ->
                        writeError(response, HttpServletResponse.SC_UNAUTHORIZED, "UNAUTHORIZED", "未登录或登录已失效"))
                .accessDeniedHandler((request, response, e) ->
                        writeError(response, HttpServletResponse.SC_FORBIDDEN, "FORBIDDEN", "无权访问该资源")));

        if (properties.isOidc()) {
            http.oauth2ResourceServer(oauth2 -> oauth2
                    .jwt(jwt -> jwt.jwtAuthenticationConverter(jwtAuthenticationConverter()))
                    .authenticationEntryPoint((request, response, e) ->
                            writeError(response, HttpServletResponse.SC_UNAUTHORIZED, "UNAUTHORIZED", "令牌无效或已过期")));
        } else {
            http.addFilterBefore(new DevHeaderAuthenticationFilter(identityQueryApi, properties),
                    UsernamePasswordAuthenticationFilter.class);
        }
        return http.build();
    }

    @Bean
    public CorsConfigurationSource corsConfigurationSource() {
        CorsConfiguration config = new CorsConfiguration();
        config.setAllowedOrigins(properties.getAllowedOrigins());
        config.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        config.setAllowedHeaders(List.of("*"));
        config.setAllowCredentials(false);
        config.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", config);
        return source;
    }

    /** OIDC：JWT → Authentication，principal name 统一为内部员工号（Keycloak 的 preferred_username）。 */
    private Converter<Jwt, AbstractAuthenticationToken> jwtAuthenticationConverter() {
        return jwt -> {
            String username = jwt.getClaimAsString("preferred_username");
            if (username == null || username.isBlank()) {
                username = jwt.getSubject();
            }
            List<GrantedAuthority> authorities = new ArrayList<>();
            String name = username == null ? jwt.getSubject() : username;
            if (username != null) {
                Optional<EmployeeRef> refOpt = identityQueryApi.findByEmployeeNo(username);
                if (refOpt.isPresent() && refOpt.get().active()) {
                    EmployeeRef employee = refOpt.get();
                    name = employee.employeeNo();
                    authorities.add(new SimpleGrantedAuthority("ROLE_USER"));
                    for (PlatformRole role : employee.platformRoles()) {
                        authorities.add(new SimpleGrantedAuthority("ROLE_" + role.name()));
                    }
                }
            }
            return new JwtAuthenticationToken(jwt, authorities, name);
        };
    }

    private static void writeError(HttpServletResponse response, int status, String code, String message)
            throws IOException {
        response.setStatus(status);
        response.setCharacterEncoding(StandardCharsets.UTF_8.name());
        response.setContentType("application/json;charset=UTF-8");
        response.getWriter().write("{\"code\":\"" + code + "\",\"message\":\"" + message
                + "\",\"details\":{},\"timestamp\":\"" + Instant.now() + "\"}");
    }
}
