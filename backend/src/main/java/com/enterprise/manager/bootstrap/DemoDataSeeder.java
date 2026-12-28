package com.enterprise.manager.bootstrap;

import com.enterprise.manager.modules.evaluation.dto.AcceptanceDecisionRequest;
import com.enterprise.manager.modules.evaluation.dto.ChecklistItemRequest;
import com.enterprise.manager.modules.evaluation.dto.FeedbackRequest;
import com.enterprise.manager.modules.evaluation.dto.SaveChecklistRequest;
import com.enterprise.manager.modules.evaluation.dto.SaveEvaluationRequest;
import com.enterprise.manager.modules.evaluation.enums.AcceptanceConclusion;
import com.enterprise.manager.modules.evaluation.service.EvaluationService;
import com.enterprise.manager.modules.identity.dto.BindExternalAccountRequest;
import com.enterprise.manager.modules.identity.dto.CreateDepartmentRequest;
import com.enterprise.manager.modules.identity.dto.CreateEmployeeRequest;
import com.enterprise.manager.modules.identity.dto.EmployeeResponse;
import com.enterprise.manager.modules.identity.entity.Department;
import com.enterprise.manager.modules.identity.entity.Employee;
import com.enterprise.manager.modules.identity.enums.ExternalProvider;
import com.enterprise.manager.modules.identity.repository.DepartmentRepository;
import com.enterprise.manager.modules.identity.repository.EmployeeRepository;
import com.enterprise.manager.modules.identity.service.EmployeeService;
import com.enterprise.manager.modules.identity.service.ExternalAccountService;
import com.enterprise.manager.modules.identity.service.OrgService;
import com.enterprise.manager.modules.project.dto.AddMemberRequest;
import com.enterprise.manager.modules.project.dto.CreateProjectRequest;
import com.enterprise.manager.modules.project.dto.ProjectDetailResponse;
import com.enterprise.manager.modules.project.enums.ProjectRole;
import com.enterprise.manager.modules.project.service.ProjectMemberService;
import com.enterprise.manager.modules.project.service.ProjectService;
import com.enterprise.manager.modules.requirement.dto.AssignRequirementRequest;
import com.enterprise.manager.modules.requirement.dto.CreateRequirementRequest;
import com.enterprise.manager.modules.requirement.dto.LogProgressRequest;
import com.enterprise.manager.modules.requirement.dto.ReasonRequest;
import com.enterprise.manager.modules.requirement.dto.RequirementDetailResponse;
import com.enterprise.manager.modules.requirement.enums.RequirementPriority;
import com.enterprise.manager.modules.requirement.enums.RequirementType;
import com.enterprise.manager.modules.requirement.service.RequirementService;
import com.enterprise.manager.modules.topology.entity.CodeChange;
import com.enterprise.manager.modules.topology.entity.CodeChange.FileChange;
import com.enterprise.manager.modules.topology.entity.HrWorkflowEvent;
import com.enterprise.manager.modules.topology.entity.TaskRelease;
import com.enterprise.manager.modules.topology.repository.CodeChangeRepository;
import com.enterprise.manager.modules.topology.repository.HrWorkflowEventRepository;
import com.enterprise.manager.modules.topology.repository.TaskReleaseRepository;
import com.enterprise.manager.modules.taskhall.entity.TaskHallRanking;
import com.enterprise.manager.modules.taskhall.entity.TaskHallTask;
import com.enterprise.manager.modules.taskhall.enums.TaskCategory;
import com.enterprise.manager.modules.taskhall.enums.TaskRarity;
import com.enterprise.manager.modules.taskhall.enums.TaskStatus;
import com.enterprise.manager.modules.taskhall.repository.TaskHallRankingRepository;
import com.enterprise.manager.modules.taskhall.repository.TaskHallTaskRepository;
import com.enterprise.manager.security.CurrentUser;
import com.enterprise.manager.security.PlatformRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Set;

/**
 * 本地开发演示数据（仅 {@code app.demo-data.enabled=true} 且数据库为空时执行）。
 * 通过各模块服务走真实业务流程生成部门、员工、项目、成员、覆盖全部状态的需求，以及评估 / 验收清单 /
 * 验收记录 / 反馈 / 通知 / 审计 / Outbox 数据，启动后即可看到完整业务闭环。
 * 最后把需求的创建、提交、开始、完成时间回填到最近 10 天，便于总览页吞吐趋势图有可读数据。
 */
