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
│                            # attachment / notification / audit / report / topology
├── frontend/                # React 前端（端口 5173，/api 代理到 8080）
│   └── src/
│       ├── api/             # http 封装、DTO 类型、接口定义
│       ├── auth/            # 身份上下文（开发模式可切换用户）
│       ├── components/      # 布局、通知铃铛、吞吐图、附件选择与预览列表
│       ├── pages/           # 总览、员工工作流拓扑、需求、项目、成员与权限、审计
│       ├── styles/          # 浅蓝玻璃拟态主题
│       └── ui/              # 枚举元数据、标签、时间格式化
└── .gitignore
```

## 快速开始

前置：JDK 25、Maven 3.8+、Node.js 22+，开发环境使用 WSL Ubuntu 中的 PostgreSQL 18。
本机开发库为 `manager`，默认连接 `127.0.0.1:5432`，数据库用户为 `manager`。
后端从环境变量或 `backend/.env.local`（Java Properties 格式，已被 Git 忽略）读取 `DB_PASSWORD`，也可用 `DB_URL` 和 `DB_USERNAME` 覆盖默认连接。请从 `backend` 目录启动，以便加载本地配置。

```powershell
# 1. 启动数据库和后端
wsl -d Ubuntu -u root -- service postgresql start
wsl -d Ubuntu -- pg_isready -d manager
cd H:\manager\backend
mvn spring-boot:run

# 2. 启动前端（另开一个终端）
cd H:\manager\frontend
npm install
npm run dev          # http://127.0.0.1:5173
```

Flyway 按版本建立业务表、代码与 HR 记录、文件明细、发布记录和附件表。员工表与部门表均为空且 `app.demo-data.enabled=true` 时，`DemoDataSeeder` 初始化演示数据。开发库中的记录会跨重启保留。

### 常用命令

| 场景 | 命令 |
| --- | --- |
| 后端测试（HTTP 集成与工作流策略，独立 H2 内存库） | `cd backend; mvn test` |
| 后端编译 | `cd backend; mvn -DskipTests compile` |
| 前端类型检查 + 生产构建 | `cd frontend; npm run build` |
| 前端本地预览构建产物 | `cd frontend; npm run preview` |
| 浏览器冒烟（系统 Chrome，含需求、提交、发布写入） | `cd frontend; npm run e2e` |

冒烟脚本使用 `E2E_BASE_URL` 指定的前端，默认指向 `http://127.0.0.1:5173`。如需隔离写入，可在单独的测试环境以 `java -jar target/manager-backend.jar --spring.profiles.active=test --app.demo-data.enabled=true` 启动后端，前端代理应指向该实例。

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
- **权限点配置**：权限点目录（22 项，按需求 / 协作 / 交付 / 项目 / 治理 / 组织分类）支持按岗位（含默认岗位兜底）与平台角色勾选授权。平台管理员、组织管理员可维护岗位权限，平台管理员可维护平台角色权限；「成员与权限 → 权限配置」保存后同步到工作流拓扑的岗位与权限视图。当前权限点用于配置与展示，接口级授权仍按平台角色 / 项目角色校验。
- **需求工作流**：`DRAFT → SUBMITTED → TRIAGE → OPEN → IN_PROGRESS → IN_REVIEW → DONE`，并支持 `REJECTED / ON_HOLD / REWORK / CANCELLED` 与重开；领取采用原子更新防止并发重复领取；转派、挂起、拒绝、重开、取消均需填写理由并留痕。
- **实施前评估与验收**：业务价值 / 紧急度 / 工作量估算；带权重的验收清单自动计算完成度；验收结论 `PASS` 进入 `DONE`，`REWORK` 退回第 N+1 轮；完成后提出人可提交满意度与及时性反馈。
- **附件上传**：新建需求与验收（测试通过 / 返工说明）支持上传图片和常用文档（单个 ≤20MB、最多 10 个），在需求详情与验收记录中可预览、下载；元数据落 `attachments` 表，文件通过独立 `FileStorage` 端口存储。当前以 `LocalFileStorage` 写入本机 `app.storage.local-root` 作为占位实现，分布式对象存储适配器以 `TODO(distributed-storage)` 标记，后续替换实现并切换配置即可。
- **审计与 Outbox**：所有写操作记录审计日志（动作、资源、前后值、理由）；领域事件与业务同事务写入 Outbox，由后台调度器异步派发（`PENDING → SENT / FAILED`，支持人工重试）。
- **外部身份映射**：员工可绑定企业微信 / 钉钉 / 飞书 / Keycloak 上游 / HR / LDAP / Discourse 账号，同一提供方 + 租户 + 外部用户 ID 唯一。

