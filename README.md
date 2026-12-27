# 企业管理平台（manager）

面向企业内部的需求、项目、组织与审计一体化工作台。采用模块化单体架构：后端 Spring Boot 4.2.0（JDK 25，MVC 分层），前端 React 19 + TypeScript + Ant Design 6 + Vite。

```
manager/
├── backend/                 # Spring Boot 后端（端口 8080）
│   ├── docs/api.md          # 接口文档
│   └── src/main/java/com/enterprise/manager/
│       ├── bootstrap/       # 启动与演示数据初始化
│       ├── common/          # 统一响应、异常处理、分页
│       ├── security/        # dev 请求头 / OIDC 双模式认证
│       └── modules/         # identity / project / requirement / evaluation
│                            # notification / audit / report
├── frontend/                # React 前端（端口 5173，/api 代理到 8080）
│   └── src/
│       ├── api/             # http 封装、DTO 类型、接口定义
│       ├── auth/            # 身份上下文（开发模式可切换用户）
│       ├── components/      # 布局、通知铃铛、吞吐图
│       ├── pages/           # 总览、需求、项目、成员与权限、审计
│       ├── styles/          # 浅蓝玻璃拟态主题
│       └── ui/              # 枚举元数据、标签、时间格式化
└── .gitignore
```

## 快速开始

前置：JDK 25、Maven 3.8+、Node.js 22+。

```powershell
# 1. 启动后端（dev profile：H2 内存库 + 演示数据自动初始化）
cd H:\manager\backend
mvn spring-boot:run

# 2. 启动前端（另开一个终端）
cd H:\manager\frontend
npm install
npm run dev          # http://127.0.0.1:5173
```

后端首次启动时 Flyway 执行 `V1__init_schema.sql` 建表；库为空且 `app.demo-data.enabled=true` 时，`DemoDataSeeder` 走真实业务服务写入演示数据（重启后因内存库释放会重新初始化）。

### 常用命令

| 场景 | 命令 |
| --- | --- |
| 后端测试（11 个用例：5 个 HTTP 集成测试 + 6 个工作流策略单测） | `cd backend; mvn test` |
| 后端编译 | `cd backend; mvn -DskipTests compile` |
| 前端类型检查 + 生产构建 | `cd frontend; npm run build` |
| 前端本地预览构建产物 | `cd frontend; npm run preview` |
| 真实浏览器端到端冒烟（需先启动前后端 dev 服务与系统 Chrome） | `cd frontend; npm run e2e` |

> 注意：dev 环境使用 `X-Dev-User` 请求头模拟登录，员工号必须大写（如 `ZHANGWEI`）。前端通过 `localStorage` 的 `manager.employeeNo` 记住当前身份，可在右上角下拉切换。

## 演示账号

| 员工号 | 姓名 | 岗位 | 平台角色 | 项目角色 |
| --- | --- | --- | --- | --- |
| `ADMIN` | 系统管理员 | 平台管理员 | 平台管理员、组织管理员 | 非成员（治理只读） |
| `ORGADMIN` | 韩梅 | 组织管理员 | 组织管理员 | 非成员 |
| `ZHANGWEI` | 张伟 | 高级项目经理 | — | PORTAL 项目管理员 / DATAHUB 项目经理 |
| `LINA` | 李娜 | 产品经理 | — | PORTAL 项目经理 / DATAHUB 项目管理员 |
| `WANGQIANG` | 王强 | 后端工程师 | — | PORTAL、DATAHUB 执行人 |
| `ZHAOMIN` | 赵敏 | 前端工程师 | — | PORTAL 执行人 |
| `LIUYANG` | 刘洋 | 测试工程师 | — | PORTAL、DATAHUB 验收人 |
| `CHENJING` | 陈静 | 视觉设计师 | — | PORTAL 执行人 |
| `SUNLEI` | 孙磊 | 数据运营专员 | — | DATAHUB 执行人 |

