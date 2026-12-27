package com.enterprise.manager.security;

import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * 本地开发用认证过滤器：读取 {@code X-Dev-User}（员工号）并加载员工及其平台角色。
 * 仅在 {@code app.security.mode=dev} 时装配；生产环境（oidc）使用 Keycloak JWT。
 */
public class DevHeaderAuthenticationFilter extends OncePerRequestFilter {

    public static final String HEADER = "X-Dev-User";

    private final IdentityQueryApi identityQueryApi;
    private final SecurityProperties properties;

    public DevHeaderAuthenticationFilter(IdentityQueryApi identityQueryApi, SecurityProperties properties) {
        this.identityQueryApi = identityQueryApi;
        this.properties = properties;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {
        if (SecurityContextHolder.getContext().getAuthentication() == null) {
            String employeeNo = request.getHeader(HEADER);
            if (employeeNo == null || employeeNo.isBlank()) {
                employeeNo = properties.getDevDefaultUser();
            }
            Optional<EmployeeRef> refOpt = identityQueryApi.findByEmployeeNo(employeeNo.trim());
            if (refOpt.isPresent() && refOpt.get().active()) {
                EmployeeRef ref = refOpt.get();
                CurrentUser user = new CurrentUser(ref.id(), ref.employeeNo(), ref.name(), ref.platformRoles());
                List<SimpleGrantedAuthority> authorities = new ArrayList<>();
                authorities.add(new SimpleGrantedAuthority("ROLE_USER"));
                user.platformRoles().forEach(role -> authorities.add(new SimpleGrantedAuthority("ROLE_" + role.name())));
                UsernamePasswordAuthenticationToken authentication =
                        new UsernamePasswordAuthenticationToken(user, null, authorities);
                authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                SecurityContextHolder.getContext().setAuthentication(authentication);
            }
        }
        filterChain.doFilter(request, response);
    }
}