## 前端页面

| 路由 | 页面 | 说明 |
| --- | --- | --- |
| `/overview` | 平台总览 | 近 7/14/30 天 KPI、需求吞吐趋势、状态 / 优先级分布、项目概览、成员负载 |
| `/topology` | 工作流拓扑 | 按设计稿画布展示员工手上一个任务的工作流：发起者、执行人、参与者、测试/验收、最终发布、交付反馈与 HR 流程；可逐级下钻到代码变更 → 提交改动文件与统一差异、测试验收、发布与 HR 流程。支持 `employeeId`、`requirementId` 定位 |
| `/requirements` | 需求收件箱 | 项目 / 状态（多选）/ 优先级 / 关键字 / 逾期 / 待领取筛选、排序、分页；新建需求（可上传图片/文档附件）；详情抽屉（详情与需求附件、评估与验收含测试通过附件、评论、动态） |
| `/projects` | 项目与任务 | 项目列表、成员与角色维护、新建 / 编辑项目、跳转项目需求 |
| `/org` | 成员与权限 | 员工目录（搜索、筛选、新建、编辑、停用 / 启用、平台角色）、外部账号映射抽屉、部门结构维护 |
| `/audit` | 审计与监控 | 审计日志筛选与前后值展开、Outbox 事件列表 / 负载查看 / 重试（按角色显示权限提示） |

全局界面圆角统一收敛：Ant Design 主题 token 设为 `borderRadius 7 / borderRadiusLG 10 / borderRadiusSM 4 / borderRadiusXS 2`；`global.css` 与 `topology.css` 按「18/16→12、14→10、13→12→9、11→8、10→7、9→6、8→6、7/6→5、5→4」整体调小（胶囊标签、进度条与圆形头像保持全圆），详情抽屉内联卡片圆角同步由 12/10 调整为 9/7。

全站交互气泡统一由自绘 `AppTooltip` 接管：源码内的原生 `title` 全部改为 `data-tip`，并在运行时兜底接管 Ant Design 等组件动态写入的 `title`；气泡通过 Portal 挂到 `body`，深色圆角样式配小箭头，自动上下翻转并限制在视口内，悬停或键盘聚焦触发、移出/滚动/点击即隐藏。内容自解释的拓扑画布卡片与中央节点、交付概览表格任务行和左下角小地图不显示气泡，仅图标按钮、时间轴刻度等需要说明的元素保留。