@Component
@ConditionalOnProperty(name = "app.demo-data.enabled", havingValue = "true")
public class DemoDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoDataSeeder.class);
    private static final ZoneId ZONE = ZoneId.systemDefault();

    private final DepartmentRepository departmentRepository;
    private final EmployeeRepository employeeRepository;
    private final OrgService orgService;
    private final EmployeeService employeeService;
    private final ExternalAccountService externalAccountService;
    private final ProjectService projectService;
    private final ProjectMemberService projectMemberService;
    private final RequirementService requirementService;
    private final EvaluationService evaluationService;
    private final JdbcTemplate jdbcTemplate;
    private final CodeChangeRepository codeChangeRepository;
    private final HrWorkflowEventRepository hrWorkflowEventRepository;
    private final TaskReleaseRepository taskReleaseRepository;
    private final TaskHallTaskRepository taskHallTaskRepository;
    private final TaskHallRankingRepository taskHallRankingRepository;

    public DemoDataSeeder(DepartmentRepository departmentRepository, EmployeeRepository employeeRepository,
                          OrgService orgService, EmployeeService employeeService,
                          ExternalAccountService externalAccountService, ProjectService projectService,
                          ProjectMemberService projectMemberService, RequirementService requirementService,
                          EvaluationService evaluationService, JdbcTemplate jdbcTemplate,
                          CodeChangeRepository codeChangeRepository, HrWorkflowEventRepository hrWorkflowEventRepository,
                          TaskReleaseRepository taskReleaseRepository,
                          TaskHallTaskRepository taskHallTaskRepository,
                          TaskHallRankingRepository taskHallRankingRepository) {
        this.departmentRepository = departmentRepository;
        this.employeeRepository = employeeRepository;
        this.orgService = orgService;
        this.employeeService = employeeService;
        this.externalAccountService = externalAccountService;
        this.projectService = projectService;
        this.projectMemberService = projectMemberService;
        this.requirementService = requirementService;
        this.evaluationService = evaluationService;
        this.jdbcTemplate = jdbcTemplate;
        this.codeChangeRepository = codeChangeRepository;
        this.hrWorkflowEventRepository = hrWorkflowEventRepository;
        this.taskReleaseRepository = taskReleaseRepository;
        this.taskHallTaskRepository = taskHallTaskRepository;
        this.taskHallRankingRepository = taskHallRankingRepository;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (employeeRepository.count() > 0 || departmentRepository.count() > 0) {
            log.info("检测到已有数据，跳过演示数据初始化");
            return;
        }
        log.info("开始初始化开发演示数据……");
        try {
            seed();
            log.info("演示数据初始化完成");
        } catch (RuntimeException ex) {
            log.error("演示数据初始化失败", ex);
            throw ex;
        }
    }

    private void seed() {
        // ---------------------------------------------------------------- 组织与账号
        Department hq = departmentRepository.save(new Department("HQ", "总部", null));
        Employee adminEntity = new Employee("ADMIN", "系统管理员", "admin@example.com", "平台管理员", hq.getId());
        adminEntity.setPlatformRoles(Set.of(PlatformRole.PLATFORM_ADMIN, PlatformRole.ORG_ADMIN));
        adminEntity = employeeRepository.save(adminEntity);
        CurrentUser admin = new CurrentUser(adminEntity.getId(), adminEntity.getEmployeeNo(), adminEntity.getName(),
                adminEntity.getPlatformRoles());

        Long rndId = orgService.create(new CreateDepartmentRequest("RND", "研发中心", hq.getId()), admin).id();
        Long productId = orgService.create(new CreateDepartmentRequest("PRODUCT", "产品设计部", hq.getId()), admin).id();
        Long opsId = orgService.create(new CreateDepartmentRequest("OPS", "运营部", hq.getId()), admin).id();

        EmployeeResponse orgAdmin = employeeService.create(new CreateEmployeeRequest("ORGADMIN", "韩梅",
                "hanmei@example.com", "组织管理员", hq.getId()), admin);
        employeeService.updatePlatformRoles(orgAdmin.id(), Set.of(PlatformRole.ORG_ADMIN), admin);
        orgAdmin = employeeService.get(orgAdmin.id());

        EmployeeResponse zhangwei = employeeService.create(new CreateEmployeeRequest("ZHANGWEI", "张伟",
                "zhangwei@example.com", "高级项目经理", rndId), admin);
        EmployeeResponse lina = employeeService.create(new CreateEmployeeRequest("LINA", "李娜",
                "lina@example.com", "产品经理", productId), admin);
        EmployeeResponse wangqiang = employeeService.create(new CreateEmployeeRequest("WANGQIANG", "王强",
                "wangqiang@example.com", "后端工程师", rndId), admin);
        EmployeeResponse zhaomin = employeeService.create(new CreateEmployeeRequest("ZHAOMIN", "赵敏",
                "zhaomin@example.com", "前端工程师", rndId), admin);
        EmployeeResponse liuyang = employeeService.create(new CreateEmployeeRequest("LIUYANG", "刘洋",
                "liuyang@example.com", "测试工程师", rndId), admin);
        EmployeeResponse chenjing = employeeService.create(new CreateEmployeeRequest("CHENJING", "陈静",
                "chenjing@example.com", "视觉设计师", productId), admin);
        EmployeeResponse sunlei = employeeService.create(new CreateEmployeeRequest("SUNLEI", "孙磊",
                "sunlei@example.com", "数据运营专员", opsId), admin);

        // 外部账号映射示例
        CurrentUser orgAdminActor = cu(orgAdmin);
        externalAccountService.bind(wangqiang.id(), new BindExternalAccountRequest(ExternalProvider.WECOM,
                "enterprise-demo", "wangqiang.wx", "王强（企微）"), orgAdminActor);
        externalAccountService.bind(zhaomin.id(), new BindExternalAccountRequest(ExternalProvider.DINGTALK,
                "enterprise-demo", "zhaomin.dd", "赵敏（钉钉）"), orgAdminActor);
        externalAccountService.bind(lina.id(), new BindExternalAccountRequest(ExternalProvider.FEISHU,
                "enterprise-demo", "lina.fs", "李娜（飞书）"), orgAdminActor);

        // ---------------------------------------------------------------- 项目与成员
        ProjectDetailResponse portal = projectService.create(new CreateProjectRequest("PORTAL", "企业门户重构",
                "统一门户与登录体验，覆盖移动端适配、性能优化与无障碍改造", zhangwei.id(), List.of()), admin);
        projectMemberService.add(portal.id(), new AddMemberRequest(lina.id(), ProjectRole.PROJECT_MANAGER), cu(zhangwei));
        projectMemberService.add(portal.id(), new AddMemberRequest(wangqiang.id(), ProjectRole.EXECUTOR), cu(zhangwei));
        projectMemberService.add(portal.id(), new AddMemberRequest(zhaomin.id(), ProjectRole.EXECUTOR), cu(zhangwei));
        projectMemberService.add(portal.id(), new AddMemberRequest(chenjing.id(), ProjectRole.EXECUTOR), cu(zhangwei));
        projectMemberService.add(portal.id(), new AddMemberRequest(liuyang.id(), ProjectRole.ACCEPTOR), cu(zhangwei));

        ProjectDetailResponse datahub = projectService.create(new CreateProjectRequest("DATAHUB", "数据中台建设",
                "数据仓库分层建模、指标口径统一与数据质量治理", lina.id(), List.of()), admin);
        projectMemberService.add(datahub.id(), new AddMemberRequest(zhangwei.id(), ProjectRole.PROJECT_MANAGER), cu(lina));
        projectMemberService.add(datahub.id(), new AddMemberRequest(wangqiang.id(), ProjectRole.EXECUTOR), cu(lina));
        projectMemberService.add(datahub.id(), new AddMemberRequest(sunlei.id(), ProjectRole.EXECUTOR), cu(lina));
        projectMemberService.add(datahub.id(), new AddMemberRequest(liuyang.id(), ProjectRole.ACCEPTOR), cu(lina));

        LocalDate today = LocalDate.now();

        // ================================================================ PORTAL 项目需求
        // R1 已完成（含实施前评估、验收清单、工时、验收通过、提出人反馈）
        RequirementDetailResponse r1 = draft(lina, portal.id(), "统一登录页改版与 SSO 接入",
                "重构统一登录页视觉与交互，对接 Keycloak OIDC 单点登录，覆盖账号密码与 SSO 两种登录方式。",
                RequirementType.FEATURE, RequirementPriority.HIGH, lina, today.plusDays(3),
                "1. 登录页视觉与布局还原设计稿；2. SSO 全链路可正常登录；3. 异常提示清晰可兜底；4. 主流浏览器兼容。");
        requirementService.submit(r1.id(), cu(lina));
        requirementService.startTriage(r1.id(), cu(zhangwei));
        requirementService.acceptPool(r1.id(), cu(zhangwei));
        evaluationService.saveEvaluation(r1.id(), new SaveEvaluationRequest(5, 4, new BigDecimal("6.50")), cu(lina));
        requirementService.assign(r1.id(), new AssignRequirementRequest(wangqiang.id()), cu(zhangwei));
        evaluationService.saveChecklist(r1.id(), new SaveChecklistRequest(List.of(
                new ChecklistItemRequest("登录页视觉与布局还原", 30, true, 0),
                new ChecklistItemRequest("SSO 全链路登录", 40, true, 1),
                new ChecklistItemRequest("异常提示与兜底", 20, true, 2),
                new ChecklistItemRequest("浏览器兼容性验证", 10, true, 3))), cu(wangqiang));
        requirementService.logProgress(r1.id(), new LogProgressRequest(new BigDecimal("8.00"),
                "完成登录页改版、SSO 联调与自查"), cu(wangqiang));
        requirementService.submitAcceptance(r1.id(), cu(wangqiang));
        evaluationService.decideAcceptance(r1.id(), new AcceptanceDecisionRequest(AcceptanceConclusion.PASS, 5,
                "登录链路与 SSO 均符合验收标准，通过", null), cu(liuyang));
        evaluationService.submitFeedback(r1.id(), new FeedbackRequest(5, 4, "交付质量高，响应及时"), cu(lina));
        backdate(r1.id(), 9, 2);

        // R2 验收退回返工（含领取、挂起、恢复）
        RequirementDetailResponse r2 = draft(chenjing, portal.id(), "移动端适配与响应式布局",
                "门户核心页面适配移动端，导航、表单、图片与表格在小屏下不错位、不横向溢出。",
                RequirementType.ENHANCEMENT, RequirementPriority.MEDIUM, chenjing, today.plusDays(2),
                "1. 导航与菜单适配；2. 表单在小屏下不溢出；3. 图片与表格自适应。");
        requirementService.submit(r2.id(), cu(chenjing));
        requirementService.startTriage(r2.id(), cu(zhangwei));
        requirementService.acceptPool(r2.id(), cu(zhangwei));
        evaluationService.saveEvaluation(r2.id(), new SaveEvaluationRequest(4, 3, new BigDecimal("4.00")), cu(chenjing));
        requirementService.claim(r2.id(), cu(zhaomin));
        evaluationService.saveChecklist(r2.id(), new SaveChecklistRequest(List.of(
                new ChecklistItemRequest("导航与菜单适配", 40, true, 0),
                new ChecklistItemRequest("表单在小屏下不溢出", 35, false, 1),
                new ChecklistItemRequest("图片与表格自适应", 25, false, 2))), cu(zhaomin));
        requirementService.logProgress(r2.id(), new LogProgressRequest(new BigDecimal("4.50"),
                "完成导航与菜单适配"), cu(zhaomin));
        requirementService.hold(r2.id(), new ReasonRequest("等待设计确认移动端断点规范"), cu(zhaomin));
        requirementService.resume(r2.id(), cu(zhaomin));
        requirementService.submitAcceptance(r2.id(), cu(zhaomin));
        evaluationService.decideAcceptance(r2.id(), new AcceptanceDecisionRequest(AcceptanceConclusion.REWORK, 3,
                "小屏下表单存在横向溢出，请按清单补齐后重新提交验收", null), cu(liuyang));
        backdate(r2.id(), 7, null);

        // R3 进行中（含部分完成的验收清单）
        RequirementDetailResponse r3 = draft(lina, portal.id(), "门户首页性能优化",
                "首屏资源体积偏大，目标将 LCP 降至 2 秒以内并降低首屏请求数。",
                RequirementType.FEATURE, RequirementPriority.HIGH, lina, today.plusDays(4),
                "1. 首屏 LCP ≤ 2s；2. 静态资源压缩与缓存；3. 图片懒加载。");
        requirementService.submit(r3.id(), cu(lina));
        requirementService.startTriage(r3.id(), cu(zhangwei));
        requirementService.acceptPool(r3.id(), cu(zhangwei));
        evaluationService.saveEvaluation(r3.id(), new SaveEvaluationRequest(4, 4, new BigDecimal("3.50")), cu(lina));
        requirementService.assign(r3.id(), new AssignRequirementRequest(zhaomin.id()), cu(zhangwei));
        evaluationService.saveChecklist(r3.id(), new SaveChecklistRequest(List.of(
                new ChecklistItemRequest("首屏 LCP ≤ 2s", 50, false, 0),
                new ChecklistItemRequest("静态资源压缩与缓存", 30, false, 1),
                new ChecklistItemRequest("图片懒加载", 20, false, 2))), cu(zhaomin));
        requirementService.logProgress(r3.id(), new LogProgressRequest(new BigDecimal("5.00"),
                "完成资源清单梳理与首屏瀑布图分析"), cu(zhaomin));
        backdate(r3.id(), 5, null);

        // R4 草稿（含实施前评估）
        RequirementDetailResponse r4 = draft(chenjing, portal.id(), "项目文档迁移到知识库",
                "将散落在网盘和群文件中的项目文档统一迁移到知识库，并建立目录规范。",
                RequirementType.ENHANCEMENT, RequirementPriority.LOW, chenjing, today.plusDays(7),
                "1. 迁移全部存量文档；2. 目录结构与命名规范；3. 权限与历史版本可追溯。");
        evaluationService.saveEvaluation(r4.id(), new SaveEvaluationRequest(3, 2, new BigDecimal("2.00")), cu(chenjing));
        backdate(r4.id(), 1, null);

        // R5 已提交
        RequirementDetailResponse r5 = draft(lina, portal.id(), "接入企业微信消息通知",
                "需求流转关键节点通过企业微信应用消息推送给相关责任人，支持免打扰配置。",
                RequirementType.FEATURE, RequirementPriority.MEDIUM, lina, today.plusDays(5),
                "1. 关键节点触发企业微信通知；2. 可配置免打扰时段；3. 失败可重试。");
        requirementService.submit(r5.id(), cu(lina));
        backdate(r5.id(), 3, null);

        // R6 待分诊
        RequirementDetailResponse r6 = draft(lina, portal.id(), "旧版报表下线",
                "新报表平台上线满一个季度，梳理并下线旧版报表入口与定时任务。",
                RequirementType.ENHANCEMENT, RequirementPriority.LOW, lina, today.plusDays(6),
                "1. 用户访问清单确认；2. 旧入口迁移提示；3. 旧定时任务停用。");
        requirementService.submit(r6.id(), cu(lina));
        requirementService.startTriage(r6.id(), cu(zhangwei));
        backdate(r6.id(), 4, null);

        // R7 待领取 / 待分配
        RequirementDetailResponse r7 = draft(chenjing, portal.id(), "供应商管理模块需求",
                "新增供应商准入、评估与分级管理页面，支持附件上传与到期提醒。",
                RequirementType.FEATURE, RequirementPriority.MEDIUM, chenjing, today.plusDays(6),
                "1. 供应商档案增删改查；2. 准入审批流；3. 资质到期提醒。");
        requirementService.submit(r7.id(), cu(chenjing));
        requirementService.startTriage(r7.id(), cu(zhangwei));
        requirementService.acceptPool(r7.id(), cu(zhangwei));
        backdate(r7.id(), 4, null);

        // R8 已拒绝
        RequirementDetailResponse r8 = draft(chenjing, portal.id(), "公告栏支持定时发布",
                "公告支持预约发布时间并自动上下线。",
                RequirementType.FEATURE, RequirementPriority.MEDIUM, chenjing, today.plusDays(8), null);
        requirementService.submit(r8.id(), cu(chenjing));
        requirementService.reject(r8.id(), new ReasonRequest("与下一阶段内容平台规划重复，暂不单独立项"), cu(zhangwei));
        backdate(r8.id(), 6, null);

        // R9 已取消
        RequirementDetailResponse r9 = draft(lina, portal.id(), "旧活动页文案更新",
                "更新年度活动落地页的规则说明与时间。",
                RequirementType.ENHANCEMENT, RequirementPriority.LOW, lina, today.plusDays(2), null);
        requirementService.submit(r9.id(), cu(lina));
        requirementService.cancel(r9.id(), new ReasonRequest("活动已提前结束，无需更新"), cu(lina));
        backdate(r9.id(), 2, null);

        // R10 挂起中
        RequirementDetailResponse r10 = draft(chenjing, portal.id(), "无障碍改造（读屏与键盘导航）",
                "补全表单控件无障碍标签，支持全站键盘导航与读屏器访问。",
                RequirementType.ENHANCEMENT, RequirementPriority.MEDIUM, chenjing, today.plusDays(1),
                "1. 表单控件读屏标签完整；2. 键盘可完成主流程；3. 对比度符合规范。");
        requirementService.submit(r10.id(), cu(chenjing));
        requirementService.startTriage(r10.id(), cu(zhangwei));
        requirementService.acceptPool(r10.id(), cu(zhangwei));
        requirementService.assign(r10.id(), new AssignRequirementRequest(wangqiang.id()), cu(zhangwei));
        requirementService.logProgress(r10.id(), new LogProgressRequest(new BigDecimal("3.00"),
                "完成读屏问题排查清单"), cu(wangqiang));
        requirementService.hold(r10.id(), new ReasonRequest("依赖第三方组件升级，预计下周恢复"), cu(wangqiang));
        backdate(r10.id(), 6, null);

        // R11 待验收
        RequirementDetailResponse r11 = draft(lina, portal.id(), "搜索联想词优化",
                "搜索框联想词响应慢且不准确，优化联想接口并增加缓存。",
                RequirementType.FEATURE, RequirementPriority.MEDIUM, lina, today.plusDays(1),
                "1. 联想接口 P95 < 120ms；2. 热搜词混排；3. 前缀匹配准确率达标。");
        requirementService.submit(r11.id(), cu(lina));
        requirementService.startTriage(r11.id(), cu(zhangwei));
        requirementService.acceptPool(r11.id(), cu(zhangwei));
        evaluationService.saveEvaluation(r11.id(), new SaveEvaluationRequest(4, 3, new BigDecimal("2.50")), cu(lina));
        requirementService.assign(r11.id(), new AssignRequirementRequest(wangqiang.id()), cu(zhangwei));
        evaluationService.saveChecklist(r11.id(), new SaveChecklistRequest(List.of(
                new ChecklistItemRequest("联想接口 P95 < 120ms", 30, true, 0),
                new ChecklistItemRequest("热搜词混排", 40, true, 1),
                new ChecklistItemRequest("前缀匹配准确率达标", 30, true, 2))), cu(wangqiang));
        requirementService.logProgress(r11.id(), new LogProgressRequest(new BigDecimal("6.00"),
                "完成联想词服务对接与缓存优化"), cu(wangqiang));
        requirementService.submitAcceptance(r11.id(), cu(wangqiang));
        backdate(r11.id(), 5, null);

        // R12 进行中且已逾期（紧急）
        RequirementDetailResponse r12 = draft(lina, portal.id(), "用户操作埋点补齐",
                "补齐首页、列表页、详情页的关键行为埋点，统一事件命名规范。",
                RequirementType.FEATURE, RequirementPriority.URGENT, lina, today.minusDays(2),
                "1. 核心页面埋点覆盖率 100%；2. 事件命名符合规范；3. 数据可正常入库。");
        requirementService.submit(r12.id(), cu(lina));
        requirementService.startTriage(r12.id(), cu(zhangwei));
        requirementService.acceptPool(r12.id(), cu(zhangwei));
        evaluationService.saveEvaluation(r12.id(), new SaveEvaluationRequest(5, 5, new BigDecimal("4.00")), cu(lina));
        requirementService.assign(r12.id(), new AssignRequirementRequest(zhaomin.id()), cu(zhangwei));
        requirementService.logProgress(r12.id(), new LogProgressRequest(new BigDecimal("3.50"),
                "完成首页与列表页埋点"), cu(zhaomin));
        backdate(r12.id(), 8, null);

        // ================================================================ DATAHUB 项目需求
        // R13 已完成（含评估、验收清单、验收通过、提出人反馈）
        RequirementDetailResponse r13 = draft(sunlei, datahub.id(), "数据仓库分层建模",
                "按 ODS / DWD / DWS 三层搭建数据仓库模型，明确各层职责与命名规范。",
                RequirementType.FEATURE, RequirementPriority.HIGH, sunlei, today.plusDays(3),
                "1. ODS 层贴源建模；2. DWD 层明细清洗；3. DWS 汇总层口径一致。");
        requirementService.submit(r13.id(), cu(sunlei));
        requirementService.startTriage(r13.id(), cu(lina));
        requirementService.acceptPool(r13.id(), cu(lina));
        evaluationService.saveEvaluation(r13.id(), new SaveEvaluationRequest(5, 4, new BigDecimal("8.00")), cu(sunlei));
        requirementService.assign(r13.id(), new AssignRequirementRequest(wangqiang.id()), cu(lina));
        evaluationService.saveChecklist(r13.id(), new SaveChecklistRequest(List.of(
                new ChecklistItemRequest("ODS 层建模", 30, true, 0),
                new ChecklistItemRequest("DWD 层建模", 40, true, 1),
                new ChecklistItemRequest("DWS 汇总层建模", 30, true, 2))), cu(wangqiang));
        requirementService.logProgress(r13.id(), new LogProgressRequest(new BigDecimal("10.00"),
                "完成三层建模与口径评审"), cu(wangqiang));
        requirementService.submitAcceptance(r13.id(), cu(wangqiang));
        evaluationService.decideAcceptance(r13.id(), new AcceptanceDecisionRequest(AcceptanceConclusion.PASS, 4,
                "分层建模符合规范，验收通过", null), cu(liuyang));
        evaluationService.submitFeedback(r13.id(), new FeedbackRequest(4, 5, "口径清晰，交付及时"), cu(sunlei));
        backdate(r13.id(), 9, 3);

        // R14 进行中
        RequirementDetailResponse r14 = draft(zhangwei, datahub.id(), "指标口径统一与数据字典",
                "梳理核心经营指标口径并沉淀数据字典，消除同名不同义问题。",
                RequirementType.ENHANCEMENT, RequirementPriority.HIGH, zhangwei, today.plusDays(3),
                "1. 核心指标口径文档；2. 数据字典上线；3. 评审确认无冲突。");
        requirementService.submit(r14.id(), cu(zhangwei));
        requirementService.startTriage(r14.id(), cu(lina));
        requirementService.acceptPool(r14.id(), cu(lina));
        requirementService.assign(r14.id(), new AssignRequirementRequest(sunlei.id()), cu(lina));
        requirementService.logProgress(r14.id(), new LogProgressRequest(new BigDecimal("4.00"),
                "梳理核心指标 32 项"), cu(sunlei));
        backdate(r14.id(), 4, null);

        // R15 待领取 / 待分配
        RequirementDetailResponse r15 = draft(zhangwei, datahub.id(), "ETL 任务监控看板",
                "为离线 ETL 任务提供运行状态、耗时与失败告警的统一监控看板。",
                RequirementType.FEATURE, RequirementPriority.MEDIUM, zhangwei, today.plusDays(6),
                "1. 任务运行状态一览；2. 失败与超时告警；3. 历史耗时趋势。");
        requirementService.submit(r15.id(), cu(zhangwei));
        requirementService.startTriage(r15.id(), cu(lina));
        requirementService.acceptPool(r15.id(), cu(lina));
        backdate(r15.id(), 3, null);

        // R16 草稿
        RequirementDetailResponse r16 = draft(zhangwei, datahub.id(), "数据质量巡检规则",
                "配置空值率、唯一性、及时性等质量规则，每日自动巡检并生成报告。",
                RequirementType.ENHANCEMENT, RequirementPriority.LOW, zhangwei, today.plusDays(5), null);
        backdate(r16.id(), 0, null);

        // R17 已提交
        RequirementDetailResponse r17 = draft(sunlei, datahub.id(), "历史数据归档清理",
                "将超过 3 年的明细数据归档至冷存储，释放主库空间。",
                RequirementType.ENHANCEMENT, RequirementPriority.LOW, sunlei, today.plusDays(7), null);
        requirementService.submit(r17.id(), cu(sunlei));
        backdate(r17.id(), 2, null);

        // R18 待领取（缺陷，高优先级）
        RequirementDetailResponse r18 = draft(sunlei, datahub.id(), "报表导出 Excel 偶发乱码",
                "部分中文表头在导出 Excel 时出现乱码，疑似编码未指定 UTF-8。",
                RequirementType.DEFECT, RequirementPriority.HIGH, sunlei, today.plusDays(4),
                "1. 所有导出场景中文不乱码；2. 回归验证主流 Excel / WPS 打开正常。");
        requirementService.submit(r18.id(), cu(sunlei));
        requirementService.startTriage(r18.id(), cu(lina));
        requirementService.acceptPool(r18.id(), cu(lina));
        backdate(r18.id(), 1, null);

        seedTopologyFacts(portal.id(), datahub.id(), r1.id(), r2.id(), r3.id(), r13.id(), r14.id(), r18.id(),
                zhangwei.id(), lina.id(), wangqiang.id(), zhaomin.id(), liuyang.id(), sunlei.id());
        seedTaskHall(adminEntity.getId(), orgAdmin.id(), zhangwei.id(), lina.id(), wangqiang.id(), zhaomin.id(),
                liuyang.id(), chenjing.id(), sunlei.id());
    }

    /** 任务大厅演示数据：悬赏任务、已结榜/进行中记录与天骄榜排名。 */
    private void seedTaskHall(Long adminId, Long orgAdminId, Long zhangweiId, Long linaId, Long wangqiangId,
                              Long zhaominId, Long liuyangId, Long chenjingId, Long sunleiId) {
        LocalDate today = LocalDate.now();
        Instant now = Instant.now();
        taskHallRankingRepository.save(new TaskHallRanking(zhangweiId, 2680, 12, 18, "天机圣手"));
        taskHallRankingRepository.save(new TaskHallRanking(wangqiangId, 2310, 10, 12, "炼器宗师"));
        taskHallRankingRepository.save(new TaskHallRanking(linaId, 1980, 9, 15, "藏经执笔"));
        taskHallRankingRepository.save(new TaskHallRanking(liuyangId, 1650, 8, 9, "护山真君"));
        taskHallRankingRepository.save(new TaskHallRanking(zhaominId, 1420, 7, 11, "追风行者"));
        taskHallRankingRepository.save(new TaskHallRanking(adminId, 1280, 6, 7, "镇阁长老"));
        taskHallRankingRepository.save(new TaskHallRanking(chenjingId, 960, 5, 8, "妙笔丹青"));
        taskHallRankingRepository.save(new TaskHallRanking(sunleiId, 720, 4, 5, "明镜司正"));
        taskHallRankingRepository.save(new TaskHallRanking(orgAdminId, 540, 3, 4, "引路师兄"));

        taskHallTaskRepository.save(new TaskHallTask(
                "核心链路全链路压测与容量评估",
                "针对统一门户与核心业务链路开展峰值压测，输出容量基线与扩容建议。",
                "宗门大典临近，门户将迎来十倍流量。需要组建临时压测小组，梳理核心链路、设计压测场景并给出可落地的容量评估报告，帮助平台稳住大典流量洪峰。",
                "梳理登录、项目、需求三条核心链路及依赖\n设计并执行峰值与阶梯压测场景\n输出容量基线、瓶颈清单与扩容建议\n沉淀可复用的压测脚本与操作手册",
                TaskCategory.TESTING, TaskRarity.TIAN, 880, "称号 · 破阵先锋", today.plusDays(7), TaskStatus.OPEN,
                "天机阁 · 平台治理组", null, null, null, null, adminId));
        taskHallTaskRepository.save(new TaskHallTask(
                "旧版组件库现代化迁移",
                "将遗留表单与表格组件迁移至统一设计体系，清理过时样式与重复实现。",
                "平台内仍有十余处旧版表单与表格组件，交互和视觉与新版设计体系不一致。接榜后需制定迁移清单、分批替换并保证现有业务回归通过。",
                "盘点旧组件使用范围并给出迁移批次\n完成至少两批组件替换与样式收敛\n补充迁移说明并确保现有页面无回归",
                TaskCategory.ENGINEERING, TaskRarity.DI, 520, "称号 · 炼器宗师", today.plusDays(10), TaskStatus.OPEN,
                "炼器阁 · 前端委员会", null, null, null, null, wangqiangId));
        taskHallTaskRepository.save(new TaskHallTask(
                "零信任接入规范白皮书",
                "整理平台零信任接入最佳实践，形成可对外复用的规范文档。",
                "随着外部系统接入增多，需要一份清晰的零信任接入规范，覆盖身份认证、权限边界、审计留痕与常见问题，作为后续项目的接入依据。",
                "梳理现有认证、鉴权与审计能力\n输出零信任接入原则与标准流程\n补充接入检查表与三个典型案例",
                TaskCategory.DOCUMENTATION, TaskRarity.DI, 460, "称号 · 藏经执笔", today.plusDays(5), TaskStatus.OPEN,
                "藏经阁 · 安全委员会", null, null, null, null, orgAdminId));
        taskHallTaskRepository.save(new TaskHallTask(
                "值班告警降噪专项",
                "收敛重复与低价值告警，提升值班响应效率与告警可读性。",
                "近期值班群告警噪声较大，部分重复告警淹没了真正需要处理的事件。需要梳理告警规则、合并重复项并补齐告警分级和处置指引。",
                "复盘近 14 天告警并识别高噪声来源\n合并重复规则并调整告警分级\n输出值班处置手册与升级路径",
                TaskCategory.OPERATIONS, TaskRarity.XUAN, 360, "称号 · 守护真君", today.plusDays(4), TaskStatus.OPEN,
                "护山大阵 · SRE 小组", null, null, null, null, adminId));
        taskHallTaskRepository.save(new TaskHallTask(
                "数据口径词典校对",
                "校对核心指标口径词典，补齐负责人、计算逻辑与适用场景。",
                "数据中台已沉淀一批核心指标，但部分口径描述与实际报表不一致。需要逐项校对指标定义、计算逻辑、更新频率与责任归属。",
                "校对不少于 30 个核心指标口径\n补齐计算逻辑、更新频率与负责人\n标记存在冲突或过期的条目",
                TaskCategory.DATA, TaskRarity.XUAN, 300, "称号 · 明镜司正", today.plusDays(6), TaskStatus.OPEN,
                "明镜台 · 数据治理组", null, null, null, null, sunleiId));
        taskHallTaskRepository.save(new TaskHallTask(
                "设计系统图标补全计划",
                "补齐平台场景中缺失的常用图标，并统一线性图标风格与命名。",
                "现有图标库缺少一批业务常用图标，导致页面中出现风格不一致的替代方案。需要按照设计规范补齐图标并整理导出与命名。",
                "盘点缺失图标并给出清单\n按统一线宽与圆角规范绘制补齐\n整理图标命名与导出资源包",
                TaskCategory.DESIGN, TaskRarity.HUANG, 180, "称号 · 妙笔丹青", today.plusDays(9), TaskStatus.OPEN,
                "绘卷阁 · 设计中心", null, null, null, null, chenjingId));
        taskHallTaskRepository.save(new TaskHallTask(
                "新人上手手册梳理",
                "整理新员工最常遇到的平台操作，沉淀一页式上手指引。",
                "新同事加入后常反复询问相同的环境配置、权限申请与需求流转问题。需要将这些高频问题整理成简洁易懂的上手手册。",
                "收集近三个月新人高频问题\n编写环境配置与权限申请指引\n补充需求流转示例与常见坑位",
                TaskCategory.DOCUMENTATION, TaskRarity.HUANG, 150, "称号 · 引路师兄", today.plusDays(12), TaskStatus.OPEN,
                "传功堂 · 人才发展组", null, null, null, null, linaId));
        taskHallTaskRepository.save(new TaskHallTask(
                "移动端性能基线采集",
                "采集核心页面在主流移动设备上的加载与交互性能基线，形成优化清单。",
                "移动端体验专项启动，需要先建立可对比的性能基线。接榜后需在统一环境采集指标、记录瓶颈并给出优先级建议。",
                "选定 5 个核心页面与 3 类设备\n采集首屏、交互响应与资源体积数据\n输出性能基线与优先优化清单",
                TaskCategory.ENGINEERING, TaskRarity.DI, 420, "称号 · 追风行者", today.plusDays(3), TaskStatus.CLAIMED,
                "炼器阁 · 移动端小组", zhaominId, "赵敏", now.minusSeconds(86400), null, wangqiangId));
        taskHallTaskRepository.save(new TaskHallTask(
                "日志检索体验优化",
                "优化审计与运行日志检索面板，支持组合筛选与结果高亮。",
                "当前日志检索维度较少，排查问题需要在多个页面之间切换。需要补齐组合筛选、关键字高亮与常用查询保存能力。",
                "梳理现有日志检索入口与使用反馈\n增加组合筛选与关键字高亮\n支持保存常用查询条件",
                TaskCategory.OPERATIONS, TaskRarity.XUAN, 320, "称号 · 听风校尉", today.plusDays(4), TaskStatus.CLAIMED,
                "护山大阵 · 可观测小组", wangqiangId, "王强", now.minusSeconds(7200), null, linaId));
        taskHallTaskRepository.save(new TaskHallTask(
                "跨团队知识库索引搭建",
                "搭建跨团队知识库统一索引，汇总项目文档、操作手册与常见问题。",
                "知识散落在多个文档目录中，查找成本较高。接榜后需要梳理现有知识来源、建立分类索引并验证常用问题能否快速命中。",
                "梳理跨团队文档来源与分类方式\n建立统一索引目录与维护规则\n抽取 20 个高频问题验证检索效果",
                TaskCategory.DOCUMENTATION, TaskRarity.DI, 480, "称号 · 藏经执笔", today.plusDays(2), TaskStatus.CLAIMED,
                "藏经阁 · 知识管理组", adminId, "系统管理员", now.minusSeconds(3600), null, linaId));
        taskHallTaskRepository.save(new TaskHallTask(
                "回归用例自动化补全",
                "补齐核心业务回归用例并接入每日构建，减少重复手工验证。",
                "发版前手工回归耗时较长，需要将高频且稳定的业务路径沉淀为自动化用例，并接入每日构建形成回归屏障。",
                "梳理核心路径并补齐自动化用例\n接入每日构建并输出执行报告\n记录不稳定用例及修复建议",
                TaskCategory.TESTING, TaskRarity.XUAN, 280, "称号 · 守关校尉", today.minusDays(1), TaskStatus.DONE,
                "天机阁 · 质量保障组", liuyangId, "刘洋", now.minusSeconds(5L * 86400), now.minusSeconds(2L * 86400), linaId));
        taskHallTaskRepository.save(new TaskHallTask(
                "跨项目依赖可视化",
                "绘制项目间依赖关系图，识别关键依赖与潜在单点。",
                "多项目并行推进后，项目之间的交付依赖越来越复杂。需要梳理依赖关系、识别关键路径并输出可视化图谱。",
                "收集各项目交付依赖与负责人\n输出可交互的依赖关系图\n标记关键依赖与潜在风险点",
                TaskCategory.DATA, TaskRarity.DI, 450, "称号 · 明镜司正", today.minusDays(2), TaskStatus.DONE,
                "明镜台 · 项目管理组", linaId, "李娜", now.minusSeconds(9L * 86400), now.minusSeconds(3L * 86400), wangqiangId));
        taskHallTaskRepository.save(new TaskHallTask(
                "组件文档站搭建",
                "搭建组件文档与示例展示站，支持在线预览与代码复制。",
                "组件库缺少统一文档站，研发需要反复翻看源码确认用法。需要搭建可搜索、带示例预览的组件文档站。",
                "搭建文档站基础框架与导航\n补充核心组件示例与属性说明\n支持示例预览与代码复制",
                TaskCategory.DESIGN, TaskRarity.HUANG, 200, "称号 · 妙笔丹青", today.minusDays(1), TaskStatus.DONE,
                "绘卷阁 · 设计中心", zhaominId, "赵敏", now.minusSeconds(12L * 86400), now.minusSeconds(4L * 86400), chenjingId));
        taskHallTaskRepository.save(new TaskHallTask(
                "口径变更影响面排查",
                "排查近期指标口径调整对下游报表与看板的影响范围。",
                "数据中台调整了部分核心指标口径，需要评估哪些报表、看板和导出任务受到影响，并同步使用方。",
                "列出受影响报表与看板清单\n核对变更后的数据差异\n协助整理使用方通知要点",
                TaskCategory.DATA, TaskRarity.HUANG, 160, "称号 · 明镜司正", today.plusDays(8), TaskStatus.OPEN,
                "明镜台 · 数据治理组", null, null, null, null, sunleiId));
    }

    private void seedTopologyFacts(Long portalId, Long datahubId, Long r1, Long r2, Long r3, Long r13, Long r14,
                                   Long r18, Long zhangwei, Long lina, Long wangqiang, Long zhaomin,
                                   Long liuyang, Long sunlei) {
        Instant now = Instant.now();
        CodeChange sso = codeChangeRepository.save(new CodeChange(portalId, r1, wangqiang, "a84f91c2", "feature/sso-login",
                "接入 Keycloak OIDC 登录", "统一密码登录与 SSO 回调，补齐异常态页面与会话刷新。",
                List.of(new FileChange("src/auth/OidcCallback.tsx", 112, 10),
                        new FileChange("src/pages/Login.tsx", 136, 52),
                        new FileChange("src/auth/session.ts", 38, 12)),
                "MERGED", now.minusSeconds(6 * 86_400L)));
        codeChangeRepository.savePatch(sso.getId(), SSO_PATCH);
        CodeChange mobile = codeChangeRepository.save(new CodeChange(portalId, r2, zhaomin, "f20d7b1e", "fix/mobile-layout",
                "修复移动端表单溢出", "调整断点、表格容器和导航折叠逻辑，等待返工项复测。",
                List.of(new FileChange("src/styles/mobile.css", 95, 23), new FileChange("src/components/Nav.tsx", 69, 16)),
                "REVIEW", now.minusSeconds(4 * 86_400L)));
        codeChangeRepository.savePatch(mobile.getId(), MOBILE_PATCH);
        codeChangeRepository.save(new CodeChange(portalId, r3, zhaomin, "7be3a9d0", "perf/home-lcp",
                "拆分首屏资源并启用懒加载", "按瀑布图拆分入口资源，加入图片懒加载和静态缓存头。",
                List.of(new FileChange("src/pages/Home.tsx", 178, 90), new FileChange("vite.config.ts", 33, 2)),
                "IN_PROGRESS", now.minusSeconds(2 * 86_400L)));
        CodeChange warehouse = codeChangeRepository.save(new CodeChange(datahubId, r13, wangqiang,
                "c3d15f87", "feature/warehouse-layer", "完成数据仓库分层建模", "新增 ODS、DWD、DWS 分层脚本并补充回归校验。",
                List.of(new FileChange("sql/ods/orders.sql", 128, 14), new FileChange("sql/dwd/order_detail.sql", 204, 65),
                        new FileChange("sql/dws/daily_sales.sql", 172, 38), new FileChange("tests/warehouse.sql", 78, 11)),
                "MERGED", now.minusSeconds(8 * 86_400L)));
        codeChangeRepository.savePatch(warehouse.getId(), WAREHOUSE_PATCH);
        CodeChange warehouseTests = codeChangeRepository.save(new CodeChange(datahubId, r13, wangqiang,
                "d91e2b44", "feature/warehouse-layer", "补齐 DWS 日汇总回归校验", "增加日销售额回溯比对与空值断言，覆盖三层依赖。",
                List.of(new FileChange("sql/dws/daily_sales.sql", 12, 6), new FileChange("tests/dws_daily_sales.sql", 64, 2)),
                "MERGED", now.minusSeconds(7 * 86_400L - 3_600L)));
        codeChangeRepository.savePatch(warehouseTests.getId(), WAREHOUSE_TESTS_PATCH);
        taskReleaseRepository.save(new TaskRelease(r13, warehouse.getId(), lina, "v1.2.0", "生产环境",
                "完成三层数据模型上线，订单明细和日销售额回归校验通过。", now.minusSeconds(2 * 86_400L)));
        taskReleaseRepository.save(new TaskRelease(r1, sso.getId(), lina, "v1.1.0", "生产环境",
                "统一登录页与 SSO 全链路上线，账号密码与 Keycloak 登录均已验证。", now.minusSeconds(86_400L)));
        codeChangeRepository.save(new CodeChange(datahubId, r14, sunlei, "2a0cbd49", "feat/metric-dictionary",
                "统一指标口径与数据字典", "补充指标定义、责任人和变更审批字段。",
                List.of(new FileChange("models/metrics.yml", 278, 32), new FileChange("sql/metrics.sql", 66, 19)),
                "REVIEW", now.minusSeconds(3 * 86_400L)));
        codeChangeRepository.save(new CodeChange(datahubId, r18, wangqiang, "bb17ed32", "fix/excel-utf8",
                "修复 Excel 导出中文乱码", "显式指定 UTF-8 编码并增加 WPS / Excel 回归用例。",
                List.of(new FileChange("src/export/ExcelWriter.java", 38, 15), new FileChange("tests/ExcelWriterTest.java", 58, 3)),
                "READY", now.minusSeconds(6 * 3_600L)));

        // 演示账号先建档，再开始跟踪项目及人事事件。
        jdbcTemplate.update("""
                update audit_logs set occurred_at = case action
                    when 'EMPLOYEE_CREATED' then cast(? as timestamp with time zone)
                    else cast(? as timestamp with time zone) end
                where resource_type = 'EMPLOYEE'
                """, Timestamp.from(now.minusSeconds(15 * 86_400L)), Timestamp.from(now.minusSeconds(14 * 86_400L)));
        saveHrEvent(zhangwei, "ROLE_CHANGED", "项目经理角色确认", "PORTAL 与 DATAHUB 项目经理权限已同步", "COMPLETED", now.minusSeconds(10 * 86_400L));
        saveHrEvent(zhangwei, "PROMOTION", "高级项目经理任命", "任命为高级项目经理，统筹两个交付项目", "COMPLETED", now.minusSeconds(18 * 86_400L));
        saveHrEvent(lina, "EXTERNAL_SYNC", "飞书身份已绑定", "飞书账号 lina.fs 映射到员工目录", "COMPLETED", now.minusSeconds(9 * 86_400L));
        saveHrEvent(lina, "ROLE_CHANGED", "产品负责人任命", "负责产品设计部需求规划与 DATAHUB 产品口径", "COMPLETED", now.minusSeconds(16 * 86_400L));
        saveHrEvent(wangqiang, "ONBOARDING", "后端工程师入职流程", "员工档案、研发中心岗位与项目执行权限已初始化", "COMPLETED", now.minusSeconds(21 * 86_400L));
        saveHrEvent(wangqiang, "DEPARTMENT_TRANSFER", "研发中心岗位确认", "后端工程师岗位与项目执行权限已同步", "COMPLETED", now.minusSeconds(7 * 86_400L));
        saveHrEvent(wangqiang, "ACCESS_REQUEST", "数据中台项目权限申请", "DATAHUB 执行人权限与数据仓库模型库访问待复核", "PENDING", now.minusSeconds(12 * 3_600L));
        saveHrEvent(zhaomin, "ONBOARDING", "前端工程师入职流程", "账号、部门、项目成员关系已完成初始化", "COMPLETED", now.minusSeconds(12 * 86_400L));
        saveHrEvent(zhaomin, "EXTERNAL_SYNC", "钉钉账号映射复核", "钉钉账号 zhaomin.dd 与员工目录映射关系复核通过", "COMPLETED", now.minusSeconds(4 * 86_400L));
        saveHrEvent(liuyang, "ROLE_CHANGED", "验收人权限复核", "PORTAL / DATAHUB 验收权限通过复核", "COMPLETED", now.minusSeconds(5 * 86_400L));
        saveHrEvent(liuyang, "TRAINING", "质量验收专项培训结业", "完成验收清单编制与缺陷分级培训", "COMPLETED", now.minusSeconds(14 * 86_400L));
        saveHrEvent(sunlei, "ACCESS_REQUEST", "数据项目访问申请", "DATAHUB 项目成员与数据字典模块权限待复核", "PENDING", now.minusSeconds(18 * 3_600L));
    }

    private static final String WAREHOUSE_PATCH = """
            diff --git a/sql/ods/orders.sql b/sql/ods/orders.sql
            new file mode 100644
            --- /dev/null
            +++ b/sql/ods/orders.sql
            @@ -0,0 +1,8 @@
            +create table if not exists ods_orders (
            +    order_id      varchar(32) primary key,
            +    user_id       varchar(32) not null,
            +    order_status  varchar(16) not null,
            +    total_amount  numeric(12,2) not null,
            +    paid_at       timestamptz,
            +    created_at    timestamptz not null default now()
            +);
            diff --git a/sql/dwd/order_detail.sql b/sql/dwd/order_detail.sql
            --- a/sql/dwd/order_detail.sql
            +++ b/sql/dwd/order_detail.sql
            @@ -1,4 +1,10 @@
            --- 旧版明细宽表，字段口径未统一
            -drop table if exists dwd_order_detail;
            +create table if not exists dwd_order_detail as
            +select o.order_id,
            +       o.user_id,
            +       o.order_status,
            +       o.total_amount,
            +       o.paid_at
            +from ods_orders o
            +where o.order_status <> 'CANCELLED';
            diff --git a/sql/dws/daily_sales.sql b/sql/dws/daily_sales.sql
            new file mode 100644
            --- /dev/null
            +++ b/sql/dws/daily_sales.sql
            @@ -0,0 +1,5 @@
            +create table if not exists dws_daily_sales as
            +select cast(paid_at as date) as stat_date,
            +       count(distinct order_id) as order_cnt,
            +       sum(total_amount) as gmv
            +from dwd_order_detail
            +group by 1;
            """;

    private static final String WAREHOUSE_TESTS_PATCH = """
            diff --git a/sql/dws/daily_sales.sql b/sql/dws/daily_sales.sql
            --- a/sql/dws/daily_sales.sql
            +++ b/sql/dws/daily_sales.sql
            @@ -1,5 +1,5 @@
             create table if not exists dws_daily_sales as
             select cast(paid_at as date) as stat_date,
                    count(distinct order_id) as order_cnt,
            -       sum(total_amount) as gmv
            +       coalesce(sum(total_amount), 0) as gmv
             from dwd_order_detail
             group by 1;
            diff --git a/tests/dws_daily_sales.sql b/tests/dws_daily_sales.sql
            new file mode 100644
            --- /dev/null
            +++ b/tests/dws_daily_sales.sql
            @@ -0,0 +1,5 @@
            +-- 校验：DWS 日汇总行数、GMV 非空且与 DWD 明细一致
            +select case when count(*) = 0 then 'FAIL: dws_daily_sales is empty' end
            +from dws_daily_sales;
            +select case when gmv is null then 'FAIL: gmv is null' end
            +from dws_daily_sales;
            """;

    private static final String SSO_PATCH = """
            diff --git a/src/auth/OidcCallback.tsx b/src/auth/OidcCallback.tsx
            --- a/src/auth/OidcCallback.tsx
            +++ b/src/auth/OidcCallback.tsx
            @@ -12,6 +12,10 @@ export function OidcCallback() {
               const navigate = useNavigate();
            +  useEffect(() => {
            +    const code = new URLSearchParams(location.search).get('code');
            +    if (!code) { setError('缺少授权码'); return; }
            +    exchangeSession(code).then(saveSession).catch(() => setError('单点登录失败，请重试'));
            +  }, []);
               return <LoginFrame title="正在完成单点登录…" />;
             }
            diff --git a/src/auth/session.ts b/src/auth/session.ts
            --- a/src/auth/session.ts
            +++ b/src/auth/session.ts
            @@ -1,3 +1,8 @@
            +const KEY = 'portal.session';
            +export function saveSession(session: Session) {
            +  sessionStorage.setItem(KEY, JSON.stringify({ ...session, expiresAt: Date.now() + 8 * 3600_000 }));
            +}
            +export function loadSession(): Session | null {
            +  const raw = sessionStorage.getItem(KEY);
            +  return raw ? JSON.parse(raw) : null;
            +}
             export type Session = { token: string; redirectTo?: string };
            """;

    private static final String MOBILE_PATCH = """
            diff --git a/src/styles/mobile.css b/src/styles/mobile.css
            --- a/src/styles/mobile.css
            +++ b/src/styles/mobile.css
            @@ -1,4 +1,7 @@
             @media (max-width: 768px) {
               .form-grid { grid-template-columns: 1fr; }
            +  .table-wrap { overflow-x: auto; -webkit-overflow-scrolling: touch; }
            +  .nav-links { display: none; }
            +  .nav-links.open { display: flex; flex-direction: column; }
             }
            """;

    private void saveHrEvent(Long employeeId, String type, String title, String detail, String status, Instant occurredAt) {
        hrWorkflowEventRepository.save(new HrWorkflowEvent(employeeId, type, title, detail, status, occurredAt));
    }

    private CurrentUser cu(EmployeeResponse employee) {
        return new CurrentUser(employee.id(), employee.employeeNo(), employee.name(), employee.platformRoles());
    }

    private RequirementDetailResponse draft(EmployeeResponse actor, Long projectId, String title, String description,
                                            RequirementType type, RequirementPriority priority,
                                            EmployeeResponse businessOwner, LocalDate dueDate,
                                            String acceptanceCriteria) {
        return requirementService.create(new CreateRequirementRequest(projectId, title, description, type, priority,
                businessOwner == null ? null : businessOwner.id(), dueDate, acceptanceCriteria, null), cu(actor));
    }

    /**
     * 回填需求时间线：把创建时间挪到 daysAgo 天前，提交 / 开始时间按创建后 1h / 2h 推算；
     * 已完成需求把完成时间设为 completedDaysAgo 天前的下午。
     */
    private void backdate(Long requirementId, int daysAgo, Integer completedDaysAgo) {
        // 同一事务内先刷入业务变更，避免提交时的 JPA 更新覆盖回填时间。
        employeeRepository.flush();
        Instant created = LocalDate.now().minusDays(daysAgo).atTime(9, 30).atZone(ZONE).toInstant();
        Instant submitted = created.plusSeconds(3600);
        Instant started = created.plusSeconds(7200);
        Instant last = completedDaysAgo == null ? started.plusSeconds(3600)
                : LocalDate.now().minusDays(completedDaysAgo).atTime(17, 0).atZone(ZONE).toInstant();
        jdbcTemplate.update("""
                        update requirements
                           set created_at = ?,
                               updated_at = ?,
                               submitted_at = case when submitted_at is null then submitted_at else ? end,
                               started_at = case when started_at is null then started_at else ? end
                         where id = ?
                        """,
                Timestamp.from(created), Timestamp.from(last), Timestamp.from(submitted),
                Timestamp.from(started), requirementId);
        if (completedDaysAgo != null) {
            jdbcTemplate.update("update requirements set completed_at = ? where id = ?",
                    Timestamp.from(last), requirementId);
        }
        jdbcTemplate.update("update acceptance_records set created_at = ? where requirement_id = ?",
                Timestamp.from(last), requirementId);
        List<Long> activityIds = jdbcTemplate.queryForList(
                "select id from requirement_activities where requirement_id = ? order by id", Long.class, requirementId);
        for (int i = 0; i < activityIds.size(); i++) {
            Instant time = switch (i) {
                case 0 -> created;
                case 1 -> submitted;
                case 2 -> submitted.plusSeconds(900);
                case 3 -> submitted.plusSeconds(1800);
                case 4 -> started;
                default -> last.minusSeconds(300L * (activityIds.size() - 1 - i));
            };
            jdbcTemplate.update("update requirement_activities set created_at = ? where id = ?",
                    Timestamp.from(time), activityIds.get(i));
        }
        jdbcTemplate.update("""
                        update audit_logs set occurred_at = case action
                            when 'EVALUATION_SAVED' then ?
                            when 'CHECKLIST_UPDATED' then ?
                            when 'FEEDBACK_SUBMITTED' then ?
                            else occurred_at end
                        where resource_type = 'REQUIREMENT' and resource_id = ?
                        """, Timestamp.from(submitted.plusSeconds(2100)), Timestamp.from(started.plusSeconds(600)),
                Timestamp.from(last.plusSeconds(3600)), requirementId);
    }
}
