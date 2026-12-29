/**
 * 端到端冒烟脚本：用真实浏览器（Playwright + 本机 Chrome）走完整业务链路并截图。
 *
 * 前置：后端（8080，dev profile + 演示数据）与前端（5173）已启动。
 * 运行：npm run e2e            （需要本机安装 Google Chrome）
 *      E2E_CHANNEL=msedge npm run e2e   使用 Edge
 *      E2E_HEADED=1 npm run e2e         有头模式观察
 *
 * 流程：张伟创建需求并提交 → 李娜分诊、接受到待领取池、分派给赵敏 → 赵敏登记工时并提交验收
 *       → 刘洋验收通过 → 张伟提交反馈、评论、查看动态 → 走查项目 / 成员与权限 / 审计页面
 *       → 员工工作流拓扑（切换任务 / 成员 / HR 流程下钻）→ 赵敏登记提交并下钻代码与差异
 *       → 李娜登记发布并经版本下钻提交、文件差异与发布。
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const BASE = process.env.E2E_BASE_URL || 'http://127.0.0.1:5173';
const here = path.dirname(fileURLToPath(import.meta.url));
const shotsDir = path.join(here, 'screenshots');
fs.mkdirSync(shotsDir, { recursive: true });

const stamp = new Date().toISOString().slice(5, 19).replace(/[-:T]/g, '');
const DOCK_PAGE_SIZE = 5;
const title = `E2E 冒烟：登录页无障碍优化 ${stamp}`;

const issues = [];
const passed = [];
let browser;
let stepNo = 0;

function ok(message) {
  passed.push(message);
  console.log(`  ✓ ${message}`);
}

async function step(name, fn) {
  stepNo += 1;
  console.log(`\n[${stepNo}] ${name}`);
  await fn();
}

async function main() {
  browser = await chromium.launch({
    channel: process.env.E2E_CHANNEL || 'chrome',
    headless: process.env.E2E_HEADED !== '1',
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'zh-CN' });
  const page = await context.newPage();

  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') issues.push(`[step ${stepNo}] [console.${m.type()}] ${m.text()}`);
  });
  page.on('pageerror', (e) => issues.push(`[step ${stepNo}] [pageerror] ${e.message}`));
  page.on('response', (r) => {
    if (r.status() >= 400) issues.push(`[step ${stepNo}] [http ${r.status()}] ${r.request().method()} ${r.url()}`);
  });

  // ------------------------------------------------------------------ 工具函数
  // 等抽屉/弹窗过渡与 toast 消失后再截图，得到稳定的页面状态
  const shot = async (name) => {
    const file = path.join(shotsDir, name);
    await page.waitForTimeout(450);
    await page
      .locator('.ant-message-notice')
      .first()
      .waitFor({ state: 'hidden', timeout: 5000 })
      .catch(() => {});
    await page.waitForTimeout(200);
    await page.screenshot({ path: file });
    return file;
  };

  // antd v6：抽屉主体类名为 .ant-drawer-section，打开时根节点带 .ant-drawer-open
  const drawer = () => page.locator('.ant-drawer-open .ant-drawer-section').last();

  // antd v6：弹窗根节点 .ant-modal（不再有 .ant-modal-content）
  const visibleModal = (text) =>
    page.locator('.ant-modal:visible').filter({ hasText: text }).last();

  const formItem = (scope, label) =>
    scope
      .locator('.ant-form-item')
      .filter({ has: page.locator('.ant-form-item-label', { hasText: label }) })
      .first();

  const pickSelect = async (scope, label, optionText) => {
    await formItem(scope, label).locator('.ant-select').click();
    const option = page
      .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
      .filter({ hasText: optionText })
      .first();
    await option.waitFor({ state: 'visible', timeout: 8000 });
    await option.click();
  };

  const fillInput = async (scope, label, value) => {
    const input = formItem(scope, label).locator('input, textarea').first();
    await input.fill(value);
  };

  const confirmPop = async () => {
    const btn = page.locator('.ant-modal-confirm:visible .ant-btn-primary').last();
    await btn.waitFor({ state: 'visible', timeout: 5000 });
    await btn.click();
  };

  const switchUser = async (employeeNo) => {
    // 登录账号与右上角「查看身份」拆分后，切换操作人需要真正退出并以目标员工重新登录
    const currentNo = (await page.locator('.user-chip .ant-select-content').first().textContent().catch(() => '')) ?? '';
    if (currentNo.includes(` · ${employeeNo} ·`)) return;
    if ((await page.locator('.sider-logout-btn').count()) === 0) {
      await page.goto(`${BASE}/requirements`, { waitUntil: 'networkidle' });
    }
    await page.locator('.sider-logout-btn').click();
    const loginBtn = page.locator(`[data-login-user="${employeeNo}"]`);
    await loginBtn.waitFor({ state: 'visible', timeout: 8000 });
    await loginBtn.click();
    await page.locator('.sider-logout-btn').waitFor({ state: 'visible', timeout: 10000 });
    await page.waitForFunction(
      (no) => (document.querySelector('.user-chip .ant-select-content')?.textContent ?? '').includes(` · ${no} ·`),
      employeeNo,
      { timeout: 8000 },
    );
    // 等登录身份切换后的数据刷新落定
    await page.waitForTimeout(900);
  };

  const expectText = async (locator, text, timeout = 10000) => {
    await locator
      .getByText(text, { exact: false })
      .filter({ visible: true })
      .first()
      .waitFor({ state: 'visible', timeout });
  };

  // 抽屉带遮罩，切换身份前需先关闭抽屉；切换后再从列表重新打开刚创建的需求
  const closeDrawer = async () => {
    await drawer().locator('.ant-drawer-close').click();
    await drawer().waitFor({ state: 'hidden', timeout: 8000 });
  };

  const openNewRequirement = async () => {
    const row = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: stamp }).first();
    await row.waitFor({ state: 'visible', timeout: 8000 });
    await row.locator('a.clickable').click();
    await drawer().waitFor({ state: 'visible', timeout: 8000 });
    await expectText(drawer(), stamp);
    await page.waitForTimeout(600);
  };

  // ------------------------------------------------------------------ 1. 张伟：新建需求草稿
  await step('张伟：新建需求草稿', async () => {
    // 仅首次没有 localStorage 时写入默认身份，避免后续 goto 重载把切换后的身份覆盖回张伟
    await page.addInitScript(() => {
      if (!localStorage.getItem('manager.employeeNo')) localStorage.setItem('manager.employeeNo', 'ZHANGWEI');
    });
    await page.goto(`${BASE}/requirements`, { waitUntil: 'networkidle' });
    await page.locator('.ant-table-tbody tr.ant-table-row').first().waitFor({ state: 'visible' });
    ok('需求列表加载完成');
    const userSelect = page.locator('.user-chip .ant-select');
    await userSelect.hover();
    await page.waitForTimeout(250);
    if ((await page.locator('.app-tooltip').count()) !== 0) {
      throw new Error('顶部员工下拉输入框不应显示 hover 气泡');
    }
    const filterWidths = await page.evaluate(() => {
      const width = (selector) => Math.round(document.querySelector(selector)?.getBoundingClientRect().width ?? 0);
      return {
        project: width('.req-filter-project'),
        status: width('.req-filter-status'),
        priority: width('.req-filter-priority'),
        search: width('.req-filter-search'),
        sort: width('.req-actions .ant-select'),
        toolbarHeight: Math.round(document.querySelector('.req-toolbar')?.getBoundingClientRect().height ?? 0),
      };
    });
    if (filterWidths.project <= 160 || filterWidths.status <= 140 || filterWidths.toolbarHeight > 64) {
      throw new Error(`筛选输入框应随视口自适应加宽并保持布局稳定：${JSON.stringify(filterWidths)}`);
    }
    if (Math.abs(filterWidths.project - filterWidths.status) > 1 || Math.abs(filterWidths.project - filterWidths.search) > 1) {
      throw new Error(`全部项目、状态、搜索标题三个筛选框应等宽：${JSON.stringify(filterWidths)}`);
    }
    if (filterWidths.project > 232) {
      throw new Error(`筛选框不应超过最大宽度 232px：${JSON.stringify(filterWidths)}`);
    }
    if (filterWidths.search < 225) {
      throw new Error(`搜索框宽度应能完整显示「搜索标题 / 描述 / 验收标准」占位文案：${JSON.stringify(filterWidths)}`);
    }
    const switchGroupChildren = await page.locator('.req-filter-switches > span').count();
    if (switchGroupChildren !== 2) {
      throw new Error('仅逾期与仅待领取两个开关应放在同一个整体容器内一起换行');
    }
    await page.setViewportSize({ width: 1920, height: 900 });
    await page.waitForTimeout(200);
    const wideFilterWidths = await page.evaluate(() => {
      const width = (selector) => Math.round(document.querySelector(selector)?.getBoundingClientRect().width ?? 0);
      return {
        project: width('.req-filter-project'),
        status: width('.req-filter-status'),
        search: width('.req-filter-search'),
        toolbarHeight: Math.round(document.querySelector('.req-toolbar')?.getBoundingClientRect().height ?? 0),
      };
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.waitForTimeout(200);
    if (Math.abs(wideFilterWidths.project - wideFilterWidths.status) > 1
      || Math.abs(wideFilterWidths.project - wideFilterWidths.search) > 1
      || wideFilterWidths.project > 232
      || wideFilterWidths.search < 225
      || wideFilterWidths.toolbarHeight > 40) {
      throw new Error(`大屏下筛选框应保持等宽、能完整显示占位文案且不超过最大宽度：${JSON.stringify(wideFilterWidths)}`);
    }
    if (filterWidths.sort < 160) {
      throw new Error(`排序筛选应加宽以完整展示截止日期选项：${JSON.stringify(filterWidths)}`);
    }
    const userSelectTitle = await userSelect.locator('.ant-select-content').getAttribute('title');
    if (userSelectTitle !== null) {
      throw new Error('顶部员工下拉输入框的 title 未清理，仍可能出现原生气泡');
    }
    await userSelect.click();
    await page.waitForTimeout(250);
    if ((await page.locator('.app-tooltip').count()) !== 0) {
      throw new Error('点击顶部员工下拉输入框不应显示气泡');
    }
    if ((await page.locator('.user-chip[data-tip]').count()) !== 0) {
      throw new Error('顶部员工下拉区域不应保留 data-tip 气泡配置');
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
    ok('顶部员工下拉输入框无 hover/点击气泡');

    await page.getByRole('button', { name: /新建需求/ }).click();
    const modal = visibleModal('新建需求');
    await modal.waitFor({ state: 'visible' });
    await page.waitForTimeout(350);

    await pickSelect(modal, '所属项目', '企业门户重构（PORTAL）');
    await fillInput(modal, '需求标题', title);
    await fillInput(modal, '需求描述', '补充键盘导航与读屏支持，覆盖登录页与首页核心路径。');
    await pickSelect(modal, '需求类型', '优化');
    await formItem(modal, '优先级').locator('.ant-select').click();
    const highOption = page
      .locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option')
      .filter({ hasText: '高' })
      .first();
    await highOption.waitFor({ state: 'visible', timeout: 8000 });
    await highOption.hover();
    await page.waitForTimeout(350);
    if ((await page.locator('.app-tooltip').count()) !== 0) {
      throw new Error('下拉框选项不应显示气泡');
    }
    if ((await highOption.getAttribute('title')) !== null) {
      throw new Error('下拉框选项的 title 未清理，仍可能出现原生气泡');
    }
    await highOption.click();
    await pickSelect(modal, '业务负责人', '李娜');
    await fillInput(modal, '验收标准', '1. 键盘可完成全部登录操作；2. axe 扫描无严重问题。');
    await modal.locator('input[type="file"]').setInputFiles({
      name: '需求说明.png',
      mimeType: 'image/png',
      buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
    });
    await expectText(modal, '需求说明.png');

    await modal.evaluate((el) => {
      const base64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
      const bytes = Uint8Array.from(atob(base64), (ch) => ch.charCodeAt(0));
      const clipboard = new DataTransfer();
      clipboard.items.add(new File([bytes], 'image.png', { type: 'image/png', lastModified: Date.now() }));
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: clipboard, bubbles: true, cancelable: true }));
    });
    const pastedChip = modal.locator('.attachment-chip').filter({ hasText: '粘贴图片-' }).first();
    await pastedChip.waitFor({ state: 'visible', timeout: 5000 });
    const pastedName = (await pastedChip.locator('.attachment-chip-name').textContent())?.trim() ?? '';
    if (!/^粘贴图片-\d{8}-\d{6}\.png$/.test(pastedName)) {
      throw new Error(`粘贴图片文件名不正确：${pastedName}`);
    }
    await pastedChip.getByRole('button', { name: `预览 ${pastedName}` }).click();
    const imageViewer = page.locator('.image-viewer');
    await imageViewer.waitFor({ state: 'visible', timeout: 5000 });
    await expectText(imageViewer, pastedName);
    const previewLoaded = await imageViewer
      .locator('.image-viewer-image')
      .evaluate((img) => (img.complete ? img.naturalWidth > 0 : new Promise((resolve) => {
        img.addEventListener('load', () => resolve(true), { once: true });
        img.addEventListener('error', () => resolve(false), { once: true });
      })));
    if (!previewLoaded) throw new Error('粘贴图片预览未正常加载');
    await imageViewer.getByRole('button', { name: '放大' }).click();
    await expectText(imageViewer, '125%');
    await imageViewer.getByRole('button', { name: '旋转' }).click();
    await imageViewer.getByRole('button', { name: '适应窗口' }).click();
    await expectText(imageViewer, '100%');
    await imageViewer.getByRole('button', { name: '关闭图片预览' }).click();
    await imageViewer.waitFor({ state: 'hidden', timeout: 5000 });
    await pastedChip.getByRole('button', { name: `移除 ${pastedName}` }).click();
    await pastedChip.waitFor({ state: 'detached', timeout: 5000 });
    ok('支持 Ctrl+V 粘贴剪贴板图片并以图片查看器预览');

    await modal.getByRole('button', { name: /创建草稿/ }).click();
    await drawer().waitFor({ state: 'visible' });
    await expectText(drawer(), title);
    await expectText(drawer(), '草稿');
    await expectText(drawer(), '需求附件');
    await expectText(drawer(), '需求说明.png');
    const reqDownloadPromise = page.waitForEvent('download');
    await drawer().getByRole('button', { name: '下载 需求说明.png' }).click();
    const reqDownload = await reqDownloadPromise;
    if (reqDownload.suggestedFilename() !== '需求说明.png') {
      throw new Error(`需求附件下载文件名不正确：${reqDownload.suggestedFilename()}`);
    }
    ok('创建草稿成功，需求附件已上传、回显并可下载');
    await shot('01-drawer-draft.png');
  });

  // ------------------------------------------------------------------ 2. 张伟：提交需求
  await step('张伟：提交需求', async () => {
    await drawer().getByRole('button', { name: '提交需求', exact: true }).click();
    await confirmPop();
    await expectText(drawer(), '已提交');
    ok('提交成功，状态变为「已提交」');
  });

  // ------------------------------------------------------------------ 3. 李娜：分诊 → 待领取池 → 分派给赵敏
  await step('李娜：分诊并分派给赵敏', async () => {
    await closeDrawer();
    await switchUser('LINA');
    await openNewRequirement();
    const triage = drawer().getByRole('button', { name: '开始分诊', exact: true });
    await triage.waitFor({ state: 'visible', timeout: 10000 });
    ok('切换为项目经理后重新打开需求，出现分诊操作按钮');

    await triage.click();
    await confirmPop();
    await expectText(drawer(), '待分诊');

    await drawer().getByRole('button', { name: '接受到待领取池', exact: true }).click();
    await confirmPop();
    await expectText(drawer(), '待领取');

    await drawer().getByRole('button', { name: '分派执行人', exact: true }).click();
    const modal = visibleModal('分派执行人');
    await modal.waitFor({ state: 'visible' });
    await pickSelect(modal, '执行人', '赵敏');
    await modal.getByRole('button', { name: /确\s*认/ }).click();
    await modal.waitFor({ state: 'hidden' });
    await expectText(drawer(), '进行中');
    await expectText(drawer(), '赵敏');
    ok('分诊 → 待领取 → 分派给赵敏成功，状态变为「进行中」');
    await shot('02-drawer-in-progress.png');
  });

  // ------------------------------------------------------------------ 4. 赵敏：登记工时并提交验收
  await step('赵敏：登记工时并提交验收', async () => {
    await closeDrawer();
    await switchUser('ZHAOMIN');
    await openNewRequirement();
    const progress = drawer().getByRole('button', { name: '登记工时', exact: true });
    await progress.waitFor({ state: 'visible', timeout: 10000 });
    await progress.click();

    const modal = visibleModal('登记工时与进度');
    await modal.waitFor({ state: 'visible' });
    await fillInput(modal, '本次工时（小时）', '2.5');
    await fillInput(modal, '进度说明', '完成键盘导航与读屏标签改造');
    await modal.getByRole('button', { name: /确\s*认/ }).click();
    await modal.waitFor({ state: 'hidden' });
    await expectText(drawer(), '2.5 小时');
    ok('登记工时 2.5 小时成功');

    await drawer().getByRole('button', { name: '提交验收', exact: true }).click();
    const materialModal = visibleModal('提交验收材料');
    await materialModal.waitFor({ state: 'visible' });
    await materialModal.locator('textarea').fill('E2E：已完成交付并上传材料供 AI 评估');
    await materialModal.getByRole('button', { name: /确\s*认/ }).click();
    await materialModal.waitFor({ state: 'hidden' });
    await expectText(drawer(), '待验收');
    ok('提交验收成功，状态变为「待验收」');
  });

  // ------------------------------------------------------------------ 5. 刘洋：验收通过
  await step('刘洋：验收通过', async () => {
    await closeDrawer();
    await switchUser('LIUYANG');
    await openNewRequirement();
    await drawer().getByRole('tab', { name: '评估与验收' }).click();
    const acceptBtn = drawer().getByRole('button', { name: '验收通过', exact: true });
    await acceptBtn.waitFor({ state: 'visible', timeout: 10000 });

    await acceptBtn.click();
    const modal = visibleModal('验收通过');
    await modal.waitFor({ state: 'visible' });
    await modal.locator('input[type="file"]').setInputFiles([
      {
        name: '测试截图.png',
        mimeType: 'image/png',
        buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=', 'base64'),
      },
      {
        name: '测试报告.pdf',
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4\nE2E acceptance report\n%%EOF\n', 'utf8'),
      },
    ]);
    await expectText(modal, '测试截图.png');
    await expectText(modal, '测试报告.pdf');
    await fillInput(modal, '验收意见', 'E2E：功能符合验收标准');
    await modal.getByRole('button', { name: /确\s*认/ }).click();
    await modal.waitFor({ state: 'hidden' });

    await expectText(drawer(), '已完成');
    await expectText(drawer(), '第 1 轮');
    await expectText(drawer(), 'E2E：功能符合验收标准');
    await expectText(drawer(), '测试通过附件');
    await expectText(drawer(), '测试截图.png');
    await expectText(drawer(), '测试报告.pdf');
    const accDownloadPromise = page.waitForEvent('download');
    await drawer().getByRole('button', { name: '下载 测试报告.pdf' }).click();
    const accDownload = await accDownloadPromise;
    if (accDownload.suggestedFilename() !== '测试报告.pdf') {
      throw new Error(`验收附件下载文件名不正确：${accDownload.suggestedFilename()}`);
    }
    ok('验收通过成功，生成第 1 轮验收记录，测试通过图片/文档附件已上传、回显并可下载');
    await shot('03-evaluation-pass.png');
  });

  // ------------------------------------------------------------------ 6. 张伟：反馈、评论、动态
  await step('张伟：提交反馈、发表评论、查看动态', async () => {
    await closeDrawer();
    await switchUser('ZHANGWEI');
    await openNewRequirement();
    await drawer().getByRole('tab', { name: '评估与验收' }).click();
    const feedbackBox = drawer().getByPlaceholder('仅用于需求质量与协作改进，不直接关联绩效');
    await feedbackBox.waitFor({ state: 'visible', timeout: 10000 });
    await feedbackBox.fill('E2E：交付质量高，响应及时');
    await drawer().getByRole('button', { name: '提交反馈', exact: true }).click();
    await expectText(drawer(), 'E2E：交付质量高，响应及时');
    ok('提出人反馈提交成功');

    await drawer().getByRole('tab', { name: '评论' }).click();
    const commentBox = drawer().getByPlaceholder('写下你的评论或补充说明…');
    await commentBox.waitFor({ state: 'visible' });
    await commentBox.fill('E2E 评论：已确认验收通过。');
    await drawer().getByRole('button', { name: '发布评论', exact: true }).click();
    await expectText(drawer(), 'E2E 评论：已确认验收通过。');
    ok('评论发表成功');

    await drawer().getByRole('tab', { name: '动态' }).click();
    await expectText(drawer(), '验收通过');
    ok('动态时间线展示验收记录');
    await shot('04-feedback-comments.png');
  });

  // ------------------------------------------------------------------ 7. 列表回显
  await step('需求列表回显新需求', async () => {
    await closeDrawer();
    // 搜索刚创建的需求
    const search = page.getByPlaceholder('搜索标题 / 描述 / 验收标准');
    await search.fill(stamp);
    await search.press('Enter');
    const row = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: stamp }).first();
    await row.waitFor({ state: 'visible', timeout: 8000 });
    await expectText(row, '已完成');
    ok('列表中可检索到新需求且状态为「已完成」');
  });

  // ------------------------------------------------------------------ 8. 页头通知跳转需求
  await step('点击页头通知进入对应需求并打开详情操作', async () => {
    const bell = page.getByRole('button', { name: '通知', exact: true }).first();
    await bell.waitFor({ state: 'visible', timeout: 8000 });
    await bell.click();
    const pop = page.locator('.ant-popover:not(.ant-popover-hidden)').filter({ hasText: '的通知' }).last();
    await pop.waitFor({ state: 'visible', timeout: 5000 });
    const notifItem = pop.locator('.notif-item').first();
    await notifItem.waitFor({ state: 'visible', timeout: 8000 });
    await expectText(notifItem, '需求');
    await notifItem.click();
    await page.waitForFunction(() => new URL(window.location.href).searchParams.get('open'), null, { timeout: 8000 });
    const openedDrawer = drawer();
    await openedDrawer.waitFor({ state: 'visible', timeout: 8000 });
    await expectText(openedDrawer, '提出人');
    await openedDrawer.getByRole('tab', { name: '评论' }).click();
    await openedDrawer.getByPlaceholder('写下你的评论或补充说明…').waitFor({ state: 'visible', timeout: 5000 });
    await openedDrawer.getByRole('tab', { name: '详情' }).click();
    await expectText(openedDrawer, '提出人');
    await shot('04-notification-open-requirement.png');
    await closeDrawer();
    ok('点击页头通知跳转到对应需求并打开详情抽屉，可切换页签进行操作');
  });

  // ------------------------------------------------------------------ 9. 项目列表、编辑与文档
  await step('项目列表分页、编辑项目信息与项目文档上传', async () => {
    await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
    await page.locator('.ant-table-tbody tr.ant-table-row').first().waitFor({ state: 'visible', timeout: 10000 });
    await expectText(page.locator('.ant-table-thead'), '编辑');
    await expectText(page.locator('.ant-pagination'), '共 2 条项目');

    // 表格省略单元格的气泡应贴近该行文字，而不是贴在整个单元格（行高）上方
    const descCell = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: '企业门户重构' }).first().locator('td').nth(5);
    await descCell.hover();
    await page.locator('.app-tooltip').waitFor({ state: 'visible', timeout: 3000 });
    const tooltipGap = await descCell.evaluate((cell) => {
      const tip = document.querySelector('.app-tooltip');
      if (!tip) return null;
      const range = document.createRange();
      range.selectNodeContents(cell);
      const textRect = range.getBoundingClientRect();
      return Math.round(textRect.top - tip.getBoundingClientRect().bottom);
    });
    if (tooltipGap === null || tooltipGap < 0 || tooltipGap > 12) {
      throw new Error(`气泡与列表行文字之间的垂直间隙应贴近（0~12px），实际 ${tooltipGap}`);
    }
    await page.mouse.move(10, 10);

    // 项目详情仍可通过项目名称打开，并展示项目附件区域
    await page.locator('.ant-table-tbody a.clickable').filter({ hasText: '企业门户重构' }).first().click();
    const projectDrawer = drawer();
    await projectDrawer.waitFor({ state: 'visible' });
    await expectText(projectDrawer, '项目成员');
    await expectText(projectDrawer, '项目附件');
    await expectText(projectDrawer, '暂无项目附件');
    await closeDrawer();

    // 项目管理员通过「编辑」直接修改项目信息并上传项目文档
    const portalRow = page.locator('.ant-table-tbody tr.ant-table-row').filter({ hasText: '企业门户重构' }).first();
    await portalRow.getByRole('button', { name: /编\s*辑/ }).click();
    const editModal = visibleModal('编辑项目');
    await editModal.waitFor({ state: 'visible' });
    const nameLabel = editModal.locator('.ant-form-item-label').filter({ hasText: '项目名称' }).first();
    await nameLabel.hover();
    await page.waitForTimeout(250);
    if ((await page.locator('.app-tooltip').count()) !== 0) {
      throw new Error('表单标题不应显示 hover 气泡');
    }
    if ((await nameLabel.locator('[title]').count()) !== 0) {
      throw new Error('表单标题的 title 未清理，仍可能出现原生气泡');
    }
    await fillInput(editModal, '项目描述', 'E2E：已补充项目范围与交付里程碑');
    await editModal.locator('input[type="file"]').setInputFiles({
      name: '项目范围说明.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\nE2E project scope\n%%EOF\n', 'utf8'),
    });
    await expectText(editModal, '项目范围说明.pdf');
    await shot('05-project-edit.png');
    await editModal.getByRole('button', { name: '保存修改' }).click();
    await editModal.waitFor({ state: 'hidden' });

    await page.locator('.ant-table-tbody a.clickable').filter({ hasText: '企业门户重构' }).first().click();
    await projectDrawer.waitFor({ state: 'visible' });
    await expectText(projectDrawer, 'E2E：已补充项目范围与交付里程碑');
    await expectText(projectDrawer, '项目范围说明.pdf');
    await shot('05-project-detail.png');
    await closeDrawer();
    ok('项目列表分页、编辑项目信息与项目文档上传正常');

    // 组织管理员新建项目时上传立项文档
    await switchUser('ADMIN');
    await page.goto(`${BASE}/projects`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: /新建项目/ }).click();
    const createModal = visibleModal('新建项目');
    await createModal.waitFor({ state: 'visible' });
    const codeLabel = createModal.locator('.ant-form-item-label').filter({ hasText: '项目编码' }).first();
    await codeLabel.hover();
    await page.waitForTimeout(250);
    if ((await page.locator('.app-tooltip').count()) !== 0) {
      throw new Error('新建项目表单标题不应显示 hover 气泡');
    }
    if ((await codeLabel.locator('[title]').count()) !== 0) {
      throw new Error('新建项目表单标题的 title 未清理');
    }
    await fillInput(createModal, '项目编码', `E2E${stamp}`);
    await fillInput(createModal, '项目名称', 'E2E 新建项目');
    await fillInput(createModal, '项目描述', 'E2E：新建项目附带立项文档');
    await pickSelect(createModal, '初始项目管理员', '王强');
    await createModal.locator('input[type="file"]').setInputFiles({
      name: '项目立项文档.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\nE2E project brief\n%%EOF\n', 'utf8'),
    });
    await expectText(createModal, '项目立项文档.pdf');
    await createModal.getByRole('button', { name: /确\s*认/ }).click();
    await createModal.waitFor({ state: 'hidden' });
    const createdDrawer = drawer();
    await createdDrawer.waitFor({ state: 'visible' });
    await expectText(createdDrawer, 'E2E 新建项目');
    await expectText(createdDrawer, '项目附件');
    await expectText(createdDrawer, '项目立项文档.pdf');
    await closeDrawer();
    await expectText(page.locator('.ant-pagination'), '共 3 条项目');
    ok('新建项目可上传项目文档，详情回显并展示分页');
  });

  // ------------------------------------------------------------------ 9. 页面走查
  await step('走查项目、成员与权限、审计页面', async () => {
    await page.goto(`${BASE}/org`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '外部账号' }).first().click();
    const orgDrawer = drawer();
    await orgDrawer.waitFor({ state: 'visible' });
    await expectText(orgDrawer, '已绑定账号');
    await shot('06-org-external.png');
    await orgDrawer.locator('.ant-drawer-close').click();
    await orgDrawer.waitFor({ state: 'hidden' });
    ok('外部账号映射抽屉渲染正常');

    // 审计与 Outbox 仅治理管理员可见：切换回平台管理员
    await switchUser('ADMIN');
    await page.goto(`${BASE}/audit`, { waitUntil: 'networkidle' });
    await page.locator('.ant-table-tbody tr.ant-table-row').first().waitFor({ state: 'visible', timeout: 10000 });
    await shot('07-audit.png');
    await page.getByRole('tab', { name: 'Outbox 事件' }).click();
    await page.waitForTimeout(800);
    await shot('08-outbox.png');
    ok('审计日志与 Outbox 页签渲染正常');
  });

  const graph = page.getByRole('region', { name: '员工工作流拓扑画布' });
  const nodeDrawer = () => page.locator('.drawer.open');
  const closeNodeDrawer = async () => {
    await nodeDrawer().locator('.d-close').click();
    await page.waitForFunction(() => !document.querySelector('.drawer.open'), null, { timeout: 5000 });
  };
  const commit = Date.now().toString(16);
  const version = `test-${stamp}`;
  const openDelivery = async (user) => {
    await page.goto(`${BASE}/requirements`, { waitUntil: 'networkidle' });
    await switchUser(user);
    await openNewRequirement();
    await drawer().getByRole('link', { name: '查看工作流拓扑' }).click();
    await expectText(graph, stamp);
  };

  await step('管理员：员工工作流拓扑切换员工、任务并下钻 HR 流程', async () => {
    await page.goto(`${BASE}/org`, { waitUntil: 'networkidle' });
    await page.getByRole('link', { name: '赵敏', exact: true }).click();
    await expectText(page.locator('.empwrap'), '赵敏');
    await graph.locator('.tcard[data-card="task"]').waitFor({ state: 'visible', timeout: 10000 });
    ok('从员工目录进入员工工作流拓扑画布，默认加载真实任务');
    await graph.locator('.taskchip .chip').click();
    await graph.locator('.task-pop .task-opt').filter({ hasText: stamp }).click();
    await expectText(graph.locator('.tcard[data-card="task"]'), stamp);
    await expectText(graph.locator('.tcard[data-card="requester"]'), '张伟');
    await expectText(graph.locator('.tcard[data-card="assignee"]'), '赵敏');
    await expectText(graph.locator('.tcard[data-card="test"]'), '刘洋');
    ok('任务核心展示发起者、执行人、测试者与最终发布');

    await graph.locator('.tcard[data-card="participants"]').click();
    await expectText(nodeDrawer(), '成员与职责');
    await expectText(nodeDrawer(), '刘洋');
    await nodeDrawer().locator('.wf-person').filter({ hasText: '刘洋' }).getByRole('button', { name: /查看工作流/ }).click();
    await expectText(page.locator('.empwrap'), '刘洋');
    await expectText(graph.locator('.tcard[data-card="task"]'), stamp);
    ok('切换参与者后保留同一任务上下文并显示其工作流');

    await graph.locator('.tcard[data-card="hr"] .mini').click();
    await expectText(page.locator('.drillbar'), 'HR 流程拓扑');
    const dirCard = graph.locator('.tcard[data-card^="dir-event-"]').filter({ hasText: '建立员工档案' });
    await dirCard.click();
    await expectText(nodeDrawer(), '建立员工档案');
    await expectText(nodeDrawer(), '员工目录');
    await closeNodeDrawer();
    await page.locator('.drillbar .back').click();
    ok('HR 流程下钻显示来自员工目录与人事流程的真实记录');
  });

  await step('管理员：时间轴点击/拖动筛选工作流与交付概览', async () => {
    await page.goto(`${BASE}/topology?employeeId=5`, { waitUntil: 'networkidle' });
    await expectText(page.locator('.empwrap'), '王强');
    await graph.locator('.tcard[data-card="task"]').waitFor({ state: 'visible', timeout: 10000 });
    if (!(await graph.locator('.tcard[data-card="task"]').innerText()).includes('统一登录页改版与 SSO 接入')) {
      await graph.locator('.taskchip .chip').click();
      await graph.locator('.task-pop .task-opt').filter({ hasText: '统一登录页改版与 SSO 接入' }).click();
    }
    await expectText(graph.locator('.tcard[data-card="task"]'), '统一登录页改版与 SSO 接入');
    const ticks = page.locator('.ticks .tick');
    await ticks.first().waitFor({ state: 'visible', timeout: 10000 });
    const tickCount = await ticks.count();
    if (tickCount !== 14) throw new Error(`时间轴刻度应为 14 天，实际 ${tickCount}`);
    if ((await page.locator('.ticks .tick[data-tip]').count()) !== 0) {
      throw new Error('时间筛选刻度不应再挂气泡提示');
    }
    let releaseIdx = -1;
    for (let i = 0; i < tickCount; i++) {
      await ticks.nth(i).click();
      await page.waitForFunction(() => !!document.querySelector('.chip.time'), null, { timeout: 5000 });
      const releaseClass = await graph.locator('.tcard[data-card="release"]').getAttribute('class');
      if (!releaseClass.includes('dim')) {
        releaseIdx = i;
        break;
      }
    }
    if (releaseIdx < 0) throw new Error('时间轴中未找到包含发布节点的日期');
    const releaseTick = page.locator(`.ticks .tick[data-index="${releaseIdx}"]`);
    await expectText(page.locator('.chip.time'), '时间');
    await expectText(page.locator('.tablecard .meta'), '筛选后');
    if ((await graph.locator('.tcard[data-card="release"]').getAttribute('class')).includes('dim')) {
      throw new Error('发布节点不应被时间筛选置灰');
    }
    if (!(await graph.locator('.tcard[data-card="test"]').getAttribute('class')).includes('dim')) {
      throw new Error('非发布日的验收节点应被置灰');
    }
    ok('时间轴展示 14 天真实日期；单击日期即按当天筛选画布与交付概览');

    const prevTick = page.locator(`.ticks .tick[data-index="${releaseIdx - 1}"]`);
    const fromBox = await releaseTick.boundingBox();
    const toBox = await prevTick.boundingBox();
    await page.mouse.move(fromBox.x + fromBox.width / 2, fromBox.y + fromBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(toBox.x + toBox.width / 2, toBox.y + toBox.height / 2, { steps: 8 });
    await page.mouse.up();
    await expectText(page.locator('.trange .bdg'), '2 天');
    await expectText(page.locator('.chip.time'), '–');
    if ((await graph.locator('.tcard[data-card="test"]').getAttribute('class')).includes('dim')) {
      throw new Error('区间内验收节点不应被置灰');
    }
    if (!(await graph.locator('.tcard[data-card="code"]').getAttribute('class')).includes('dim')) {
      throw new Error('区间外代码变更节点应被置灰');
    }
    await shot('10a-workflow-time-range.png');
    ok('拖动时间轴选中连续两天：出现区间条与「2 天」徽标，画布按区间过滤');

    const todayTick = page.locator('.ticks .tick.now');
    await todayTick.click();
    await expectText(page.locator('.timehint'), '当前任务在');
    await expectText(page.locator('.tablecard .meta'), '筛选后');
    await shot('10b-workflow-time-today.png');
    await todayTick.click();
    await page.waitForFunction(() => !document.querySelector('.chip.time'), null, { timeout: 5000 });
    ok('选择今天且当前任务无动态时给出提示；再次点击同一天取消筛选');

    await releaseTick.click();
    await expectText(page.locator('.chip.time'), '时间');
    await page.locator('.chip.reset').click();
    await page.waitForFunction(() => !document.querySelector('.chip.time'), null, { timeout: 5000 });
    if ((await graph.locator('.stage .tcard.dim').count()) !== 0) {
      throw new Error('重置后仍存在被置灰节点');
    }
    await expectText(page.locator('.tablecard .meta'), '5 个关联任务');
    ok('重置清除时间筛选，画布与任务表恢复全量');
  });

  await step('管理员：交付概览分页且展示 5 条无滚动条，可多选任务并切换拓扑', async () => {
    // 切换到李娜（名下 7 个任务，超过单页 5 条）验证分页
    await page.locator('.empwrap .hchip').click();
    await page.locator('.emp-pop .emp-item').filter({ hasText: '李娜' }).click();
    await expectText(page.locator('.empwrap'), '李娜');
    await expectText(page.locator('.tablecard .meta'), '个关联任务');
    const metaText = await page.locator('.tablecard .meta').innerText();
    const totalTasks = Number((metaText.match(/(\d+)\s*个关联任务/) ?? [])[1] ?? 0);
    if (totalTasks <= 5) throw new Error(`李娜应关联超过 5 个任务以验证分页，实际 ${totalTasks}`);
    const pageCount = Math.ceil(totalTasks / DOCK_PAGE_SIZE);
    const lastPageRows = totalTasks - (pageCount - 1) * DOCK_PAGE_SIZE;
    await graph.locator('.tcard[data-card="task"]').waitFor({ state: 'visible', timeout: 10000 });
    if ((await page.locator('.task-overview').count()) !== 0) {
      throw new Error('拓扑页应直接展示任务拓扑画布，不应再出现并行任务起点总览');
    }
    const rows = page.locator('.tablecard table.svc tbody tr');
    const pager = page.locator('.dock-pager');
    const nextBtn = pager.getByRole('button', { name: '下一页' });
    const prevBtn = pager.getByRole('button', { name: '上一页' });
    await expectText(pager, `第 1 / ${pageCount} 页`);
    if (await rows.count() !== DOCK_PAGE_SIZE) throw new Error(`交付概览第一页应显示 ${DOCK_PAGE_SIZE} 条任务，实际 ${await rows.count()}`);
    const metrics = await page.locator('.tablecard .tablescroll').evaluate((el) => {
      const last = el.querySelector('tbody tr:last-child');
      const box = el.getBoundingClientRect();
      return {
        clientH: el.clientHeight,
        scrollH: el.scrollHeight,
        clientW: el.clientWidth,
        scrollW: el.scrollWidth,
        lastRowBottom: last ? last.getBoundingClientRect().bottom : box.top,
        boxBottom: box.bottom,
      };
    });
    if (metrics.scrollH > metrics.clientH + 1 || metrics.scrollW > metrics.clientW + 1) {
      throw new Error(`交付概览不应出现滚动条：${JSON.stringify(metrics)}`);
    }
    if (metrics.lastRowBottom > metrics.boxBottom + 0.5) throw new Error('第 5 行任务应完整显示在表格可视区域内');
    const rowTitle = async (index) => (await rows.nth(index).locator('.nm').innerText()).trim();
    const firstTitle = await rowTitle(0);
    const secondTitle = await rowTitle(1);
    if (await prevBtn.isDisabled() !== true) throw new Error('第一页时上一页按钮应为禁用状态');

    for (let pageNo = 2; pageNo <= pageCount; pageNo += 1) {
      const beforeTitle = await rowTitle(0);
      await nextBtn.click();
      await expectText(pager, `第 ${pageNo} / ${pageCount} 页`);
      const expectedRows = pageNo === pageCount ? lastPageRows : DOCK_PAGE_SIZE;
      if (await rows.count() !== expectedRows) {
        throw new Error(`交付概览第 ${pageNo} 页应显示 ${expectedRows} 条任务，实际 ${await rows.count()}`);
      }
      if ((await rowTitle(0)) === beforeTitle) throw new Error(`翻到第 ${pageNo} 页后任务列表应发生变化`);
    }
    if (await nextBtn.isDisabled() !== true) throw new Error('最后一页时下一页按钮应为禁用状态');
    for (let pageNo = pageCount - 1; pageNo >= 1; pageNo -= 1) {
      await prevBtn.click();
      await expectText(pager, `第 ${pageNo} / ${pageCount} 页`);
    }
    ok(`交付概览每页 ${DOCK_PAGE_SIZE} 条任务、第 5 行完整可见且表格无滚动条；${totalTasks} 个任务分 ${pageCount} 页可完整翻阅`);

    // 多选：勾选第二种任务后顶部出现已选任务切换条
    const firstCheck = rows.nth(0).locator('.ck');
    const secondCheck = rows.nth(1).locator('.ck');
    if ((await firstCheck.getAttribute('aria-checked')) !== 'true') throw new Error('当前任务在交付概览中应默认勾选');
    await secondCheck.click();
    if ((await secondCheck.getAttribute('aria-checked')) !== 'true') throw new Error('点击复选框后任务应保持勾选');
    if ((await firstCheck.getAttribute('aria-checked')) !== 'true') throw new Error('多选后先前勾选的任务不应被取消');
    await expectText(page.locator('.selbar'), '已选任务 2');
    await expectText(page.locator('.selbar'), firstTitle);
    await expectText(page.locator('.selbar'), secondTitle);
    await page.locator('.selbar .seltab').nth(1).locator('.stab-main').click();
    await expectText(graph.locator('.tcard[data-card="task"]'), secondTitle);
    await expectText(page.locator('.selbar .seltab.on'), secondTitle);
    await expectText(pager, `第 1 / ${pageCount} 页`);
    await shot('10d-workflow-dock-pagination.png');

    // 取消当前任务（还剩另一项已选任务）→ 自动切回并收起多选切换条
    await page.locator('.selbar .seltab').nth(1).locator('.stab-x').click();
    await expectText(graph.locator('.tcard[data-card="task"]'), firstTitle);
    if ((await page.locator('.selbar').count()) !== 0) throw new Error('仅剩一个已选任务时不应再显示多选切换条');
    ok('交付概览支持多选任务，顶部切换条可切换拓扑，取消时自动回退到剩余已选任务');
  });

  await step('管理员：需求吞吐悬停色块显示纵向虚线与气泡，移开即隐藏', async () => {
    const chart = page.locator('.chartcard');
    const tip = page.locator('.ctip');
    const guide = page.locator('.cguide');
    const plot = page.locator('.plot');
    const overlaps = (a, b) => !(a.y + a.height <= b.y + 0.5 || a.y >= b.y + b.height - 0.5
      || a.x + a.width <= b.x + 0.5 || a.x >= b.x + b.width - 0.5);
    if (await tip.count() !== 0 || await guide.count() !== 0) throw new Error('初始不应显示需求吞吐气泡与虚线');

    const mmdd = (offset) => {
      const d = new Date();
      d.setDate(d.getDate() + offset);
      return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    };
    const d4 = mmdd(-4);
    const d1 = mmdd(-1);
    const d8 = mmdd(-8);
    const bar1224 = chart.locator(`.bars .cb[data-date="${d4}"]`);
    await bar1224.locator('.sg.m').hover();
    await expectText(tip, `${d4} · 高优`);
    await expectText(tip.locator('.big b'), '1');
    await expectText(tip, '占当日 33%');
    await page.waitForTimeout(220);
    const hoverStyle = await bar1224.locator('.sg.m').evaluate((el) => {
      const cs = getComputedStyle(el);
      return { radius: cs.borderRadius, shadow: cs.boxShadow };
    });
    if (hoverStyle.shadow.includes('inset') || !hoverStyle.shadow.includes('2px') || !hoverStyle.radius.startsWith('4px')) {
      throw new Error(`悬停高亮应为外扩圆角光圈（内嵌白边会让内角变方）：${JSON.stringify(hoverStyle)}`);
    }
    let tb = await tip.boundingBox();
    let gb = await guide.boundingBox();
    const bar1224Box = await bar1224.boundingBox();
    const plotBox = await plot.boundingBox();
    let sb = await bar1224.locator('.sg.m').boundingBox();
    if (!tb || !gb || !bar1224Box || !plotBox || !sb) throw new Error('虚线与气泡应可见');
    if (Math.abs((gb.x + gb.width / 2) - (bar1224Box.x + bar1224Box.width / 2)) > 2) throw new Error('纵向虚线应位于悬停柱的中心');
    if (Math.abs(gb.y - plotBox.y) > 2 || Math.abs(gb.height - plotBox.height) > 2) throw new Error('纵向虚线应贯穿绘图区高度');
    if (tb.x < gb.x + gb.width + 4) throw new Error('气泡应显示在纵向虚线右侧');
    if (overlaps(tb, sb)) throw new Error('气泡不应遮挡悬停的高优色块');
    const chartBox = await chart.boundingBox();
    if (!chartBox || tb.x < chartBox.x || tb.x + tb.width > chartBox.x + chartBox.width
      || tb.y < chartBox.y || tb.y + tb.height > chartBox.y + chartBox.height) {
      throw new Error('气泡应完整落在需求吞吐卡片内');
    }
    await shot('10c-workflow-throughput-tip.png');

    const bar1227 = chart.locator(`.bars .cb[data-date="${d1}"]`);
    await bar1227.locator('.sg.l').hover();
    await expectText(tip, `${d1} · 常规`);
    await expectText(tip.locator('.big b'), '1');
    await expectText(tip, '占当日 50%');
    tb = await tip.boundingBox();
    gb = await guide.boundingBox();
    if (!tb || !gb) throw new Error('右侧柱的气泡与虚线应可见');
    if (tb.x + tb.width > gb.x - 4) throw new Error('右侧空间不足时气泡应翻到纵向虚线左侧');
    if (tb.x < chartBox.x || tb.x + tb.width > chartBox.x + chartBox.width) {
      throw new Error('翻到左侧的气泡仍应完整落在卡片内');
    }

    await bar1227.locator('.sg.m').hover();
    await expectText(tip, `${d1} · 高优`);
    await expectText(tip.locator('.big b'), '1');
    await expectText(tip, '占当日 50%');

    const bar1220 = chart.locator(`.bars .cb[data-date="${d8}"]`);
    await bar1220.locator('.sg.h').hover();
    await expectText(tip, `${d8} · 紧急`);
    await expectText(tip.locator('.big b'), '1');
    await expectText(tip, '占当日 100%');
    tb = await tip.boundingBox();
    gb = await guide.boundingBox();
    if (!tb || !gb || tb.x < gb.x + gb.width + 4) throw new Error('悬停紧急色块时气泡应显示在虚线右侧');
    ok('悬停色块在对应柱中心显示贯穿绘图区的纵向虚线，气泡位于虚线右侧（右侧放不下自动翻到左侧），不遮挡悬停色块');

    await page.locator('.chartcard .panel-head .ttl').hover();
    await page.waitForFunction(() => !document.querySelector('.ctip') && !document.querySelector('.cguide'), null, { timeout: 5000 });
    ok('鼠标移开后气泡与纵向虚线同时隐藏');
  });

  await step('赵敏：登记代码变更，下钻提交、文件与代码差异', async () => {
    await openDelivery('ZHAOMIN');
    await graph.locator('.tcard[data-card="code"]').click();
    await expectText(nodeDrawer(), '0 个提交');
    await nodeDrawer().getByRole('button', { name: /登记代码变更/ }).click();
    const modal = visibleModal('登记代码变更');
    await fillInput(modal, '提交标题', '完善登录页读屏支持');
    await fillInput(modal, '提交哈希', commit);
    await fillInput(modal, '分支', 'fix/login-a11y');
    await pickSelect(modal, '提交状态', '已合并');
    await fillInput(modal, '文件变更', '12\t2\tsrc/Login.tsx\n6 0 tests/login accessible.ts');
    await fillInput(modal, '代码差异', [
      'diff --git a/src/Login.tsx b/src/Login.tsx',
      '@@ -1 +1 @@',
      '-<input />',
      '+<input aria-label="用户名" />',
    ].join('\n'));
    await modal.getByRole('button', { name: /保\s*存/ }).click();
    await modal.waitFor({ state: 'hidden' });
    await expectText(nodeDrawer(), commit.slice(0, 8));
    ok('登记代码变更后拓扑抽屉实时刷新提交记录');

    await nodeDrawer().getByRole('button', { name: /下钻代码变更拓扑/ }).click();
    await expectText(page.locator('.drillbar'), '代码变更');
    await expectText(graph.locator('.tcard[data-card^="change-"]'), commit.slice(0, 8));
    await graph.locator('.tcard[data-card^="change-"]').first().click();
    await expectText(nodeDrawer(), '改动文件');
    await expectText(nodeDrawer(), 'tests/login accessible.ts');
    await expectText(nodeDrawer().locator('.wf-file').filter({ hasText: 'tests/login accessible.ts' }), '+6');
    await expectText(nodeDrawer().locator('pre'), '+<input aria-label="用户名" />');
    ok('下钻到提交后按需加载统一差异并显示改动文件');
    await closeNodeDrawer();
    await page.locator('.drillbar .back').click();
    await expectText(graph.locator('.tcard[data-card="release"]'), '尚未登记发布');
    ok('代码变更已合并但未发布，任务画布提示待发布');
  });

  await step('李娜：登记发布，通过版本反查提交、文件与差异', async () => {
    await openDelivery('LINA');
    await graph.locator('.tcard[data-card="release"]').click();
    await expectText(nodeDrawer(), '暂无发布记录');
    await nodeDrawer().getByRole('button', { name: /登记发布/ }).click();
    const modal = visibleModal('登记发布');
    await fillInput(modal, '发布版本', version);
    await fillInput(modal, '发布环境', '测试环境');
    await pickSelect(modal, '关联提交', commit);
    await fillInput(modal, '发布说明', '无障碍回归通过');
    await modal.getByRole('button', { name: /保\s*存/ }).click();
    await modal.waitFor({ state: 'hidden' });
    await expectText(nodeDrawer(), version);
    await closeNodeDrawer();
    await page.reload({ waitUntil: 'networkidle' });
    await expectText(graph.locator('.tcard[data-card="release"]'), version);
    ok('刷新后发布记录仍保存在真实数据库中');

    await graph.locator('.tcard[data-card="release"] .mini').click();
    await expectText(page.locator('.drillbar'), version);
    await graph.locator('.tcard[data-card="rel-change"]').click();
    await expectText(nodeDrawer(), 'src/Login.tsx');
    await expectText(nodeDrawer().locator('pre'), '-<input />');
    await nodeDrawer().locator('.wf-file').filter({ hasText: 'src/Login.tsx' }).click();
    await expectText(nodeDrawer(), '文件代码差异');
    await expectText(nodeDrawer().locator('pre'), '-<input />');
    await nodeDrawer().getByRole('button', { name: /打开所属提交/ }).click();
    await expectText(nodeDrawer(), '关联发布');
    await nodeDrawer().locator('.wf-row').filter({ hasText: version }).click();
    await expectText(nodeDrawer(), '无障碍回归通过');
    await shot('09-workflow-release.png');
    ok('从发布版本下钻关联提交与文件差异，并可回到对应发布');
    await closeNodeDrawer();
    await page.locator('.drillbar .back').click();
    await shot('10-workflow-topology.png');
  });

  await step('张伟：拓扑页通知铃铛下拉展示系统通知', async () => {
    await page.goto(`${BASE}/requirements`, { waitUntil: 'networkidle' });
    await switchUser('ZHANGWEI');
    await page.goto(`${BASE}/topology`, { waitUntil: 'networkidle' });
    await page.locator('#btnBell').waitFor({ state: 'visible', timeout: 10000 });
    const pop = page.locator('.notif-pop');
    if (await pop.evaluate((el) => el.classList.contains('open'))) {
      throw new Error('通知下拉默认不应打开');
    }
    await page.locator('#btnBell').click();
    const openPop = page.locator('.notif-pop.open');
    await openPop.waitFor({ state: 'visible', timeout: 5000 });
    await expectText(openPop, '系统通知');
    const firstItem = openPop.locator('.notif-opt').first();
    await firstItem.waitFor({ state: 'visible', timeout: 8000 });
    const firstTitle = (await firstItem.locator('.nt').textContent())?.trim() ?? '';
    if (!firstTitle) throw new Error('系统通知列表项缺少标题');
    await shot('11-topology-notifications.png');
    await page.keyboard.press('Escape');
    await openPop.waitFor({ state: 'hidden', timeout: 5000 });
    ok('拓扑页通知铃铛点击弹出系统通知下拉列表');
  });

  await step('张伟：拓扑页品牌居中、头像圆角与人员信息弹层', async () => {
    const avatar = page.locator('.profilewrap .avatar');
    await avatar.waitFor({ state: 'visible', timeout: 8000 });
    const layout = await page.evaluate(() => {
      const av = document.querySelector('.profilewrap .avatar');
      const btn = document.querySelector('.topbar .blackbtn');
      const brand = document.querySelector('.topbar .brand');
      const chip = document.querySelector('.topbar .hchip');
      const centerY = (el) => {
        const r = el.getBoundingClientRect();
        return r.top + r.height / 2;
      };
      if (!av || !btn || !brand || !chip) return null;
      return {
        avatar: getComputedStyle(av).borderRadius,
        button: getComputedStyle(btn).borderRadius,
        brandY: centerY(brand),
        chipY: centerY(chip),
      };
    });
    if (!layout || layout.avatar !== layout.button) {
      throw new Error(`头像圆角应与左侧按钮一致：${JSON.stringify(layout)}`);
    }
    if (Math.abs(layout.brandY - layout.chipY) > 1) {
      throw new Error(`左侧品牌应与右侧内容垂直居中：${JSON.stringify(layout)}`);
    }
    await avatar.click();
    const profilePop = page.locator('.profile-pop.open');
    await profilePop.waitFor({ state: 'visible', timeout: 5000 });
    await expectText(profilePop, '张伟');
    await expectText(profilePop, 'ZHANGWEI');
    await profilePop.getByRole('button', { name: '退出登录' }).waitFor({ state: 'visible' });
    await shot('12-topology-profile.png');
    await page.keyboard.press('Escape');
    await profilePop.waitFor({ state: 'hidden', timeout: 5000 });
    ok('左侧品牌与右侧内容垂直居中，头像圆角与左侧按钮一致，点击弹出人员信息');
  });

  await step('张伟：任务大厅浏览悬赏卡片、查看详情接榜与天骄榜排名', async () => {
    await page.goto(`${BASE}/task-hall`, { waitUntil: 'networkidle' });
    await page.locator('.hall-tree-task').first().waitFor({ state: 'visible', timeout: 10000 });
    const hallCards = page.locator('.hall-tree-task');
    const cardCount = await hallCards.count();
    if (cardCount < 6) {
      throw new Error(`任务大厅拓扑树应展示悬赏节点，实际 ${cardCount} 张`);
    }
    const rarityLabels = ['圣级悬赏', '天级悬赏', '地级悬赏', '玄级悬赏', '黄级悬赏', '凡级悬赏'];
    const rarityCount = await page.locator('.hall-tree-rarity').count();
    if (rarityCount !== rarityLabels.length) {
      throw new Error(`任务大厅应按悬赏等级分成 ${rarityLabels.length} 个父节点，实际 ${rarityCount} 个`);
    }
    for (const rarityLabel of rarityLabels) {
      if ((await page.locator('.hall-tree-rarity-head').filter({ hasText: rarityLabel }).count()) !== 1) {
        throw new Error(`拓扑树父节点应包含「${rarityLabel}」`);
      }
    }
    const categoryWithTasks = page.locator('.hall-tree-category').filter({ has: page.locator('.hall-tree-task') }).first();
    const categoryHead = categoryWithTasks.locator('.hall-tree-category-head');
    const categoryExpand = categoryWithTasks.locator('.hall-tree-expand-tasks');
    await categoryHead.waitFor({ state: 'visible', timeout: 5000 });
    await expectText(page.locator('.hall-tree-root'), '任务大厅');
    const categoryTasks = categoryWithTasks.locator('.hall-tree-task');
    const tasksBeforeCollapse = await categoryTasks.count();
    const expandHeightBefore = await categoryExpand.evaluate((el) => Math.round(el.getBoundingClientRect().height));
    if (tasksBeforeCollapse < 1 || expandHeightBefore < 20) {
      throw new Error(`类别叶子展开时应展示悬赏节点：${tasksBeforeCollapse} 个，高度 ${expandHeightBefore}`);
    }
    await categoryHead.click();
    await page.waitForTimeout(420);
    if ((await categoryHead.getAttribute('aria-expanded')) !== 'false') {
      throw new Error('点击类别叶子后应切换为折叠状态');
    }
    const expandHeightAfter = await categoryExpand.evaluate((el) => Math.round(el.getBoundingClientRect().height));
    if (expandHeightAfter > 1) {
      throw new Error(`折叠类别叶子后悬赏节点应收起：高度 ${expandHeightBefore} → ${expandHeightAfter}`);
    }
    await categoryHead.click();
    await page.waitForTimeout(420);
    if ((await categoryHead.getAttribute('aria-expanded')) !== 'true') {
      throw new Error('再次点击类别叶子应恢复展开');
    }
    const expandHeightRestored = await categoryExpand.evaluate((el) => Math.round(el.getBoundingClientRect().height));
    if (expandHeightRestored < 20) {
      throw new Error(`再次点击类别叶子应恢复显示悬赏节点：高度 ${expandHeightRestored}`);
    }
    const rankRows = page.locator('.hall-rank-row');
    if ((await rankRows.count()) < 5) {
      throw new Error('天骄榜应展示排名列表');
    }
    if ((await page.locator('.hall-rank-row.me').count()) !== 1) {
      throw new Error('天骄榜应高亮当前登录者的排名');
    }
    await expectText(page.locator('.hall-hero'), '任务大厅');
    await expectText(page.locator('.hall-board'), '天骄榜');

    // 鼠标悬停卡片不应发生位移（先滚动到完全可见，避免 hover 自动滚动干扰测量）
    await hallCards.first().scrollIntoViewIfNeeded();
    await page.waitForTimeout(120);
    const firstCardBoxBefore = await hallCards.first().boundingBox();
    await hallCards.first().hover();
    await page.waitForTimeout(220);
    const firstCardBoxAfter = await hallCards.first().boundingBox();
    if (!firstCardBoxBefore || !firstCardBoxAfter || Math.abs(firstCardBoxAfter.y - firstCardBoxBefore.y) > 0.5) {
      throw new Error(`悬停卡片不应上下位移：${JSON.stringify({ before: firstCardBoxBefore, after: firstCardBoxAfter })}`);
    }

    await page.mouse.move(10, 10);
    await shot('20-task-hall.png');

    // 点击卡片查看详情并接榜
    const firstCard = hallCards.first();
    const claimedTitle = (await firstCard.locator('.hall-tree-task-title').innerText()).trim();
    await firstCard.click();
    const hallDrawer = page.locator('.hall-drawer-content');
    // 防止与顶部测试步骤中的抽屉重名状态
    await page.waitForTimeout(120);
    await hallDrawer.waitFor({ state: 'visible', timeout: 5000 });
    await expectText(hallDrawer, claimedTitle);
    await expectText(hallDrawer, '试炼要求');
    await hallDrawer.locator('.hall-claim-btn').click();
    await hallDrawer.locator('.hall-claimed-note').waitFor({ state: 'visible', timeout: 8000 });
    await expectText(hallDrawer.locator('.hall-drawer-footer'), '上传交付并提交');
    await shot('21-task-hall-detail.png');
    await hallDrawer.locator('.hall-drawer-close').click();
    await hallDrawer.waitFor({ state: 'hidden', timeout: 5000 });

    // 我的接榜筛选可看到刚接下的任务
    await page.locator('.hall-filter-tab').filter({ hasText: '我的接榜' }).click();
    await expectText(page.locator('.hall-tree'), claimedTitle);
    await page.locator('.hall-tree-drill').waitFor({ state: 'visible', timeout: 5000 });
    await expectText(page.locator('.hall-tree-drill'), '已下钻至');
    if ((await page.locator('.hall-tree-rarity.drill-match').count()) === 0) {
      throw new Error('顶部筛选下钻后应高亮命中的悬赏等级父节点');
    }
    await page.locator('.hall-filter-tab').filter({ hasText: '可接榜' }).click();
    if ((await page.locator('.hall-tree .hall-tree-task-title').allInnerTexts()).some((t) => t.trim() === claimedTitle)) {
      throw new Error('接榜后该任务不应继续出现在可接榜列表');
    }
    ok('任务大厅卡片、详情接榜、我的接榜筛选与天骄榜正常');
  });

  await step('张伟：任务大厅发榜并校验不能接自己的悬赏', async () => {
    await page.goto(`${BASE}/task-hall`, { waitUntil: 'networkidle' });
    await page.locator('.hall-tree-task').first().waitFor({ state: 'visible', timeout: 8000 });

    // 普通员工可从任务大厅直接发榜；操作按钮 hover 不应出现边框
    const publishBtn = page.locator('.hall-publish-btn');
    await publishBtn.hover();
    await page.waitForTimeout(200);
    const publishHoverBorder = await publishBtn.evaluate((el) => {
      const style = getComputedStyle(el);
      return { borderStyle: style.borderTopStyle, borderWidth: style.borderTopWidth };
    });
    if (publishHoverBorder.borderStyle !== 'none' || publishHoverBorder.borderWidth !== '0px') {
      throw new Error(`发榜按钮 hover 不应出现边框：${JSON.stringify(publishHoverBorder)}`);
    }
    await publishBtn.click();
    const publishModal = page.locator('.hall-publish-modal .ant-modal');
    await publishModal.waitFor({ state: 'visible', timeout: 5000 });
    const publishedTitle = `E2E 发榜悬赏 ${Date.now().toString().slice(-6)}`;
    await publishModal.locator('#title').fill(publishedTitle);
    await publishModal.locator('#summary').fill('由张伟在任务大厅公开发布的端到端验证悬赏。');
    await publishModal.locator('#description').fill('验证任何员工都可以发榜，发布后立即出现在可接榜列表中。');
    await publishModal.locator('#requirements').fill('梳理现状并给出清单\n完成改造并补充说明');
    await publishModal.locator('#rewardTitle').fill('称号 · 试炼榜主');
    await publishModal.locator('.hall-publish-submit').click();

    const hallDrawer = page.locator('.hall-drawer-content');
    await hallDrawer.waitFor({ state: 'visible', timeout: 8000 });
    await expectText(hallDrawer, publishedTitle);
    await expectText(hallDrawer, '试炼要求');
    await expectText(hallDrawer, '要求');
    await expectText(hallDrawer, '完成改造并补充说明');
    await expectText(hallDrawer.locator('.hall-issued-note'), '这是你发布的悬赏');
    await expectText(hallDrawer.locator('.hall-drawer-footer'), '我发布的悬赏');
    if ((await hallDrawer.locator('.hall-claim-btn').count()) !== 0) {
      throw new Error('自己发布的悬赏不应展示立即接榜按钮');
    }
    await shot('22-task-hall-published.png');
    await hallDrawer.locator('.hall-drawer-close').click();
    await hallDrawer.waitFor({ state: 'hidden', timeout: 5000 });

    // 发榜后自动回到可接榜，并显示「我发布的」标记
    const publishedCard = page.locator('.hall-tree-task').filter({ hasText: publishedTitle });
    await publishedCard.waitFor({ state: 'visible', timeout: 5000 });
    await expectText(publishedCard.locator('.hall-card-issued'), '我发布的');
    await expectText(publishedCard.locator('.hall-card-issuer'), '张伟');
    await shot('23-task-hall-after-publish.png');
    ok('普通员工发榜成功，详情与可接榜列表正确回显且不能接自己的悬赏');
  });

  await step('任务大厅悬赏全流程：接榜交付、退回重提、审批评分、全员下载与关榜发功勋', async () => {
    const wfTitle = `E2E 悬赏流转 ${Date.now().toString().slice(-6)}`;
    const hallDrawer = page.locator('.hall-drawer-content');
    const actionModal = page.locator('.hall-action-modal .ant-modal:visible').last();

    // 张伟发榜
    await page.locator('.hall-publish-btn').click();
    const publishModal = page.locator('.hall-publish-modal .ant-modal');
    await publishModal.waitFor({ state: 'visible', timeout: 5000 });
    await publishModal.locator('#title').fill(wfTitle);
    await publishModal.locator('#summary').fill('验证接榜交付、审批、评分与关榜发功勋的端到端悬赏。');
    await publishModal.locator('#description').fill('接榜人可上传交付说明与附件，发榜人审批评分后关闭悬赏。');
    await publishModal.locator('#requirements').fill('完成改造并上传交付说明\n等待发榜人审批评分');
    await publishModal.locator('.hall-publish-submit').click();
    await hallDrawer.waitFor({ state: 'visible', timeout: 8000 });
    await expectText(hallDrawer, wfTitle);
    await hallDrawer.locator('.hall-drawer-close').click();
    await hallDrawer.waitFor({ state: 'hidden', timeout: 5000 });

    const openTaskFor = async (employeeNo) => {
      await switchUser(employeeNo);
      await page.goto(`${BASE}/task-hall`, { waitUntil: 'networkidle' });
      await page.locator('.hall-search input').fill(wfTitle);
      const card = page.locator('.hall-tree-task').filter({ hasText: wfTitle }).first();
      await card.waitFor({ state: 'visible', timeout: 8000 });
      await card.click();
      await hallDrawer.waitFor({ state: 'visible', timeout: 5000 });
      await expectText(hallDrawer, wfTitle);
    };

    // 李娜接榜并上传交付说明与附件
    await openTaskFor('LINA');
    await hallDrawer.locator('.hall-claim-btn').click();
    await hallDrawer.locator('.hall-claimed-note').filter({ hasText: '你已接下此榜' }).waitFor({ state: 'visible', timeout: 8000 });
    await expectText(hallDrawer.locator('.hall-drawer-footer'), '上传交付并提交');
    await hallDrawer.locator('.hall-drawer-footer .hall-claim-btn').click();
    await actionModal.waitFor({ state: 'visible', timeout: 5000 });
    await actionModal.locator('#hall-submit-note').fill('已完成专项改造并整理验收记录，请发榜人审阅。');
    await actionModal.locator('input[type="file"]').setInputFiles({
      name: '交付说明.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('E2E 交付附件内容', 'utf-8'),
    });
    await actionModal.locator('.attachment-chip-name').filter({ hasText: '交付说明.txt' }).waitFor({ state: 'visible', timeout: 5000 });
    await actionModal.locator('.ant-modal-footer .ant-btn-primary').click();
    await actionModal.waitFor({ state: 'hidden', timeout: 10000 });
    await expectText(hallDrawer, '交付说明');
    await expectText(hallDrawer, '已完成专项改造并整理验收记录');
    await expectText(hallDrawer, '交付说明.txt');
    await expectText(hallDrawer.locator('.hall-events'), '提交交付');
    await expectText(hallDrawer.locator('.hall-drawer-footer'), '已提交 · 待审批');
    await shot('24-task-hall-submitted.png');
    await hallDrawer.locator('.hall-drawer-close').click();
    await hallDrawer.waitFor({ state: 'hidden', timeout: 5000 });

    // 其他员工刘洋可以查看交付内容并下载附件
    await openTaskFor('LIUYANG');
    await expectText(hallDrawer, '已完成专项改造并整理验收记录');
    await expectText(hallDrawer, '交付说明.txt');
    await expectText(hallDrawer.locator('.hall-events'), '接榜');
    await expectText(hallDrawer.locator('.hall-drawer-footer'), '已提交 · 待审批');
    const downloadBtn = hallDrawer.getByRole('button', { name: '下载 交付说明.txt' });
    await downloadBtn.waitFor({ state: 'visible', timeout: 5000 });
    const [download] = await Promise.all([
      page.waitForEvent('download', { timeout: 10000 }),
      downloadBtn.click(),
    ]);
    if (download.suggestedFilename() !== '交付说明.txt') {
      throw new Error(`其他员工下载附件文件名不正确：${download.suggestedFilename()}`);
    }
    await shot('25-task-hall-public-view.png');
    await hallDrawer.locator('.hall-drawer-close').click();
    await hallDrawer.waitFor({ state: 'hidden', timeout: 5000 });

    // 张伟退回修改
    await openTaskFor('ZHANGWEI');
    await expectText(hallDrawer.locator('.hall-drawer-footer'), '退回修改');
    await expectText(hallDrawer.locator('.hall-drawer-footer'), '审批通过');
    await hallDrawer.getByRole('button', { name: '退回修改' }).click();
    await actionModal.waitFor({ state: 'visible', timeout: 5000 });
    await actionModal.locator('#hall-review-note').fill('请补充验收记录后再提交。');
    await actionModal.getByRole('button', { name: '确认退回' }).click();
    await actionModal.waitFor({ state: 'hidden', timeout: 10000 });
    await expectText(hallDrawer.locator('.hall-events'), '退回修改');
    await expectText(hallDrawer.locator('.hall-events'), '请补充验收记录后再提交。');
    await expectText(hallDrawer.locator('.hall-drawer-footer'), '等待接榜人提交交付');
    await hallDrawer.locator('.hall-drawer-close').click();
    await hallDrawer.waitFor({ state: 'hidden', timeout: 5000 });

    // 李娜收到退回后重新提交
    await openTaskFor('LINA');
    await expectText(hallDrawer.locator('.hall-events'), '退回修改');
    await hallDrawer.locator('.hall-drawer-footer .hall-claim-btn').click();
    await actionModal.waitFor({ state: 'visible', timeout: 5000 });
    await actionModal.locator('#hall-submit-note').fill('已补充验收记录，重新提交审批。');
    await actionModal.locator('.ant-modal-footer .ant-btn-primary').click();
    await actionModal.waitFor({ state: 'hidden', timeout: 10000 });
    await expectText(hallDrawer, '已补充验收记录，重新提交审批');
    await expectText(hallDrawer.locator('.hall-events'), '请补充验收记录后再提交。');
    await hallDrawer.locator('.hall-drawer-close').click();
    await hallDrawer.waitFor({ state: 'hidden', timeout: 5000 });

    // 张伟审批评分 96 并关闭悬赏
    await openTaskFor('ZHANGWEI');
    await hallDrawer.getByRole('button', { name: '审批通过' }).click();
    await actionModal.waitFor({ state: 'visible', timeout: 5000 });
    await actionModal.locator('#hall-review-score').fill('96');
    await actionModal.locator('#hall-review-note').fill('交付完整，验收通过。');
    await actionModal.getByRole('button', { name: '确认通过' }).click();
    await actionModal.waitFor({ state: 'hidden', timeout: 10000 });
    await expectText(hallDrawer.locator('.hall-review-card'), '96');
    await expectText(hallDrawer.locator('.hall-review-card'), '交付完整，验收通过。');
    await expectText(hallDrawer.locator('.hall-events'), '审批通过');
    await expectText(hallDrawer.locator('.hall-drawer-footer'), '关闭悬赏');
    await shot('26-task-hall-approved.png');

    await hallDrawer.locator('.hall-drawer-footer .hall-claim-btn').click();
    const confirmModal = page.locator('.ant-modal-confirm:visible').last();
    await confirmModal.waitFor({ state: 'visible', timeout: 5000 });
    await expectText(confirmModal, wfTitle);
    await confirmModal.getByRole('button', { name: '确认关闭' }).click();
    await confirmModal.waitFor({ state: 'hidden', timeout: 10000 });
    await expectText(hallDrawer.locator('.hall-drawer-footer'), '已结榜');
    await expectText(hallDrawer.locator('.hall-status-pill'), '已结榜');
    await expectText(hallDrawer.locator('.hall-events'), '关闭悬赏');
    await shot('27-task-hall-closed.png');
    await hallDrawer.locator('.hall-drawer-close').click();
    await hallDrawer.waitFor({ state: 'hidden', timeout: 5000 });

    // 已结榜筛选可看到该悬赏
    await page.locator('.hall-filter-tab').filter({ hasText: '已结榜' }).click();
    const closedCard = page.locator('.hall-tree-task').filter({ hasText: wfTitle }).first();
    await closedCard.waitFor({ state: 'visible', timeout: 5000 });
    await expectText(closedCard.locator('.hall-card-claimer'), '已结榜');
    ok('悬赏全流程（交付、全员下载、退回重提、审批评分、关榜）正常');
  });

  await step('张伟：退出登录并重新选择员工登录', async () => {
    await page.goto(`${BASE}/topology`, { waitUntil: 'networkidle' });
    const avatar = page.locator('.profilewrap .avatar');
    await avatar.waitFor({ state: 'visible', timeout: 8000 });
    await avatar.click();
    const profilePop = page.locator('.profile-pop.open');
    await profilePop.getByRole('button', { name: '退出登录' }).click();
    const loginCard = page.locator('.login-card');
    await loginCard.waitFor({ state: 'visible', timeout: 8000 });
    await expectText(loginCard, '选择员工身份登录');
    await expectText(loginCard, '系统管理员');
    const signedOutState = await page.evaluate(() => ({
      employeeNo: localStorage.getItem('manager.employeeNo'),
      signedOut: localStorage.getItem('manager.signedOut'),
    }));
    if (signedOutState.employeeNo !== null || signedOutState.signedOut !== '1') {
      throw new Error(`退出登录应清除当前员工身份并标记已退出：${JSON.stringify(signedOutState)}`);
    }
    await shot('13-login-after-logout.png');
    await page.locator('[data-login-user="ADMIN"]').click();
    await page.locator('.topbar .brand').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('.profilewrap .avatar').waitFor({ state: 'visible', timeout: 10000 });
    const loggedInState = await page.evaluate(() => ({
      employeeNo: localStorage.getItem('manager.employeeNo'),
      signedOut: localStorage.getItem('manager.signedOut'),
    }));
    if (loggedInState.employeeNo !== 'ADMIN' || loggedInState.signedOut !== null) {
      throw new Error(`重新登录后应恢复员工身份：${JSON.stringify(loggedInState)}`);
    }
    ok('退出登录清除当前身份并回到员工登录页，重新登录成功');
  });
}

let failed = false;
try {
  await main();
} catch (err) {
  failed = true;
  console.error('\n✗ E2E 失败：', err?.message ?? err);
  if (browser) {
    const pages = browser.contexts().flatMap((c) => c.pages());
    if (pages[0]) {
      await pages[0].screenshot({ path: path.join(shotsDir, 'failure.png') }).catch(() => {});
    }
  }
} finally {
  if (browser) await browser.close().catch(() => {});
}

console.log('\n================ E2E 汇总 ================');
console.log(`通过步骤：${passed.length} 项`);
if (issues.length > 0) {
  console.log(`发现 ${issues.length} 条控制台/网络问题：`);
  for (const line of [...new Set(issues)]) console.log('  - ' + line);
} else {
  console.log('控制台与网络：无报错、无告警');
}
process.exit(failed ? 1 : issues.length > 0 ? 2 : 0);

