package com.enterprise.manager;

import com.enterprise.manager.modules.identity.entity.Department;
import com.enterprise.manager.modules.identity.entity.Employee;
import com.enterprise.manager.modules.identity.repository.DepartmentRepository;
import com.enterprise.manager.modules.identity.repository.EmployeeRepository;
import com.enterprise.manager.security.PlatformRole;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Map;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 岗位与平台角色权限点配置：目录初始化、权限校验、整体保存、默认岗位兜底、审计留痕。
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class PermissionConfigIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private DepartmentRepository departmentRepository;

    @Autowired
    private EmployeeRepository employeeRepository;

    @BeforeEach
    void ensureActors() {
        if (employeeRepository.findByEmployeeNo("PERMADMIN").isPresent()) {
            return;
        }
        Department dept = departmentRepository.save(new Department("PERMDEPT", "权限测试部", null));
        Employee admin = new Employee("PERMADMIN", "权限管理员", "permadmin@example.com", "平台管理员", dept.getId());
        admin.setPlatformRoles(Set.of(PlatformRole.PLATFORM_ADMIN, PlatformRole.ORG_ADMIN));
        employeeRepository.save(admin);

        Employee orgAdmin = new Employee("PERMORG", "权限组织管理员", "permorg@example.com", "组织管理员", dept.getId());
        orgAdmin.setPlatformRoles(Set.of(PlatformRole.ORG_ADMIN));
        employeeRepository.save(orgAdmin);

        employeeRepository.save(new Employee("PERMDEV", "权限普通员工", "permdev@example.com", "权限测试岗位", dept.getId()));
    }

    @Test
    void configIsSeededAndOnlyAdminsCanModify() throws Exception {
        // 登录用户均可读取权限点目录与配置
        String initial = ok(perform(get("/api/permission-config"), "PERMDEV")
                .andExpect(jsonPath("$.data.points.length()").value(22))
                .andExpect(jsonPath("$.data.roles.length()").value(2)));
        List<String> titles = JsonPath.read(initial, "$.data.jobs[*].title");
        assertThat(titles).contains("后端工程师", "产品经理", "权限测试岗位");
        List<String> defaultCodes = JsonPath.read(initial, "$.data.defaultJobPermissionCodes");
        assertThat(defaultCodes).contains("REQ_CREATE", "PROJECT_VIEW");
        assertThat(jobCodes(initial, "权限测试岗位")).isEmpty();

        // 普通员工不可修改岗位或平台角色权限
        perform(put("/api/permission-config/jobs").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"权限测试岗位\",\"permissionCodes\":[\"REQ_CREATE\"]}"), "PERMDEV")
                .andExpect(status().isForbidden());
        perform(put("/api/permission-config/platform-roles/PLATFORM_ADMIN").contentType(MediaType.APPLICATION_JSON)
                .content("{\"permissionCodes\":[\"ROLE_MANAGE\"]}"), "PERMDEV")
                .andExpect(status().isForbidden());

        // 组织管理员可修改岗位权限，但不可修改平台角色权限
        perform(put("/api/permission-config/platform-roles/PLATFORM_ADMIN").contentType(MediaType.APPLICATION_JSON)
                .content("{\"permissionCodes\":[\"ROLE_MANAGE\"]}"), "PERMORG")
                .andExpect(status().isForbidden());

        // 未知权限点 / 缺少字段校验
        perform(put("/api/permission-config/jobs").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"权限测试岗位\",\"permissionCodes\":[\"NOT_EXISTS\"]}"), "PERMORG")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("存在未知的权限点：NOT_EXISTS"));
        perform(put("/api/permission-config/jobs").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":\"权限测试岗位\"}"), "PERMORG")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"));

        // 组织管理员保存岗位权限（按权限点目录顺序返回），再次保存覆盖（新增 + 删除同事务）
        String saved = ok(perform(put("/api/permission-config/jobs").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"title":"权限测试岗位","permissionCodes":["CODE_UPLOAD","REQ_CREATE"]}
                        """), "PERMORG"));
        Map<String, Object> testJob = job(saved, "权限测试岗位");
        assertThat((Number) testJob.get("employeeCount")).isEqualTo(1);
        assertThat(jobCodes(saved, "权限测试岗位")).containsExactly("REQ_CREATE", "CODE_UPLOAD");

        String shrunk = ok(perform(put("/api/permission-config/jobs").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"title":"权限测试岗位","permissionCodes":["CODE_UPLOAD"]}
                        """), "PERMORG"));
        assertThat(jobCodes(shrunk, "权限测试岗位")).containsExactly("CODE_UPLOAD");
        String reread = ok(perform(get("/api/permission-config"), "PERMDEV"));
        assertThat(jobCodes(reread, "权限测试岗位")).containsExactly("CODE_UPLOAD");

        // 默认岗位（title 为空）可清空并恢复
        String clearedDefault = ok(perform(put("/api/permission-config/jobs").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":null,\"permissionCodes\":[]}"), "PERMORG"));
        assertThat(JsonPath.<List<String>>read(clearedDefault, "$.data.defaultJobPermissionCodes")).isEmpty();
        String restoredDefault = ok(perform(put("/api/permission-config/jobs").contentType(MediaType.APPLICATION_JSON)
                .content("{\"title\":null,\"permissionCodes\":[\"REQ_CREATE\",\"PROJECT_VIEW\"]}"), "PERMORG"));
        assertThat(JsonPath.<List<String>>read(restoredDefault, "$.data.defaultJobPermissionCodes"))
                .containsExactly("REQ_CREATE", "PROJECT_VIEW");

        // 平台角色权限仅平台管理员可保存
        String savedRole = ok(perform(put("/api/permission-config/platform-roles/ORG_ADMIN")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"permissionCodes":["AUDIT_VIEW","ORG_DEPARTMENT_MANAGE"]}
                        """), "PERMADMIN"));
        assertThat(roleCodes(savedRole, "ORG_ADMIN")).containsExactly("ORG_DEPARTMENT_MANAGE", "AUDIT_VIEW");
        perform(put("/api/permission-config/platform-roles/NOT_A_ROLE").contentType(MediaType.APPLICATION_JSON)
                .content("{\"permissionCodes\":[]}"), "PERMADMIN")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("未知的平台角色：NOT_A_ROLE"));

        // 审计留痕
        String audits = ok(perform(get("/api/audit-logs").param("resourceType", "PERMISSION_CONFIG")
                .param("size", "20"), "PERMADMIN"));
        List<String> actions = JsonPath.read(audits, "$.data.items[*].action");
        assertThat(actions).contains("JOB_PERMISSIONS_UPDATED", "PLATFORM_ROLE_PERMISSIONS_UPDATED");
    }

    @SuppressWarnings("unchecked")
    private static List<String> jobCodes(String json, String title) {
        List<Map<String, Object>> jobs = JsonPath.read(json, "$.data.jobs");
        return jobs.stream()
                .filter(item -> title.equals(item.get("title")))
                .map(item -> (List<String>) item.get("permissionCodes"))
                .findFirst()
                .orElseThrow();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> job(String json, String title) {
        List<Map<String, Object>> jobs = JsonPath.read(json, "$.data.jobs");
        return jobs.stream()
                .filter(item -> title.equals(item.get("title")))
                .findFirst()
                .orElseThrow();
    }

    @SuppressWarnings("unchecked")
    private static List<String> roleCodes(String json, String role) {
        List<Map<String, Object>> roles = JsonPath.read(json, "$.data.roles");
        return roles.stream()
                .filter(item -> role.equals(item.get("role")))
                .map(item -> (List<String>) item.get("permissionCodes"))
                .findFirst()
                .orElseThrow();
    }

    private ResultActions perform(MockHttpServletRequestBuilder builder, String employeeNo) throws Exception {
        if (employeeNo != null) {
            builder.header("X-Dev-User", employeeNo);
        }
        return mockMvc.perform(builder);
    }

    private String ok(ResultActions actions) throws Exception {
        return actions.andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }
}