演示数据：4 个部门（总部 / 研发中心 / 产品设计部 / 运营部）、9 名员工、3 条外部账号绑定、2 个项目（`PORTAL` 企业门户重构、`DATAHUB` 数据中台建设）、18 条需求覆盖全部 11 种状态（含 1 条逾期、2 条已完成并带评估 / 清单 / 验收 / 反馈数据）。

不带 `X-Dev-User` 请求头时，后端回退到 `app.security.dev-default-user`（默认 `ADMIN`）。

## 核心业务规则

- **认证双模式**：`app.security.mode=dev` 用请求头模拟登录；`oidc` 校验 Keycloak 签发的 JWT；员工被停用后无法访问。
- **权限模型**：平台角色（`PLATFORM_ADMIN` / `ORG_ADMIN`）与项目角色（`PROJECT_ADMIN` / `PROJECT_MANAGER` / `ACCEPTOR` / `EXECUTOR`）分离。需求可见范围仅限项目成员；平台管理员可只读查看全局并对 Outbox 运维；审计日志对平台管理员与组织管理员开放。
- **需求工作流**：`DRAFT → SUBMITTED → TRIAGE → OPEN → IN_PROGRESS → IN_REVIEW → DONE`，并支持 `REJECTED / ON_HOLD / REWORK / CANCELLED` 与重开；领取采用原子更新防止并发重复领取；转派、挂起、拒绝、重开、取消均需填写理由并留痕。
- **实施前评估与验收**：业务价值 / 紧急度 / 工作量估算；带权重的验收清单自动计算完成度；验收结论 `PASS` 进入 `DONE`，`REWORK` 退回第 N+1 轮；完成后提出人可提交满意度与及时性反馈。
- **审计与 Outbox**：所有写操作记录审计日志（动作、资源、前后值、理由）；领域事件与业务同事务写入 Outbox，由后台调度器异步派发（`PENDING → SENT / FAILED`，支持人工重试）。
- **外部身份映射**：员工可绑定企业微信 / 钉钉 / 飞书 / Keycloak 上游 / HR / LDAP / Discourse 账号，同一提供方 + 租户 + 外部用户 ID 唯一。

## 前端页面

| 路由 | 页面 | 说明 |
| --- | --- | --- |
| `/overview` | 平台总览 | 近 7/14/30 天 KPI、需求吞吐趋势、状态 / 优先级分布、项目概览、成员负载 |
| `/requirements` | 需求收件箱 | 项目 / 状态（多选）/ 优先级 / 关键字 / 逾期 / 待领取筛选、排序、分页；新建需求；详情抽屉（详情、评估与验收、评论、动态） |
| `/projects` | 项目与任务 | 项目列表、成员与角色维护、新建 / 编辑项目、跳转项目需求 |
| `/org` | 成员与权限 | 员工目录（搜索、筛选、新建、编辑、停用 / 启用、平台角色）、外部账号映射抽屉、部门结构维护 |
| `/audit` | 审计与监控 | 审计日志筛选与前后值展开、Outbox 事件列表 / 负载查看 / 重试（按角色显示权限提示） |

## 配置说明

`backend/src/main/resources/`：

- `application.yml`：默认配置（默认 profile `dev`、端口 8080、安全模式、Outbox 轮询参数）。
- `application-dev.yml`：H2 内存库（PostgreSQL 兼容模式）、开启演示数据。
- `application-test.yml`：测试专用随机 H2 库、关闭演示数据与 Outbox 轮询。
- `application-prod.yml`：PostgreSQL + Keycloak OIDC，通过环境变量注入 `DB_URL`、`DB_USERNAME`、`DB_PASSWORD`、`KEYCLOAK_ISSUER_URI`、`KEYCLOAK_JWK_SET_URI`、`ALLOWED_ORIGINS` 等。

接口清单见 [backend/docs/api.md](backend/docs/api.md)。