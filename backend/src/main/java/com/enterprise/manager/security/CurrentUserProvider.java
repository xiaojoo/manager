package com.enterprise.manager.security;

import com.enterprise.manager.common.exception.UnauthorizedException;
import com.enterprise.manager.modules.identity.api.EmployeeRef;
import com.enterprise.manager.modules.identity.api.IdentityQueryApi;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

/** 从 SecurityContext 读取当前登录员工；兼容 dev 模式（CurrentUser 主体）与 OIDC 模式（JWT 主体）。 */
@Component
public class CurrentUserProvider {

    private final IdentityQueryApi identityQueryApi;

    public CurrentUserProvider(IdentityQueryApi identityQueryApi) {
        this.identityQueryApi = identityQueryApi;
    }

    public CurrentUser require() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
            throw new UnauthorizedException("未登录或登录已失效");
        }
        if (auth.getPrincipal() instanceof CurrentUser user) {
            return user;
        }
        return identityQueryApi.findByEmployeeNo(auth.getName())
                .filter(EmployeeRef::active)
                .map(e -> new CurrentUser(e.id(), e.employeeNo(), e.name(), e.platformRoles()))
                .orElseThrow(() -> new UnauthorizedException("员工账号不存在或已停用"));
    }
}