「工作流拓扑」页的数据全部来自 PostgreSQL。交付概览与任务切换只列出当前员工本人名下的任务（本人发起、业务负责、当前或曾经执行、验收、提交代码的需求；仅做过分诊、分派、评论等流程操作的需求不再计入）。一级画布展示某员工手上一个任务（管理员可在顶栏切换员工、在画布左上角切换任务）的四个区域：任务发起、交付执行、测试·发布、流程与组织，含任务核心、发起者、执行人、参与者、测试 / 验收、最终发布、交付反馈与 HR 流程卡片；点击卡片打开右侧详情抽屉，点击卡片上的「下钻」进入更细一级拓扑：代码变更列表（提交 → 改动文件 / 代码差异）、测试验收（验收轮次 / 清单 / 结论与反馈）、发布（发布说明 / 关联提交 / 发布记录）和 HR 流程（员工档案 / 人事流程 / 员工目录同步）。顶部时间轴展示最近 14 天（含今天）的真实日期与当前任务里程碑点，可点击某天或拖动选择连续日期做时间筛选：画布与下钻卡片只保留区间内有动态的节点（其余置灰不可点），「交付概览」任务表与「需求吞吐」柱状图同步过滤；再次点击同一天、点时间筛选芯片上的 × 或「重置」即可取消，所选时段当前任务没有动态时会提示并可点击下方有动态的任务。底部「需求吞吐」近 10 天堆叠图与「交付概览」任务表同样来自接口实时数据；「交付概览」表格每页展示 5 条任务（dock 高度按 5 行任务实际高度固定，5 行完整可见且不出现滚动条），任务总数不设上限，表头工具区的分页器可逐页翻阅全部任务并从当前页往返回跳；每行复选框支持同时勾选多个任务，勾选两个及以上时画布顶部出现「已选任务」切换条，点击标签即可切换当前展示的任务拓扑，取消当前展示任务会自动回退到其余已选任务；表格按优先级、状态与新建时间排序，首次加载会自动定位到默认任务所在页。柱状图鼠标悬停柱内某优先级色块时，对应柱中心显示一条贯穿绘图区的纵向虚线，悬停色块用外扩的浅蓝圆角光圈高亮（圆角随柱形圆角外扩），气泡显示在虚线右侧（右侧放不下时自动翻到左侧）列出该颜色当日的具体数量与占比，鼠标移开即隐藏。拓扑画布背景按设计稿改为浅蓝白底加大面积柔和弧线波浪光晕（内嵌 SVG 背景，已移除原点阵网格），页面底栏与顶栏保持浅蓝半透明过渡；拓扑页内卡片、区域、顶栏芯片、面板与抽屉等的边框统一收敛为 `0.5px` 半透明细线，减弱描边存在感。左下角缩略小地图左缘与左侧导航图标左对齐（导航图标位于小地图上方并保持间距），预览区域与视口框均去除边框。小地图按 1300×560 画布等比例缩放并保留四周内边距，等比镜像当前画布的区域、卡片、色块与筛选置灰状态（切换任务、下钻、搜索与时间筛选后同步变化），视口框随主画布缩放、平移与下钻位移实时更新，点击小地图可定位视口。顶栏原搜索图标按钮改为深色 / 浅色背景切换按钮（月亮 / 太阳图标，悬停显示“切换深色背景”或“切换浅色背景”）；平台总览、需求收件箱、项目与任务、成员与权限、审计与监控等后台页面顶栏的通知按钮左侧也提供同样的切换按钮。主题由 `ThemeContext` 统一管理并写入本地 `manager.theme`（兼容旧的 `manager.topologyTheme`），切换后全站生效且刷新保持：拓扑页浅色为浅蓝波浪背景、深色为深蓝渐变画布与深色玻璃面板；后台页面通过 Ant Design `darkAlgorithm` 与全局深色变量同步切换侧栏、顶栏、卡片、表格、抽屉、弹窗、下拉弹层与输入控件；拓扑时间轴、画布卡片、连线、小地图、底部 dock 面板及详情抽屉也已适配深色。

代码与发布来自库中登记的事实。项目执行人、经理或管理员可在代码变更抽屉中登记提交，文件统计支持粘贴 `git show --format= --numstat` 文本，代码差异支持粘贴同一次提交的 `git show --format= --patch --no-color` 输出，下钻时按需读取并展示统一差异。项目经理或管理员在验收完成后可在发布抽屉中登记发布，随后可从发布拓扑反查关联提交、改动文件与代码差异。HR 区域展示员工目录操作和已入库的人事事件。

## 配置说明

`backend/src/main/resources/`：

- `application.yml`：默认配置（默认 profile `dev`、端口 8080、安全模式、Outbox 轮询参数）。
- `application-dev.yml`：PostgreSQL 持久化开发库、空库初始化演示数据；`app.storage.local-root` 配置附件本地存储目录（默认 `./data/uploads`，已在 `.gitignore` 忽略）。
- `application-test.yml`：测试专用随机 H2 库、关闭演示数据与 Outbox 轮询。
- `application-prod.yml`：PostgreSQL + Keycloak OIDC，通过环境变量注入 `DB_URL`、`DB_USERNAME`、`DB_PASSWORD`、`KEYCLOAK_ISSUER_URI`、`KEYCLOAK_JWK_SET_URI`、`ALLOWED_ORIGINS` 等。

接口清单见 [backend/docs/api.md](backend/docs/api.md)。
