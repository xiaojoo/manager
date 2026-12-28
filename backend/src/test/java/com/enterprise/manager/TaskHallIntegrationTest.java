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
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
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
}