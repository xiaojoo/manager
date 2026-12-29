package com.enterprise.manager;

import com.enterprise.manager.modules.identity.entity.Department;
import com.enterprise.manager.modules.identity.entity.Employee;
import com.enterprise.manager.modules.identity.repository.DepartmentRepository;
import com.enterprise.manager.modules.identity.repository.EmployeeRepository;
import com.enterprise.manager.security.PlatformRole;
import com.jayway.jsonpath.JsonPath;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestInstance;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockMultipartHttpServletRequestBuilder;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;

import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * 平台核心链路集成测试（独立 H2 内存库 + 真实 Spring Security 过滤器链 + 真实服务与事务）：
 * 认证 → 项目与成员规则 → 需求完整工作流 → 评估 / 验收 / 反馈 → 通知 / Outbox / 审计 / 报表。
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@TestInstance(TestInstance.Lifecycle.PER_CLASS)
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class ManagerApiIntegrationTest {

    private static final String ADMIN = "ITADMIN";
    private static final String PM = "ITPM";
    private static final String DEV = "ITDEV";
    private static final String QA = "ITQA";
    private static final String REQ = "ITREQ";
    private static final String OUTSIDER = "ITOUT";

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private DepartmentRepository departmentRepository;

    @Autowired
    private EmployeeRepository employeeRepository;

    private Long adminId;
    private Long pmId;
    private Long devId;
    private Long qaId;
    private Long reqId;
    private Long outsiderId;

    private Long projectId;
    private Long requirementId;

    @BeforeAll
    void bootstrapDirectory() {
        Department department = departmentRepository.save(new Department("ITDEPT", "集成测试部门", null));
        adminId = createEmployee(ADMIN, "测试管理员", department.getId(), Set.of(PlatformRole.PLATFORM_ADMIN, PlatformRole.ORG_ADMIN));
        pmId = createEmployee(PM, "项目经理", department.getId(), Set.of());
        devId = createEmployee(DEV, "开发工程师", department.getId(), Set.of());
        qaId = createEmployee(QA, "验收测试", department.getId(), Set.of());
        reqId = createEmployee(REQ, "需求提出人", department.getId(), Set.of());
        outsiderId = createEmployee(OUTSIDER, "外部员工", department.getId(), Set.of());
    }

    private Long createEmployee(String no, String name, Long departmentId, Set<PlatformRole> roles) {
        Employee employee = new Employee(no, name, no.toLowerCase() + "@example.com", "测试岗位", departmentId);
        employee.setPlatformRoles(roles);
        return employeeRepository.save(employee).getId();
    }

    // ------------------------------------------------------------------ 认证

    @Test
    @Order(1)
    void authenticationUsesDevHeaderAndRejectsAnonymous() throws Exception {
        perform(get("/api/auth/me"), null).andExpect(status().isUnauthorized());
        perform(get("/api/auth/me"), "NOT_EXISTS").andExpect(status().isUnauthorized());

        perform(get("/api/auth/me"), ADMIN)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.employeeNo").value(ADMIN))
                .andExpect(jsonPath("$.data.platformRoles[?(@ == 'PLATFORM_ADMIN')]").exists())
                .andExpect(jsonPath("$.data.authMode").value("dev"));

        perform(get("/api/auth/dev-users"), null)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data[?(@.employeeNo == '" + ADMIN + "')]").exists());
    }

    // ------------------------------------------------------------------ 项目与成员

    @Test
    @Order(2)
    void projectCreationAndMemberRules() throws Exception {
        // 普通员工不能创建项目（仅组织管理员）
        perform(post("/api/projects").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"code":"ITPORTAL","name":"集成测试项目","description":"desc","initialAdminId":%d}
                        """.formatted(pmId)), PM)
                .andExpect(status().isForbidden());

        // 新建项目时可先上传项目资料文档，再绑定到项目
        byte[] projectBriefBytes = "%PDF-1.4 project brief".getBytes(StandardCharsets.UTF_8);
        String projectUpload = ok(perform(multipart("/api/attachments")
                .file(new MockMultipartFile("file", "项目立项说明.pdf", "application/pdf", projectBriefBytes))
                .param("scope", "PROJECT"), ADMIN)
                .andExpect(jsonPath("$.data.kind").value("DOCUMENT"))
                .andExpect(jsonPath("$.data.scope").value("PROJECT")));
        Long projectAttachmentId = longValue(projectUpload, "$.data.id");

        String created = ok(perform(post("/api/projects").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"code":"ITPORTAL","name":"集成测试项目","description":"集成测试用项目","initialAdminId":%d,
                         "attachmentIds":[%d]}
                        """.formatted(pmId, projectAttachmentId)), ADMIN)
                .andExpect(jsonPath("$.data.code").value("ITPORTAL"))
                .andExpect(jsonPath("$.data.attachments.length()").value(1))
                .andExpect(jsonPath("$.data.attachments[0].originalName").value("项目立项说明.pdf")));
        projectId = longValue(created, "$.data.id");
        byte[] projectBriefDownloaded = mockMvc.perform(get("/api/attachments/{id}/content", projectAttachmentId)
                        .header("X-Dev-User", PM))
                .andExpect(status().isOk())
                .andExpect(content().contentType("application/pdf"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(projectBriefDownloaded).isEqualTo(projectBriefBytes);
        perform(get("/api/attachments/{id}/content", projectAttachmentId), OUTSIDER).andExpect(status().isForbidden());
        // 初始项目管理员由组织管理员授权；创建者本人不是项目成员，myRole 为空
        perform(get("/api/projects/{id}", projectId), PM)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.myRole").value("PROJECT_ADMIN"))
                .andExpect(jsonPath("$.data.canManageMembers").value(true))
                .andExpect(jsonPath("$.data.canEditProject").value(true))
                .andExpect(jsonPath("$.data.attachments.length()").value(1));
        perform(get("/api/projects/{id}", projectId), ADMIN)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.canEditProject").value(true));

        // 治理管理员可修改项目基本信息并追加项目资料附件；非成员仍不可修改
        byte[] projectExtraBytes = "项目补充说明".getBytes(StandardCharsets.UTF_8);
        String projectExtraUpload = ok(perform(multipart("/api/attachments")
                .file(new MockMultipartFile("file", "项目补充说明.txt", "text/plain", projectExtraBytes))
                .param("scope", "PROJECT"), ADMIN));
        Long projectExtraId = longValue(projectExtraUpload, "$.data.id");
        ok(perform(put("/api/projects/{id}", projectId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"name":"集成测试项目（已更新）","description":"更新后的项目描述","attachmentIds":[%d]}
                        """.formatted(projectExtraId)), ADMIN)
                .andExpect(jsonPath("$.data.name").value("集成测试项目（已更新）"))
                .andExpect(jsonPath("$.data.description").value("更新后的项目描述"))
                .andExpect(jsonPath("$.data.attachments.length()").value(2)));
        perform(put("/api/projects/{id}", projectId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"name":"无权修改","description":"x"}
                        """), OUTSIDER)
                .andExpect(status().isForbidden());

        // 项目经理添加成员
        addMember(REQ, "EXECUTOR");
        addMember(DEV, "EXECUTOR");
        addMember(QA, "ACCEPTOR");

        // 重复添加 → 409；非管理角色添加成员 → 403
        perform(post("/api/projects/{id}/members", projectId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"employeeId":%d,"role":"EXECUTOR"}
                        """.formatted(devId)), PM)
                .andExpect(status().isConflict());
        perform(post("/api/projects/{id}/members", projectId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"employeeId":%d,"role":"EXECUTOR"}
                        """.formatted(outsiderId)), REQ)
                .andExpect(status().isForbidden());

        // 项目须始终保留至少一名项目管理员：唯一管理员不能把自己移除
        perform(deleteMember(projectId, pmId), PM).andExpect(status().isConflict());

        // 非成员无权查看项目详情
        perform(get("/api/projects/{id}", projectId), OUTSIDER).andExpect(status().isForbidden());
        // 非成员看不到任何项目
        String outsiderProjects = ok(perform(get("/api/projects"), OUTSIDER));
        assertThat(JsonPath.<List<?>>read(outsiderProjects, "$.data")).isEmpty();
    }

    private void addMember(String employeeNo, String role) throws Exception {
        Long employeeId = switch (employeeNo) {
            case REQ -> reqId;
            case DEV -> devId;
            case QA -> qaId;
            default -> throw new IllegalArgumentException(employeeNo);
        };
        perform(post("/api/projects/{id}/members", projectId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"employeeId":%d,"role":"%s"}
                        """.formatted(employeeId, role)), PM)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.role").value(role));
    }

    // ------------------------------------------------------------------ 需求工作流 + 评估验收

    @Test
    @Order(3)
    void requirementWorkflowWithEvaluationAcceptanceAndFeedback() throws Exception {
        // 1. 提出人先上传新建需求附件，再创建需求草稿并绑定附件
        byte[] pngBytes = new byte[]{(byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 1, 2, 3};
        perform(multipart("/api/attachments")
                .file(new MockMultipartFile("file", "run.exe", "application/octet-stream", new byte[]{1}))
                .param("scope", "REQUIREMENT"), REQ)
                .andExpect(status().isBadRequest());
        String reqUpload = ok(perform(multipart("/api/attachments")
                .file(new MockMultipartFile("file", "需求说明.png", "image/png", pngBytes))
                .param("scope", "REQUIREMENT"), REQ)
                .andExpect(jsonPath("$.data.kind").value("IMAGE"))
                .andExpect(jsonPath("$.data.scope").value("REQUIREMENT"))
                .andExpect(jsonPath("$.data.originalName").value("需求说明.png")));
        Long reqAttachmentId = longValue(reqUpload, "$.data.id");

        String created = ok(perform(post("/api/requirements").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"projectId":%d,"title":"集成测试需求：统一登录","description":"端到端验证需求工作流",
                         "requirementType":"FEATURE","priority":"HIGH","businessOwnerId":%d,
                         "dueDate":"2027-01-15","acceptanceCriteria":"登录可用","attachmentIds":[%d]}
                        """.formatted(projectId, reqId, reqAttachmentId)), REQ)
                .andExpect(jsonPath("$.data.status").value("DRAFT"))
                .andExpect(jsonPath("$.data.attachments.length()").value(1))
                .andExpect(jsonPath("$.data.attachments[0].originalName").value("需求说明.png"))
                .andExpect(jsonPath("$.data.attachments[0].requirementId").isNumber())
                .andExpect(jsonPath("$.data.viewerActions[?(@ == 'SUBMIT')]").exists()));
        requirementId = longValue(created, "$.data.id");
        byte[] downloaded = mockMvc.perform(get("/api/attachments/{id}/content", reqAttachmentId)
                        .header("X-Dev-User", REQ))
                .andExpect(status().isOk())
                .andExpect(content().contentType("image/png"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(downloaded).isEqualTo(pngBytes);
        perform(get("/api/attachments/{id}/content", reqAttachmentId), OUTSIDER).andExpect(status().isForbidden());

        // 2. 非参与方（同项目执行人但不是提出人）不能提交 → 403
        perform(post("/api/requirements/{id}/submit", requirementId), DEV).andExpect(status().isForbidden());
        // 3. 提出人提交 → SUBMITTED
        ok(perform(post("/api/requirements/{id}/submit", requirementId), REQ)
                .andExpect(jsonPath("$.data.status").value("SUBMITTED")));
        // 4. 非 lead 不能分诊；项目经理分诊 → TRIAGE → 接受到池 → OPEN
        perform(post("/api/requirements/{id}/triage", requirementId), DEV).andExpect(status().isForbidden());
        ok(perform(post("/api/requirements/{id}/triage", requirementId), PM)
                .andExpect(jsonPath("$.data.status").value("TRIAGE")));
        ok(perform(post("/api/requirements/{id}/accept-pool", requirementId), PM)
                .andExpect(jsonPath("$.data.status").value("OPEN")));

        // 5. 非执行人角色不能领取；执行人原子领取成功；再次领取 → 409
        perform(post("/api/requirements/{id}/claim", requirementId), QA).andExpect(status().isForbidden());
        ok(perform(post("/api/requirements/{id}/claim", requirementId), DEV)
                .andExpect(jsonPath("$.data.status").value("IN_PROGRESS"))
                .andExpect(jsonPath("$.data.assigneeId").value(devId)));
        perform(post("/api/requirements/{id}/claim", requirementId), REQ).andExpect(status().isConflict());

        // 6. 实施前评估已不可维护（需求已进入进行中）→ 409
        perform(put("/api/requirements/{id}/evaluation", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"businessValue":4,"urgency":3,"effortDays":2.5}
                        """), REQ).andExpect(status().isConflict());

        // 7. 验收清单：执行人维护加权清单，完成度按权重自动计算
        ok(perform(put("/api/requirements/{id}/checklist", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"items":[{"title":"登录页可用","weight":40,"done":true,"sortOrder":0},
                                  {"title":"单点登录验证","weight":60,"done":false,"sortOrder":1}]}
                        """), DEV)
                .andExpect(jsonPath("$.data.completionPercent").value(40.0))
                .andExpect(jsonPath("$.data.totalWeight").value(100))
                .andExpect(jsonPath("$.data.doneWeight").value(40)));

        // 8. 登记工时并提交验收
        ok(perform(post("/api/requirements/{id}/progress", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"hours":2.5,"note":"完成登录页开发"}
                        """), DEV)
                .andExpect(jsonPath("$.data.spentHours").value(2.5)));
        ok(perform(post("/api/requirements/{id}/submit-acceptance", requirementId), DEV)
                .andExpect(jsonPath("$.data.status").value("IN_REVIEW")));

        // 9. 待验收后清单冻结 → 409
        perform(put("/api/requirements/{id}/checklist", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"items":[{"title":"登录页可用","weight":100,"done":true,"sortOrder":0}]}
                        """), DEV).andExpect(status().isConflict());

        // 10. 退回返工必须填写意见 → 400；验收人退回返工 → REWORK
        perform(post("/api/requirements/{id}/acceptance", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"conclusion":"REWORK","qualityScore":3}
                        """), QA).andExpect(status().isBadRequest());
        ok(perform(post("/api/requirements/{id}/acceptance", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"conclusion":"REWORK","qualityScore":3,"comment":"单点登录尚未验证，请补齐"}
                        """), QA)
                .andExpect(jsonPath("$.data.acceptanceRecords[0].conclusion").value("REWORK"))
                .andExpect(jsonPath("$.data.acceptanceRecords[0].reviewRound").value(1)));
        // 返工后可继续维护清单并再次提交验收
        ok(perform(put("/api/requirements/{id}/checklist", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"items":[{"title":"登录页可用","weight":40,"done":true,"sortOrder":0},
                                  {"title":"单点登录验证","weight":60,"done":true,"sortOrder":1}]}
                        """), DEV)
                .andExpect(jsonPath("$.data.completionPercent").value(100.0)));
        ok(perform(post("/api/requirements/{id}/submit-acceptance", requirementId), DEV)
                .andExpect(jsonPath("$.data.status").value("IN_REVIEW")));
        // 非验收角色不能提交验收结论 → 403
        perform(post("/api/requirements/{id}/acceptance", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"conclusion":"PASS","qualityScore":4}
                        """), DEV).andExpect(status().isForbidden());
        // 验收通过时上传图片/文档附件，绑定到本轮验收记录并可被项目成员下载
        byte[] reportBytes = "%PDF-1.4 acceptance report".getBytes(StandardCharsets.UTF_8);
        String accUpload = ok(perform(multipart("/api/attachments")
                .file(new MockMultipartFile("file", "验收报告.pdf", "application/pdf", reportBytes))
                .param("scope", "ACCEPTANCE"), QA)
                .andExpect(jsonPath("$.data.kind").value("DOCUMENT"))
                .andExpect(jsonPath("$.data.scope").value("ACCEPTANCE")));
        Long accAttachmentId = longValue(accUpload, "$.data.id");
        String accepted = ok(perform(post("/api/requirements/{id}/acceptance", requirementId)
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"conclusion":"PASS","qualityScore":5,"comment":"测试通过，附验收报告","attachmentIds":[%d]}
                        """.formatted(accAttachmentId)), QA)
                .andExpect(jsonPath("$.data.acceptanceRecords.length()").value(2))
                .andExpect(jsonPath("$.data.acceptanceRecords[0].reviewRound").value(2))
                .andExpect(jsonPath("$.data.acceptanceRecords[0].attachments.length()").value(1))
                .andExpect(jsonPath("$.data.acceptanceRecords[0].attachments[0].originalName").value("验收报告.pdf")));
        assertThat(accepted).contains("验收报告.pdf");
        byte[] reportDownloaded = mockMvc.perform(get("/api/attachments/{id}/content", accAttachmentId)
                        .header("X-Dev-User", REQ))
                .andExpect(status().isOk())
                .andExpect(content().contentType("application/pdf"))
                .andReturn().getResponse().getContentAsByteArray();
        assertThat(reportDownloaded).isEqualTo(reportBytes);
        perform(get("/api/attachments/{id}/content", accAttachmentId), OUTSIDER).andExpect(status().isForbidden());

        // 11. 需求已变为 DONE；仅提出人可反馈，且每个需求仅一次
        ok(perform(get("/api/requirements/{id}", requirementId), REQ)
                .andExpect(jsonPath("$.data.status").value("DONE"))
                .andExpect(jsonPath("$.data.completedAt").isNotEmpty()));
        perform(post("/api/requirements/{id}/feedback", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"satisfactionScore":5,"timelinessScore":4,"comment":"很满意"}
                        """), DEV).andExpect(status().isForbidden());
        ok(perform(post("/api/requirements/{id}/feedback", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"satisfactionScore":5,"timelinessScore":4,"comment":"很满意"}
                        """), REQ)
                .andExpect(jsonPath("$.data.feedback.satisfactionScore").value(5)));
        perform(post("/api/requirements/{id}/feedback", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"satisfactionScore":4,"timelinessScore":4}
                        """), REQ).andExpect(status().isConflict());
    }

    // ------------------------------------------------------------------ 通知 / Outbox / 审计 / 报表

    @Test
    @Order(4)
    void notificationsOutboxAuditAndReport() throws Exception {
        // 站内通知：提出人应收到流转通知，可标记已读
        String unreadBefore = ok(perform(get("/api/notifications/unread-count"), REQ));
        long before = ((Number) JsonPath.read(unreadBefore, "$.data.count")).longValue();
        assertThat(before).isPositive();

        String listJson = ok(perform(get("/api/notifications").param("size", "5"), REQ)
                .andExpect(jsonPath("$.data.total").isNumber()));
        Long notificationId = longValue(listJson, "$.data.items[0].id");
        ok(perform(post("/api/notifications/{id}/read", notificationId), REQ));
        long afterOne = ((Number) JsonPath.read(ok(perform(get("/api/notifications/unread-count"), REQ)), "$.data.count")).longValue();
        assertThat(afterOne).isEqualTo(before - 1);
        ok(perform(post("/api/notifications/read-all"), REQ));
        long afterAll = ((Number) JsonPath.read(ok(perform(get("/api/notifications/unread-count"), REQ)), "$.data.count")).longValue();
        assertThat(afterAll).isZero();

        // Outbox：成员变更产生 discourse.group.sync 待投递事件（测试环境关闭了调度器）
        perform(get("/api/admin/outbox"), PM).andExpect(status().isForbidden());
        String outbox = ok(perform(get("/api/admin/outbox").param("size", "50"), ADMIN));
        List<String> payloads = JsonPath.read(outbox, "$.data.items[*].payload");
        assertThat(payloads).anyMatch(p -> p.contains("ITPORTAL"));
        List<String> statuses = JsonPath.read(outbox, "$.data.items[*].status");
        assertThat(statuses).contains("PENDING");
        long outboxId = longValue(outbox, "$.data.items[0].id");
        // 待投递状态无需重试 → 409
        perform(post("/api/admin/outbox/{id}/retry", outboxId), ADMIN).andExpect(status().isConflict());

        // 审计：仅治理管理员可查询；覆盖需求状态、验收、反馈
        perform(get("/api/audit-logs"), REQ).andExpect(status().isForbidden());
        String audit = ok(perform(get("/api/audit-logs").param("size", "100"), ADMIN));
        List<String> actions = JsonPath.read(audit, "$.data.items[*].action");
        assertThat(actions).contains("REQUIREMENT_CREATED", "REQUIREMENT_STATUS_CHANGED",
                "ACCEPTANCE_RECORDED", "REQUIREMENT_ACCEPTED", "REQUIREMENT_REWORK_REQUESTED", "FEEDBACK_SUBMITTED");

        // 报表：当前用户可见项目的统计
        String overview = ok(perform(get("/api/reports/overview").param("days", "7"), REQ));
        assertThat(((Number) JsonPath.read(overview, "$.data.total")).longValue()).isGreaterThanOrEqualTo(1);
        List<String> projectCodes = JsonPath.read(overview, "$.data.projects[*].code");
        assertThat(projectCodes).contains("ITPORTAL");
        Integer done = JsonPath.read(overview, "$.data.byStatus.DONE");
        assertThat(done).isNotNull().isGreaterThanOrEqualTo(1);
    }

    // ------------------------------------------------------------------ 统一错误结构

    @Test
    @Order(5)
    void validationAndNotFoundReturnUnifiedErrors() throws Exception {
        perform(post("/api/requirements").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"projectId":%d,"requirementType":"FEATURE","priority":"HIGH"}
                        """.formatted(projectId)), REQ)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.details.fields.title").exists());

        perform(get("/api/requirements/{id}", 99999999L), ADMIN)
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    // ------------------------------------------------------------------ 员工工作流拓扑

    @Test
    @Order(6)
    void topologyRequiresParticipationAndKeepsEveryReviewRound() throws Exception {
        String other = ok(perform(post("/api/requirements").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"projectId":%d,"title":"其他成员的草稿","requirementType":"FEATURE","priority":"LOW"}
                        """.formatted(projectId)), REQ));
        Long otherId = longValue(other, "$.data.id");
        perform(get("/api/topology").param("employeeId", devId.toString()), QA).andExpect(status().isForbidden());
        ok(perform(get("/api/topology"), OUTSIDER).andExpect(jsonPath("$.data.tasks.length()").value(0)));
        ok(perform(get("/api/topology").param("requirementId", otherId.toString()), DEV)
                .andExpect(jsonPath("$.data.tasks.length()").value(0)));
        ok(perform(get("/api/topology"), ADMIN).andExpect(jsonPath("$.data.tasks.length()").value(0)));
        // 仅做过分诊、接池与分派等流程操作的项目经理，不再把他人的任务算作自己的任务
        ok(perform(get("/api/topology").param("employeeId", pmId.toString()), ADMIN)
                .andExpect(jsonPath("$.data.tasks.length()").value(0)));
        String result = ok(perform(get("/api/topology").param("employeeId", qaId.toString()), ADMIN)
                .andExpect(jsonPath("$.data.employee.employeeNo").value(QA))
                .andExpect(jsonPath("$.data.tasks.length()").value(1))
                .andExpect(jsonPath("$.data.tasks[0].requester.employeeNo").value(REQ))
                .andExpect(jsonPath("$.data.tasks[0].assignee.employeeNo").value(DEV))
                .andExpect(jsonPath("$.data.tasks[0].tester.employeeNo").value(QA)));
        List<String> tests = JsonPath.read(result, "$.data.tasks[0].stages[?(@.key == 'TEST')].state");
        assertThat(tests).containsExactly("rework", "done");
        List<String> participants = JsonPath.read(result, "$.data.tasks[0].participants[*].employeeNo");
        assertThat(participants).containsExactlyInAnyOrder(REQ, PM, DEV, QA);
        ok(perform(get("/api/employees"), ADMIN).andExpect(jsonPath("$.data.total").value(6)));
        Long departmentId = employeeRepository.findById(devId).orElseThrow().getDepartmentId();
        ok(perform(put("/api/employees/{id}", devId).contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"name":"开发工程师","departmentId":%d,"title":"开发负责人"}
                        """.formatted(departmentId)), ADMIN));
        ok(perform(get("/api/topology"), DEV)
                .andExpect(jsonPath("$.data.hrEvents[0].eventType").value("EMPLOYEE_UPDATED"))
                .andExpect(jsonPath("$.data.hrEvents[0].actorName").value("测试管理员"))
                .andExpect(jsonPath("$.data.hrEvents[0].detail").value(containsString("开发负责人")))
                .andExpect(jsonPath("$.data.hrEvents[0].beforeData").doesNotExist()));
        ok(perform(get("/api/topology"), QA).andExpect(jsonPath("$.data.hrEvents.length()").value(0)));
    }

    @Test
    @Order(7)
    void topologyKeepsFilesAndReleaseSeparateFromAcceptanceAndMerge() throws Exception {
        String codePath = "/api/topology/requirements/" + requirementId + "/code-changes";
        String releasePath = "/api/topology/requirements/" + requirementId + "/releases";
        String code = """
                {"commitSha":"abcde123","branchName":"feature/login","title":"统一登录入口","status":"MERGED",
                 "patch":"diff --git a/src/Login.tsx b/src/Login.tsx\\n@@ -1 +1 @@\\n-old\\n+new\\n",
                 "files":[{"path":"src/Login.tsx","insertedLines":13,"deletedLines":2},
                          {"path":"src/Login.test.tsx","insertedLines":8,"deletedLines":0}]}
                """;
        perform(post(codePath).contentType(MediaType.APPLICATION_JSON).content(code), OUTSIDER)
                .andExpect(status().isForbidden());
        String saved = ok(perform(post(codePath).contentType(MediaType.APPLICATION_JSON).content(code), DEV));
        perform(post(codePath).contentType(MediaType.APPLICATION_JSON).content(code), DEV)
                .andExpect(status().isConflict());
        String before = ok(perform(get("/api/topology").param("requirementId", requirementId.toString()), DEV)
                .andExpect(jsonPath("$.data.tasks[0].codeChanges[0].files.length()").value(2))
                .andExpect(jsonPath("$.data.tasks[0].codeChanges[0].insertedLines").value(21))
                .andExpect(jsonPath("$.data.tasks[0].codeChanges[0].hasPatch").value(true))
                .andExpect(jsonPath("$.data.tasks[0].codeChanges[0].patch").doesNotExist())
                .andExpect(jsonPath("$.data.tasks[0].releases.length()").value(0)));
        String patchPath = codePath + "/" + longValue(saved, "$.data") + "/patch";
        ok(perform(get(patchPath), QA).andExpect(jsonPath("$.data").value(containsString("-old\n+new\n"))));
        ok(perform(get(patchPath), ADMIN).andExpect(jsonPath("$.data").value(containsString("a/src/Login.tsx"))));
        perform(get(patchPath), OUTSIDER).andExpect(status().isForbidden());
        perform(get("/api/topology/requirements/999999/code-changes/{id}/patch", longValue(saved, "$.data")), ADMIN)
                .andExpect(status().isNotFound());
        List<String> state = JsonPath.read(before, "$.data.tasks[0].stages[?(@.key == 'RELEASE')].state");
        assertThat(state).containsExactly("pending");

        String release = """
                {"codeChangeId":%d,"releaseTag":"v1.0","environment":"生产环境","notes":"回归通过"}
                """.formatted(longValue(saved, "$.data"));
        perform(post(releasePath).contentType(MediaType.APPLICATION_JSON).content(release), DEV)
                .andExpect(status().isForbidden());
        perform(post(releasePath).contentType(MediaType.APPLICATION_JSON).content("""
                {"codeChangeId":999999,"releaseTag":"v1.0","environment":"生产环境"}
                """), PM).andExpect(status().isBadRequest());
        String completedAt = JsonPath.read(before, "$.data.tasks[0].completedAt");
        perform(post(releasePath).contentType(MediaType.APPLICATION_JSON).content("""
                {"codeChangeId":%d,"releaseTag":"v1.0","environment":"生产环境","releasedAt":"%s"}
                """.formatted(longValue(saved, "$.data"), completedAt)), PM)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("发布时间不能早于关联提交时间"));
        ok(perform(post(releasePath).contentType(MediaType.APPLICATION_JSON).content(release), PM));
        perform(post(releasePath).contentType(MediaType.APPLICATION_JSON).content(release), PM)
                .andExpect(status().isConflict());
        String after = ok(perform(get("/api/topology").param("employeeId", devId.toString()), ADMIN)
                .andExpect(jsonPath("$.data.tasks[0].releases.length()").value(1))
                .andExpect(jsonPath("$.data.tasks[0].releases[0].publisherName").value("项目经理"))
                .andExpect(jsonPath("$.data.tasks[0].releases[0].releaseTag").value("v1.0")));
        List<String> released = JsonPath.read(after, "$.data.tasks[0].stages[?(@.key == 'RELEASE')].state");
        assertThat(released).containsExactly("done");
        List<String> roles = JsonPath.read(after, "$.data.tasks[0].participants[*].role");
        assertThat(roles).contains("发起者、业务负责人", "当前执行人、代码作者", "发布人");
        List<Number> codeIds = JsonPath.read(after, "$.data.tasks[0].stages[?(@.key == 'CODE')].recordId");
        assertThat(codeIds).extracting(Number::longValue).containsExactly(longValue(saved, "$.data"));
    }

    @Test
    @Order(8)
    void reopenedTaskSeparatesPreviousReleaseAndRetainsFormerExecutors() throws Exception {
        String path = "/api/requirements/" + requirementId;
        ok(perform(post(path + "/reopen").contentType(MediaType.APPLICATION_JSON)
                .content("{\"reason\":\"补充多租户验证\"}"), PM));
        ok(perform(post(path + "/transfer").contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"assigneeId":%d,"reason":"交接开发"}
                        """.formatted(reqId)), PM));
        String reopened = ok(perform(get("/api/topology").param("requirementId", requirementId.toString()), DEV)
                .andExpect(jsonPath("$.data.tasks[0].assignee.id").value(reqId))
                .andExpect(jsonPath("$.data.tasks[0].releases.length()").value(1)));
        List<String> releases = JsonPath.read(reopened, "$.data.tasks[0].stages[?(@.key == 'RELEASE')].state");
        assertThat(releases).containsExactly("done", "pending");
        List<String> roles = JsonPath.read(reopened, "$.data.tasks[0].participants[*].role");
        assertThat(roles).contains("曾执行、代码作者", "发起者、业务负责人、当前执行人");
        perform(post("/api/topology/requirements/{id}/releases", requirementId).contentType(MediaType.APPLICATION_JSON)
                .content("{\"releaseTag\":\"v2.0\",\"environment\":\"生产\"}"), PM)
                .andExpect(status().isConflict());
    }

    // ------------------------------------------------------------------ 辅助

    private ResultActions perform(MockHttpServletRequestBuilder builder, String employeeNo) throws Exception {
        if (employeeNo != null) {
            builder.header("X-Dev-User", employeeNo);
        }
        return mockMvc.perform(builder);
    }

    private ResultActions perform(MockMultipartHttpServletRequestBuilder builder, String employeeNo) throws Exception {
        if (employeeNo != null) {
            builder.header("X-Dev-User", employeeNo);
        }
        return mockMvc.perform(builder);
    }

    private String ok(ResultActions actions) throws Exception {
        return actions.andExpect(status().isOk()).andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8);
    }

    private static long longValue(String json, String path) {
        return ((Number) JsonPath.read(json, path)).longValue();
    }

    private static MockHttpServletRequestBuilder deleteMember(Long projectId, Long employeeId) {
        return org.springframework.test.web.servlet.request.MockMvcRequestBuilders
                .delete("/api/projects/{projectId}/members/{employeeId}", projectId, employeeId);
    }
}
