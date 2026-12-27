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
import com.enterprise.manager.security.CurrentUser;
import com.enterprise.manager.security.PlatformRole;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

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

    public DemoDataSeeder(DepartmentRepository departmentRepository, EmployeeRepository employeeRepository,
                          OrgService orgService, EmployeeService employeeService,
                          ExternalAccountService externalAccountService, ProjectService projectService,
                          ProjectMemberService projectMemberService, RequirementService requirementService,
                          EvaluationService evaluationService, JdbcTemplate jdbcTemplate) {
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
    }

    @Override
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
                "统一门户与登录体验，覆盖移动端适配、性能优化与无障碍改造", zhangwei.id()), admin);
        projectMemberService.add(portal.id(), new AddMemberRequest(lina.id(), ProjectRole.PROJECT_MANAGER), cu(zhangwei));
        projectMemberService.add(portal.id(), new AddMemberRequest(wangqiang.id(), ProjectRole.EXECUTOR), cu(zhangwei));
        projectMemberService.add(portal.id(), new AddMemberRequest(zhaomin.id(), ProjectRole.EXECUTOR), cu(zhangwei));
        projectMemberService.add(portal.id(), new AddMemberRequest(chenjing.id(), ProjectRole.EXECUTOR), cu(zhangwei));
        projectMemberService.add(portal.id(), new AddMemberRequest(liuyang.id(), ProjectRole.ACCEPTOR), cu(zhangwei));

        ProjectDetailResponse datahub = projectService.create(new CreateProjectRequest("DATAHUB", "数据中台建设",
                "数据仓库分层建模、指标口径统一与数据质量治理", lina.id()), admin);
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
                "登录链路与 SSO 均符合验收标准，通过"), cu(liuyang));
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
                "小屏下表单存在横向溢出，请按清单补齐后重新提交验收"), cu(liuyang));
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
                "分层建模符合规范，验收通过"), cu(liuyang));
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
    }

    private CurrentUser cu(EmployeeResponse employee) {
        return new CurrentUser(employee.id(), employee.employeeNo(), employee.name(), employee.platformRoles());
    }

    private RequirementDetailResponse draft(EmployeeResponse actor, Long projectId, String title, String description,
                                            RequirementType type, RequirementPriority priority,
                                            EmployeeResponse businessOwner, LocalDate dueDate,
                                            String acceptanceCriteria) {
        return requirementService.create(new CreateRequirementRequest(projectId, title, description, type, priority,
                businessOwner == null ? null : businessOwner.id(), dueDate, acceptanceCriteria), cu(actor));
    }

    /**
     * 回填需求时间线：把创建时间挪到 daysAgo 天前，提交 / 开始时间按创建后 1h / 2h 推算；
     * 已完成需求把完成时间设为 completedDaysAgo 天前的下午。
     */
    private void backdate(Long requirementId, int daysAgo, Integer completedDaysAgo) {
        Instant created = LocalDate.now().minusDays(daysAgo).atTime(9, 30).atZone(ZONE).toInstant();
        Instant submitted = created.plusSeconds(3600);
        Instant started = created.plusSeconds(7200);
        jdbcTemplate.update("""
                        update requirements
                           set created_at = ?,
                               updated_at = ?,
                               submitted_at = case when submitted_at is null then null else ? end,
                               started_at = case when started_at is null then null else ? end
                         where id = ?
                        """,
                Timestamp.from(created), Timestamp.from(started), Timestamp.from(submitted),
                Timestamp.from(started), requirementId);
        if (completedDaysAgo != null) {
            Instant completed = LocalDate.now().minusDays(completedDaysAgo).atTime(17, 0).atZone(ZONE).toInstant();
            jdbcTemplate.update("update requirements set completed_at = ? where id = ?",
                    Timestamp.from(completed), requirementId);
        }
    }
}