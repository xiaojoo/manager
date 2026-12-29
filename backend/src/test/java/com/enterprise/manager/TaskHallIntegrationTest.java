package com.enterprise.manager;

import com.enterprise.manager.modules.identity.entity.Department;
import com.enterprise.manager.modules.identity.entity.Employee;
import com.enterprise.manager.modules.identity.repository.DepartmentRepository;
import com.enterprise.manager.modules.identity.repository.EmployeeRepository;
import com.enterprise.manager.modules.taskhall.entity.TaskHallRanking;
import com.enterprise.manager.modules.taskhall.entity.TaskHallTask;
import com.enterprise.manager.modules.taskhall.enums.TaskCategory;
import com.enterprise.manager.modules.taskhall.enums.TaskRarity;
import com.enterprise.manager.modules.taskhall.enums.TaskStatus;
import com.enterprise.manager.modules.taskhall.repository.TaskHallRankingRepository;
import com.enterprise.manager.modules.taskhall.repository.TaskHallTaskRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import com.jayway.jsonpath.JsonPath;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.charset.StandardCharsets;
import java.time.LocalDate;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/** 任务大厅：列表、天骄榜与并发安全的接榜流程。 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class TaskHallIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private DepartmentRepository departmentRepository;

    @Autowired
    private EmployeeRepository employeeRepository;

    @Autowired
    private TaskHallTaskRepository taskRepository;

    @Autowired
    private TaskHallRankingRepository rankingRepository;

    @Test
    void overviewAndAtomicClaimWork() throws Exception {
        Department dept = departmentRepository.save(new Department("HALLDEPT", "任务大厅测试部", null));
        Employee first = employeeRepository.save(new Employee("HALL1", "接榜甲", "hall1@example.com", "工程师", dept.getId()));
        Employee second = employeeRepository.save(new Employee("HALL2", "接榜乙", "hall2@example.com", "工程师", dept.getId()));

        rankingRepository.save(new TaskHallRanking(second.getId(), 900, 4, 6, "炼器宗师"));
        rankingRepository.save(new TaskHallRanking(first.getId(), 300, 1, 2, "初入江湖"));

        TaskHallTask task = taskRepository.save(new TaskHallTask(
                "集成测试悬赏", "用于校验任务大厅接口", "验证任务列表、详情与接榜状态流转。",
                "要求一\n要求二", TaskCategory.ENGINEERING, TaskRarity.DI, 500, "称号 · 测试真君",
                LocalDate.now().plusDays(5), TaskStatus.OPEN, "天机阁 · 测试组",
                null, null, null, null));

        mockMvc.perform(get("/api/task-hall").header("X-Dev-User", "HALL1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tasks[?(@.id == " + task.getId() + ")].title").value("集成测试悬赏"))
                .andExpect(jsonPath("$.data.tasks[?(@.id == " + task.getId() + ")].requirements.length()").value(2))
                .andExpect(jsonPath("$.data.rankings[0].name").value("接榜乙"))
                .andExpect(jsonPath("$.data.rankings[?(@.employeeId == " + first.getId() + ")].isMe").value(true))
                .andExpect(jsonPath("$.data.me.name").value("接榜甲"))
                .andExpect(jsonPath("$.data.me.claimedCount").value(0));

        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/claim").header("X-Dev-User", "HALL1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CLAIMED"))
                .andExpect(jsonPath("$.data.claimerName").value("接榜甲"))
                .andExpect(jsonPath("$.data.claimedByMe").value(true));

        // 同一人重复接榜保持幂等
        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/claim").header("X-Dev-User", "HALL1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CLAIMED"));

        // 其他人再接榜被拒绝
        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/claim").header("X-Dev-User", "HALL2"))
                .andExpect(status().isConflict());

        mockMvc.perform(get("/api/task-hall").header("X-Dev-User", "HALL1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.me.claimedCount").value(1))
                .andExpect(jsonPath("$.data.me.inProgressCount").value(1));
    }

    @Test
    void anyEmployeeCanPublishAndCannotClaimOwnTask() throws Exception {
        Department dept = departmentRepository.save(new Department("HALLPUBDEPT", "任务大厅发榜测试部", null));
        Employee issuer = employeeRepository.save(new Employee("HALLPUB1", "发榜甲", "hallpub1@example.com", "工程师", dept.getId()));
        Employee claimer = employeeRepository.save(new Employee("HALLPUB2", "接榜丙", "hallpub2@example.com", "工程师", dept.getId()));

        String payload = """
                {
                  "title": "发榜集成测试悬赏",
                  "summary": "普通员工发榜后应出现在任务大厅",
                  "description": "验证任何在职员工都可以发布悬赏，并记录发布者。",
                  "requirements": "要求甲\\n\\n 要求乙 ",
                  "category": "ENGINEERING",
                  "rarity": "XUAN",
                  "rewardPoints": 260,
                  "rewardTitle": "称号 · 发榜先锋",
                  "deadline": "%s"
                }
                """.formatted(LocalDate.now().plusDays(5));

        mockMvc.perform(post("/api/task-hall").header("X-Dev-User", "HALLPUB1")
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.title").value("发榜集成测试悬赏"))
                .andExpect(jsonPath("$.data.status").value("OPEN"))
                .andExpect(jsonPath("$.data.issuerName").value("发榜甲"))
                .andExpect(jsonPath("$.data.issuedByMe").value(true))
                .andExpect(jsonPath("$.data.claimable").value(false))
                .andExpect(jsonPath("$.data.requirements.length()").value(2))
                .andExpect(jsonPath("$.data.requirements[1]").value("要求乙"));

        TaskHallTask created = taskRepository.findAllByOrderByIdAsc().stream()
                .filter(t -> "发榜集成测试悬赏".equals(t.getTitle()))
                .findFirst()
                .orElseThrow();
        if (!issuer.getId().equals(created.getIssuerId())) {
            throw new AssertionError("发榜应记录当前发布者");
        }

        mockMvc.perform(get("/api/task-hall").header("X-Dev-User", "HALLPUB2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.tasks[?(@.id == " + created.getId() + ")].issuedByMe").value(false))
                .andExpect(jsonPath("$.data.tasks[?(@.id == " + created.getId() + ")].claimable").value(true));

        // 发布者不能接自己的悬赏
        mockMvc.perform(post("/api/task-hall/tasks/" + created.getId() + "/claim").header("X-Dev-User", "HALLPUB1"))
                .andExpect(status().isConflict());

        // 其他员工可以正常接榜
        mockMvc.perform(post("/api/task-hall/tasks/" + created.getId() + "/claim").header("X-Dev-User", "HALLPUB2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CLAIMED"))
                .andExpect(jsonPath("$.data.claimerName").value("接榜丙"));
    }

    @Test
    void claimerSubmitIssuerApproveAndCloseWorkflowIsVisibleToEveryone() throws Exception {
        Department dept = departmentRepository.save(new Department("HALLWFDEPT", "任务大厅交付流程测试部", null));
        Employee issuer = employeeRepository.save(new Employee("HALLWF1", "发榜戊", "hallwf1@example.com", "工程师", dept.getId()));
        Employee claimer = employeeRepository.save(new Employee("HALLWF2", "接榜戊", "hallwf2@example.com", "工程师", dept.getId()));
        Employee observer = employeeRepository.save(new Employee("HALLWF3", "旁听戊", "hallwf3@example.com", "工程师", dept.getId()));

        String payload = """
                {
                  "title": "全流程交付测试悬赏",
                  "summary": "验证接榜交付、审批评分、全员查看与关闭悬赏",
                  "description": "覆盖完整交付流程。",
                  "requirements": "交付说明与附件\\n等待审批",
                  "category": "ENGINEERING",
                  "rarity": "DI",
                  "rewardPoints": 350,
                  "rewardTitle": "称号 · 交付真人",
                  "deadline": "%s"
                }
                """.formatted(LocalDate.now().plusDays(6));
        mockMvc.perform(post("/api/task-hall").header("X-Dev-User", "HALLWF1")
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.events[0].type").value("PUBLISH"));
        TaskHallTask task = taskRepository.findAllByOrderByIdAsc().stream()
                .filter(t -> "全流程交付测试悬赏".equals(t.getTitle()))
                .findFirst()
                .orElseThrow();

        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/claim").header("X-Dev-User", "HALLWF2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CLAIMED"));

        byte[] reportBytes = "任务大厅交付报告正文".getBytes(StandardCharsets.UTF_8);
        String uploadBody = mockMvc.perform(multipart("/api/attachments")
                        .file(new MockMultipartFile("file", "交付报告.txt", "text/plain", reportBytes))
                        .param("scope", "TASK_HALL")
                        .header("X-Dev-User", "HALLWF2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.scope").value("TASK_HALL"))
                .andReturn().getResponse().getContentAsString();
        Long attachmentId = ((Number) JsonPath.read(uploadBody, "$.data.id")).longValue();

        // 非接榜人不能提交
        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/submit").header("X-Dev-User", "HALLWF3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"越权提交\",\"attachmentIds\":[]}"))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/submit").header("X-Dev-User", "HALLWF2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"已完成交付，请发榜人验收\",\"attachmentIds\":[" + attachmentId + "]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.data.submissionNote").value("已完成交付，请发榜人验收"))
                .andExpect(jsonPath("$.data.attachments.length()").value(1))
                .andExpect(jsonPath("$.data.attachments[0].originalName").value("交付报告.txt"))
                .andExpect(jsonPath("$.data.events[2].type").value("SUBMIT"));

        // 旁听员工也能查看交付说明、附件与全部交互动态，并能下载附件
        mockMvc.perform(get("/api/task-hall/tasks/" + task.getId()).header("X-Dev-User", "HALLWF3"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.submissionNote").value("已完成交付，请发榜人验收"))
                .andExpect(jsonPath("$.data.attachments[0].originalName").value("交付报告.txt"))
                .andExpect(jsonPath("$.data.events[2].type").value("SUBMIT"));
        byte[] downloaded = mockMvc.perform(get("/api/attachments/" + attachmentId + "/content")
                        .header("X-Dev-User", "HALLWF3"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsByteArray();
        if (!java.util.Arrays.equals(reportBytes, downloaded)) {
            throw new AssertionError("任务大厅交付附件下载内容不一致");
        }

        // 只有发榜人可以审批；先退回再重新提交
        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/reject").header("X-Dev-User", "HALLWF2")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"非发榜人退回\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/reject").header("X-Dev-User", "HALLWF1")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"note\":\"请补充验收截图\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CLAIMED"))
                .andExpect(jsonPath("$.data.events[3].type").value("REJECT"));
        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/submit").header("X-Dev-User", "HALLWF2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"已补充完整交付说明\",\"attachmentIds\":[]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"));

        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/approve").header("X-Dev-User", "HALLWF2")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"score\":99,\"note\":\"越权审批\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/approve").header("X-Dev-User", "HALLWF1")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"score\":96,\"note\":\"完成质量很高\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"))
                .andExpect(jsonPath("$.data.reviewScore").value(96))
                .andExpect(jsonPath("$.data.reviewNote").value("完成质量很高"));

        // 审批通过后才能关闭；关闭后发放功勋并累计结榜数
        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/close").header("X-Dev-User", "HALLWF2"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/task-hall/tasks/" + task.getId() + "/close").header("X-Dev-User", "HALLWF1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("DONE"))
                .andExpect(jsonPath("$.data.closedAt").isNotEmpty())
                .andExpect(jsonPath("$.data.events[6].type").value("CLOSE"));
        TaskHallRanking ranking = rankingRepository.findByEmployeeId(claimer.getId()).orElseThrow();
        if (ranking.getPoints() != 350 || ranking.getCompletedTasks() != 1) {
            throw new AssertionError("关闭悬赏后应给接榜人发放功勋并累计结榜数");
        }
        if (issuer.getId().equals(observer.getId())) {
            throw new AssertionError("测试员工数据异常");
        }
    }

    @Test
    void deliveryCanBeAppendedBeforeCloseAndCommentsCanBeClosed() throws Exception {
        Department dept = departmentRepository.save(new Department("HALLCMD", "任务大厅追加评论测试部", null));
        Employee issuer = employeeRepository.save(new Employee("HALLCM1", "发榜己", "hallcm1@example.com", "工程师", dept.getId()));
        Employee claimer = employeeRepository.save(new Employee("HALLCM2", "接榜己", "hallcm2@example.com", "工程师", dept.getId()));
        Employee observer = employeeRepository.save(new Employee("HALLCM3", "旁听己", "hallcm3@example.com", "工程师", dept.getId()));

        String payload = """
                {
                  "title": "追加交付与评论测试悬赏",
                  "summary": "验证结榜前可追加交付，且评论可由发榜人关闭",
                  "description": "覆盖追加交付与评论开关。",
                  "requirements": "提交交付后可追加\\n评论可关闭",
                  "category": "TESTING",
                  "rarity": "XUAN",
                  "rewardPoints": 220,
                  "deadline": "%s"
                }
                """.formatted(LocalDate.now().plusDays(5));
        String createdBody = mockMvc.perform(post("/api/task-hall").header("X-Dev-User", "HALLCM1")
                        .contentType(MediaType.APPLICATION_JSON).content(payload))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        Long taskId = ((Number) JsonPath.read(createdBody, "$.data.id")).longValue();

        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/claim").header("X-Dev-User", "HALLCM2"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("CLAIMED"));

        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/submit").header("X-Dev-User", "HALLCM2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"初版交付\",\"attachmentIds\":[]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"));

        // 接榜人在结榜前可继续追加；其他人不能追加
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/append").header("X-Dev-User", "HALLCM3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"越权追加\",\"attachmentIds\":[]}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/append").header("X-Dev-User", "HALLCM2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"补充验收说明\",\"attachmentIds\":[]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("SUBMITTED"))
                .andExpect(jsonPath("$.data.submissionNote").value("初版交付\n\n【追加】补充验收说明"))
                .andExpect(jsonPath("$.data.events[3].type").value("APPEND"));

        // 任何员工均可评论
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/comments").header("X-Dev-User", "HALLCM3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"围观支持一下\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.comments.length()").value(1))
                .andExpect(jsonPath("$.data.comments[0].authorName").value("旁听己"))
                .andExpect(jsonPath("$.data.comments[0].content").value("围观支持一下"))
                .andExpect(jsonPath("$.data.commentsClosed").value(false));

        // 普通员工不能关闭评论；发榜人可关闭与重新开启
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/comments/status").header("X-Dev-User", "HALLCM3")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"closed\":true}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/comments/status").header("X-Dev-User", "HALLCM1")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"closed\":true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.commentsClosed").value(true))
                .andExpect(jsonPath("$.data.canManageComments").value(true));
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/comments").header("X-Dev-User", "HALLCM3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"关闭后追加评论\"}"))
                .andExpect(status().isConflict());
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/comments/status").header("X-Dev-User", "HALLCM1")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"closed\":false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.commentsClosed").value(false));
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/comments").header("X-Dev-User", "HALLCM3")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"content\":\"重新开启后再评论\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.comments.length()").value(2));

        // 审批通过后、关闭前仍可追加；关闭后不可再追加
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/approve").header("X-Dev-User", "HALLCM1")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"score\":95,\"note\":\"通过\"}"))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/append").header("X-Dev-User", "HALLCM2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"审批后补充\",\"attachmentIds\":[]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("APPROVED"));
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/close").header("X-Dev-User", "HALLCM1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.data.status").value("DONE"));
        mockMvc.perform(post("/api/task-hall/tasks/" + taskId + "/append").header("X-Dev-User", "HALLCM2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"note\":\"结榜后追加\",\"attachmentIds\":[]}"))
                .andExpect(status().isConflict());
        if (issuer.getId().equals(claimer.getId()) || observer.getId().equals(issuer.getId())) {
            throw new AssertionError("测试员工数据异常");
        }
    }
}