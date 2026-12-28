import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  App,
  Button,
  DatePicker,
  Drawer,
  Empty,
  Form,
  Input,
  InputNumber,
  Modal,
  Pagination,
  Select,
  Skeleton,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import {
  ArrowRightOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  CloseOutlined,
  CrownOutlined,
  FireOutlined,
  GiftOutlined,
  PlusOutlined,
  SearchOutlined,
  StarFilled,
  TeamOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { taskHallApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type {
  TaskHallCategory,
  TaskHallOverviewResponse,
  TaskHallRarity,
  TaskHallTaskResponse,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { formatDate } from '../ui/meta';
import '../styles/task-hall.css';

type FilterKey = 'ALL' | 'OPEN' | 'MINE' | 'DONE';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'ALL', label: '全部悬赏' },
  { key: 'OPEN', label: '可接榜' },
  { key: 'MINE', label: '我的接榜' },
  { key: 'DONE', label: '已结榜' },
];

const { TextArea } = Input;

const CATEGORY_OPTIONS: Array<{ value: TaskHallCategory; label: string }> = [
  { value: 'ENGINEERING', label: '研发攻坚' },
  { value: 'TESTING', label: '测试验收' },
  { value: 'OPERATIONS', label: '运维保障' },
  { value: 'DATA', label: '数据治理' },
  { value: 'DOCUMENTATION', label: '文档整理' },
  { value: 'DESIGN', label: '设计创意' },
];

const RARITY_OPTIONS: Array<{ value: TaskHallRarity; label: string }> = [
  { value: 'TIAN', label: '天级悬赏' },
  { value: 'DI', label: '地级悬赏' },
  { value: 'XUAN', label: '玄级悬赏' },
  { value: 'HUANG', label: '黄级悬赏' },
];

interface PublishFormValues {
  title: string;
  summary: string;
  description: string;
  requirements: string;
  category: TaskHallCategory;
  rarity: TaskHallRarity;
  rewardPoints: number;
  rewardTitle?: string;
  deadline: Dayjs;
}

function deadlineText(task: TaskHallTaskResponse) {
  if (task.status === 'DONE') return '已结榜';
  if (task.remainingDays < 0) return `已截止 ${Math.abs(task.remainingDays)} 天`;
  if (task.remainingDays === 0) return '今日截止';
  if (task.remainingDays === 1) return '明日截止';
  return `余 ${task.remainingDays} 天`;
}

export default function TaskHallPage() {
  const { message } = App.useApp();
  const { me, version } = useAuth();
  const [data, setData] = useState<TaskHallOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [category, setCategory] = useState<string>('ALL');
  const [keyword, setKeyword] = useState('');
  const [detailId, setDetailId] = useState<number | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [page, setPage] = useState(1);
  const [columns, setColumns] = useState(3);
  const gridAreaRef = useRef<HTMLDivElement | null>(null);
  const [publishForm] = Form.useForm<PublishFormValues>();
  const publishInitialValues = useMemo<PublishFormValues>(
    () => ({
      title: '',
      summary: '',
      description: '',
      requirements: '',
      category: 'ENGINEERING',
      rarity: 'XUAN',
      rewardPoints: 200,
      rewardTitle: '',
      deadline: dayjs().add(7, 'day'),
    }),
    [],
  );

  const load = useCallback(async (showLoading = true) => {
    if (showLoading) setLoading(true);
    setError(null);
    try {
      const result = await taskHallApi.overview();
      setData(result);
    } catch (err) {
      setError(describeError(err));
    } finally {
      if (showLoading) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, version]);

  useEffect(() => {
    const el = gridAreaRef.current;
    if (!el) return;
    const updateColumns = () => {
      const width = el.getBoundingClientRect().width;
      setColumns(Math.max(1, Math.floor((width + 14) / (258 + 14))));
    };
    updateColumns();
    const observer = new ResizeObserver(updateColumns);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setPage(1);
  }, [filter, category, keyword]);

  const categories = useMemo(() => {
    const seen = new Map<string, string>();
    (data?.tasks ?? []).forEach((task) => {
      if (!seen.has(task.category)) seen.set(task.category, task.categoryLabel);
    });
    return Array.from(seen.entries()).map(([key, label]) => ({ key, label }));
  }, [data]);

  const counts = useMemo(() => {
    const tasks = data?.tasks ?? [];
    return {
      ALL: tasks.length,
      OPEN: tasks.filter((t) => t.status === 'OPEN').length,
      MINE: tasks.filter((t) => t.claimedByMe).length,
      DONE: tasks.filter((t) => t.status === 'DONE').length,
    };
  }, [data]);

  const visibleTasks = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return (data?.tasks ?? []).filter((task) => {
      if (filter === 'OPEN' && task.status !== 'OPEN') return false;
      if (filter === 'MINE' && !task.claimedByMe) return false;
      if (filter === 'DONE' && task.status !== 'DONE') return false;
      if (category !== 'ALL' && task.category !== category) return false;
      if (q) {
        const haystack = `${task.title} ${task.summary} ${task.description} ${task.issuerName}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [data, filter, category, keyword]);

  const pageSize = Math.max(1, columns * 3);
  const totalPages = Math.max(1, Math.ceil(visibleTasks.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedTasks = visibleTasks.slice((safePage - 1) * pageSize, safePage * pageSize);
  const showPagination = visibleTasks.length > pageSize;

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const detailTask = useMemo(
    () => data?.tasks.find((task) => task.id === detailId) ?? null,
    [data, detailId],
  );

  const myTasks = useMemo(
    () => (data?.tasks ?? []).filter((task) => task.claimedByMe),
    [data],
  );

  const handlePublish = async () => {
    let values: PublishFormValues;
    try {
      values = await publishForm.validateFields();
    } catch {
      return;
    }
    setPublishing(true);
    try {
      const created = await taskHallApi.create({
        title: values.title.trim(),
        summary: values.summary.trim(),
        description: values.description.trim(),
        requirements: values.requirements.trim(),
        category: values.category,
        rarity: values.rarity,
        rewardPoints: values.rewardPoints,
        rewardTitle: values.rewardTitle?.trim() || null,
        deadline: values.deadline.format('YYYY-MM-DD'),
      });
      setPublishOpen(false);
      setFilter('OPEN');
      setCategory('ALL');
      setKeyword('');
      setPage(1);
      await load(false);
      setDetailId(created.id);
      message.success(`发榜成功！「${created.title}」已登上悬赏榜`);
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setPublishing(false);
    }
  };

  const handleClaim = async (task: TaskHallTaskResponse) => {
    setClaiming(true);
    try {
      const updated = await taskHallApi.claim(task.id);
      await load(false);
      setDetailId(updated.id);
      message.success(`接榜成功！已领取「${updated.title}」`);
    } catch (err) {
      message.error(describeError(err));
      await load(false);
    } finally {
      setClaiming(false);
    }
  };

  return (
    <div className="task-hall-page">
      <section className="hall-hero">
        <div className="hall-hero-watermark" aria-hidden="true">榜</div>
        <div className="hall-hero-main">
          <div className="hall-eyebrow">
            <span className="hall-eyebrow-seal">令</span>
            <span>天机阁 · 宗门悬赏</span>
            <span className="hall-eyebrow-dot" />
            <span>需求之外的历练</span>
          </div>
          <h1>任务大厅</h1>
          <p className="hall-hero-desc">
            接一桩悬赏，磨一门神通。这里汇聚需求之外的专项历练，凭本事接榜，以战绩留名。
          </p>
          <div className="hall-hero-stats">
            <div className="hall-hero-stat">
              <span>可接悬赏</span>
              <b>{data?.stats.openCount ?? '—'}</b>
            </div>
            <div className="hall-hero-stat">
              <span>进行中</span>
              <b>{data?.stats.claimedCount ?? '—'}</b>
            </div>
            <div className="hall-hero-stat">
              <span>已结榜</span>
              <b>{data?.stats.doneCount ?? '—'}</b>
            </div>
            <div className="hall-hero-stat hall-hero-stat-gold">
              <span>待领取功勋</span>
              <b>{(data?.stats.openRewardPoints ?? 0).toLocaleString()}</b>
            </div>
          </div>
        </div>
        <div className="hall-hero-self">
          <div className="hall-hero-self-label">
            <UserOutlined /> 我的江湖名次
          </div>
          <div className="hall-hero-rank">
            {data?.me.rank ? (
              <>
                <span className="hall-hero-rank-hash">#</span>
                <span>{data.me.rank}</span>
              </>
            ) : (
              <span className="hall-hero-rank-none">未上榜</span>
            )}
          </div>
          <div className="hall-hero-honor">
            <StarFilled /> {data?.me.honorTitle ?? '初入江湖'}
          </div>
          <div className="hall-hero-self-grid">
            <div>
              <span>功勋</span>
              <b>{(data?.me.points ?? 0).toLocaleString()}</b>
            </div>
            <div>
              <span>已接榜</span>
              <b>{data?.me.claimedCount ?? 0}</b>
            </div>
            <div>
              <span>已结榜</span>
              <b>{data?.me.completedTasks ?? 0}</b>
            </div>
          </div>
        </div>
      </section>

      <div className="hall-layout">
        <main className="hall-main">
          <div className="hall-toolbar">
            <div className="hall-filter-tabs">
              {FILTERS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  className={`hall-filter-tab${filter === item.key ? ' active' : ''}`}
                  onClick={() => setFilter(item.key)}
                >
                  {item.label}
                  <span>{counts[item.key]}</span>
                </button>
              ))}
            </div>
            <div className="hall-toolbar-right">
              <label className="hall-search">
                <SearchOutlined />
                <input
                  value={keyword}
                  onChange={(e) => setKeyword(e.target.value)}
                  placeholder="搜索悬赏 / 发布方"
                  aria-label="搜索悬赏"
                />
              </label>
              <Button
                type="primary"
                icon={<PlusOutlined />}
                className="hall-publish-btn"
                onClick={() => setPublishOpen(true)}
              >
                发榜
              </Button>
            </div>
          </div>

          <div className="hall-category-row">
            <button
              type="button"
              className={`hall-category-chip${category === 'ALL' ? ' active' : ''}`}
              onClick={() => setCategory('ALL')}
            >
              全部类别
            </button>
            {categories.map((item) => (
              <button
                key={item.key}
                type="button"
                className={`hall-category-chip${category === item.key ? ' active' : ''}`}
                onClick={() => setCategory(item.key)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="hall-cards-area" ref={gridAreaRef}>
          {loading && !data ? (
            <div className="hall-cards-grid">
              {[0, 1, 2, 3].map((item) => (
                <div className="hall-card hall-card-skeleton" key={item}>
                  <Skeleton active paragraph={{ rows: 5 }} />
                </div>
              ))}
            </div>
          ) : error && !data ? (
            <div className="hall-empty glass-card">
              <Empty description={error} />
              <Button type="primary" onClick={() => void load()}>重新加载悬赏榜</Button>
            </div>
          ) : visibleTasks.length === 0 ? (
            <div className="hall-empty glass-card">
              <Empty
                image={Empty.PRESENTED_IMAGE_SIMPLE}
                description={filter === 'MINE' ? '尚未接榜，去挑一桩悬赏试试身手' : '暂无符合条件的悬赏'}
              />
            </div>
          ) : (
            <div className="hall-cards-grid">
              {pagedTasks.map((task) => (
                <article
                  key={task.id}
                  className={`hall-card rarity-${task.rarity.toLowerCase()} status-${task.status.toLowerCase()}${detailId === task.id ? ' active' : ''}`}
                  role="button"
                  tabIndex={0}
                  onClick={() => setDetailId(task.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDetailId(task.id);
                    }
                  }}
                >
                  <div className="hall-card-ribbon" />
                  <div className="hall-card-top">
                    <span className="hall-rarity-badge">
                      <span className="hall-rarity-glyph">{task.rarityLabel.slice(0, 1)}</span>
                      {task.rarityLabel}悬赏
                    </span>
                    <span className="hall-category-badge">{task.categoryLabel}</span>
                    <span className={`hall-status-pill status-${task.status.toLowerCase()}`}>{task.statusLabel}</span>
                  </div>
                  <h3 className="hall-card-title">{task.title}</h3>
                  <p className="hall-card-summary">{task.summary}</p>
                  <div className="hall-card-issuer">
                    <span className="hall-card-issuer-name">
                      <TeamOutlined /> {task.issuerName}
                    </span>
                    {task.issuedByMe && <span className="hall-card-issued">我发布的</span>}
                  </div>
                  <div className="hall-card-deadline">
                    <ClockCircleOutlined />
                    <span>截止 {formatDate(task.deadline)}</span>
                    <em className={task.remainingDays <= 2 && task.status !== 'DONE' ? 'urgent' : ''}>
                      {deadlineText(task)}
                    </em>
                  </div>
                  <div className="hall-card-divider" />
                  <div className="hall-card-foot">
                    <div className="hall-card-reward">
                      <span className="hall-reward-points">
                        <ThunderboltOutlined /> {task.rewardPoints}
                        <small>功勋</small>
                      </span>
                      {task.rewardTitle && <span className="hall-reward-title">{task.rewardTitle}</span>}
                    </div>
                    <span className="hall-card-enter">
                      {task.status === 'OPEN' ? '查看详情' : task.claimedByMe ? '我的接榜' : '查看详情'}
                      <ArrowRightOutlined />
                    </span>
                  </div>
                  {(task.status === 'CLAIMED' || task.status === 'DONE') && task.claimerName && (
                    <div className="hall-card-claimer">
                      {task.claimedByMe ? <CheckCircleFilled /> : <UserOutlined />}
                      {task.claimedByMe ? '你已接榜' : `${task.claimerName} 已接榜`}
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
          {showPagination && (
            <div className="hall-pagination">
              <Pagination
                current={safePage}
                pageSize={pageSize}
                total={visibleTasks.length}
                showSizeChanger={false}
                showTotal={(total, range) => `第 ${range[0]}-${range[1]} 桩 / 共 ${total} 桩悬赏`}
                onChange={(nextPage) => {
                  setPage(nextPage);
                  gridAreaRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
              />
            </div>
          )}
          </div>
        </main>

        <aside className="hall-aside">
          <section className="hall-board">
            <div className="hall-board-head">
              <div className="hall-board-title">
                <span className="hall-board-crown"><CrownOutlined /></span>
                <div>
                  <b>天骄榜</b>
                  <span>本月功勋榜 · 实时排名</span>
                </div>
              </div>
              <TrophyOutlined className="hall-board-trophy" />
            </div>
            <div className="hall-board-list">
              {(data?.rankings ?? []).map((row) => (
                <div
                  key={row.employeeId}
                  className={`hall-rank-row${row.isMe ? ' me' : ''}${row.rank <= 3 ? ` top top-${row.rank}` : ''}`}
                >
                  <span className="hall-rank-no">
                    {row.rank === 1 ? <CrownOutlined /> : row.rank}
                  </span>
                  <span className="hall-rank-avatar">{row.name.slice(0, 1)}</span>
                  <div className="hall-rank-info">
                    <div className="hall-rank-name">
                      <span>{row.name}</span>
                      {row.isMe && <em>我</em>}
                    </div>
                    <div className="hall-rank-honor">
                      {row.honorTitle}
                      {row.employeeTitle ? ` · ${row.employeeTitle}` : ''}
                    </div>
                  </div>
                  <div className="hall-rank-points">
                    <b>{row.points.toLocaleString()}</b>
                    <span>功勋 · {row.completedTasks} 结榜</span>
                  </div>
                </div>
              ))}
              {!data?.rankings.length && (
                <div className="hall-board-empty">天骄榜虚位以待</div>
              )}
            </div>
            <div className="hall-board-foot">
              <FireOutlined /> 按累计功勋与已结榜悬赏数排序
            </div>
          </section>

          <section className="hall-my-card glass-card">
            <div className="hall-my-head">
              <div>
                <b>我的接榜</b>
                <span>进行中 {data?.me.inProgressCount ?? 0} 桩</span>
              </div>
              <ThunderboltOutlined />
            </div>
            {myTasks.length === 0 ? (
              <div className="hall-my-empty">尚未接榜，挑一桩悬赏开始历练吧。</div>
            ) : (
              <div className="hall-my-list">
                {myTasks.map((task) => (
                  <button
                    key={task.id}
                    type="button"
                    className="hall-my-item"
                    onClick={() => setDetailId(task.id)}
                  >
                    <span className={`hall-my-dot rarity-${task.rarity.toLowerCase()}`} />
                    <span className="hall-my-title">{task.title}</span>
                    <span className={`hall-my-status status-${task.status.toLowerCase()}`}>{task.statusLabel}</span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </aside>
      </div>

      <Modal
        open={publishOpen}
        title={(
          <span className="hall-publish-title">
            <span className="hall-publish-seal">榜</span>
            发布悬赏 · 发榜
          </span>
        )}
        onCancel={() => setPublishOpen(false)}
        onOk={() => void handlePublish()}
        confirmLoading={publishing}
        okText="发布悬赏"
        cancelText="取消"
        width={640}
        destroyOnHidden
        rootClassName="hall-publish-modal"
        okButtonProps={{ className: 'hall-publish-submit' }}
      >
        <Form
          form={publishForm}
          layout="vertical"
          initialValues={publishInitialValues}
          className="hall-publish-form"
          onFinish={() => void handlePublish()}
        >
          <div className="hall-publish-hint">
            <TeamOutlined /> 任何员工都可以发榜。将以 <b>{me?.name ?? '当前身份'}</b> 名义发布，发布后立即进入「可接榜」。
          </div>
          <Form.Item
            name="title"
            label="悬赏标题"
            rules={[
              { required: true, whitespace: true, message: '请输入悬赏标题' },
              { max: 120, message: '悬赏标题不超过 120 字' },
            ]}
          >
            <Input maxLength={120} showCount placeholder="一句话说清要办的事，如：值班告警降噪专项" />
          </Form.Item>
          <Form.Item
            name="summary"
            label="悬赏简介"
            rules={[
              { required: true, whitespace: true, message: '请输入悬赏简介' },
              { max: 240, message: '悬赏简介不超过 240 字' },
            ]}
          >
            <TextArea rows={2} maxLength={240} showCount placeholder="卡片上展示的简短说明，如：收敛重复告警，提升值班响应效率" />
          </Form.Item>
          <div className="hall-publish-row">
            <Form.Item name="category" label="任务类别" rules={[{ required: true, message: '请选择任务类别' }]}>
              <Select options={CATEGORY_OPTIONS} />
            </Form.Item>
            <Form.Item name="rarity" label="悬赏等级" rules={[{ required: true, message: '请选择悬赏等级' }]}>
              <Select options={RARITY_OPTIONS} />
            </Form.Item>
          </div>
          <div className="hall-publish-row">
            <Form.Item
              name="rewardPoints"
              label="功勋奖励"
              rules={[{ required: true, message: '请填写功勋奖励' }]}
            >
              <InputNumber min={1} max={99999} precision={0} style={{ width: '100%' }} suffix="功勋" />
            </Form.Item>
            <Form.Item name="rewardTitle" label="称号奖励（可选）">
              <Input maxLength={64} placeholder="如：称号 · 破阵先锋" />
            </Form.Item>
          </div>
          <div className="hall-publish-row">
            <Form.Item
              name="deadline"
              label="截止日期"
              rules={[{ required: true, message: '请选择截止日期' }]}
            >
              <DatePicker
                style={{ width: '100%' }}
                format="YYYY-MM-DD"
                disabledDate={(current) => !!current && current < dayjs().startOf('day')}
              />
            </Form.Item>
            <Form.Item label="发布方">
              <Input value={me?.name ? `${me.name}（我）` : '当前员工（我）'} disabled />
            </Form.Item>
          </div>
          <Form.Item
            name="description"
            label="悬赏缘起"
            rules={[
              { required: true, whitespace: true, message: '请输入悬赏缘起' },
              { max: 2000, message: '悬赏缘起不超过 2000 字' },
            ]}
          >
            <TextArea rows={2} maxLength={2000} showCount placeholder="背景、目标、交付物与验收方式" />
          </Form.Item>
          <Form.Item
            name="requirements"
            label="试炼要求"
            rules={[
              { required: true, whitespace: true, message: '请输入试炼要求' },
              { max: 2000, message: '试炼要求不超过 2000 字' },
            ]}
          >
            <TextArea rows={3} maxLength={2000} showCount placeholder={'每行一条要求，例如：\n梳理现有规则并给出清单\n完成改造并补充说明'} />
          </Form.Item>
        </Form>
      </Modal>

      <Drawer
        open={!!detailTask}
        onClose={() => setDetailId(null)}
        size={560}
        closable={false}
        title={null}
        destroyOnHidden
        styles={{ body: { padding: 0 } }}
        rootClassName="hall-drawer-root"
      >
        {detailTask && (
          <div className={`hall-drawer-content rarity-${detailTask.rarity.toLowerCase()}`}>
            <div className="hall-drawer-banner">
              <div className="hall-drawer-watermark" aria-hidden="true">{detailTask.rarityLabel.slice(0, 1)}</div>
              <button
                type="button"
                className="hall-drawer-close"
                onClick={() => setDetailId(null)}
                aria-label="关闭任务详情"
              >
                <CloseOutlined />
              </button>
              <div className="hall-drawer-kicker">
                <span className="hall-rarity-glyph">{detailTask.rarityLabel.slice(0, 1)}</span>
                {detailTask.rarityLabel}悬赏 · {detailTask.categoryLabel}
                <span className={`hall-status-pill status-${detailTask.status.toLowerCase()}`}>{detailTask.statusLabel}</span>
              </div>
              <h2>{detailTask.title}</h2>
              <p>{detailTask.summary}</p>
            </div>

            <div className="hall-drawer-body">
              <div className="hall-reward-banner">
                <div className="hall-reward-main">
                  <span>悬赏奖励</span>
                  <b><ThunderboltOutlined /> {detailTask.rewardPoints} <small>功勋</small></b>
                </div>
                <div className="hall-reward-side">
                  {detailTask.rewardTitle && <span><GiftOutlined /> {detailTask.rewardTitle}</span>}
                  <span><ClockCircleOutlined /> {deadlineText(detailTask)} · {formatDate(detailTask.deadline)}</span>
                </div>
              </div>

              <section className="hall-detail-section">
                <h3>悬赏缘起</h3>
                <p>{detailTask.description}</p>
              </section>

              <section className="hall-detail-section">
                <h3>试炼要求</h3>
                <ol className="hall-requirements">
                  {detailTask.requirements.map((item, index) => (
                    <li key={`${detailTask.id}-${index}`}>{item}</li>
                  ))}
                </ol>
              </section>

              <section className="hall-detail-section">
                <h3>悬赏令牌</h3>
                <div className="hall-meta-grid">
                  <div><span>发布方</span><b>{detailTask.issuerName}</b></div>
                  <div><span>悬赏等级</span><b>{detailTask.rarityLabel}悬赏</b></div>
                  <div><span>任务类别</span><b>{detailTask.categoryLabel}</b></div>
                  <div><span>截止日期</span><b>{formatDate(detailTask.deadline)}</b></div>
                  <div>
                    <span>接榜人</span>
                    <b>{detailTask.claimerName ?? '虚位以待'}</b>
                  </div>
                  <div><span>悬赏编号</span><b>#{String(detailTask.id).padStart(4, '0')}</b></div>
                </div>
              </section>

              {detailTask.issuedByMe && detailTask.status === 'OPEN' && (
                <div className="hall-issued-note">
                  <TeamOutlined /> 这是你发布的悬赏，等待其他道友接榜；不能接自己发布的悬赏。
                </div>
              )}
              {detailTask.claimedByMe && detailTask.status === 'CLAIMED' && (
                <div className="hall-claimed-note">
                  <CheckCircleFilled /> 你已接下此榜，请按试炼要求推进并静候结榜。
                </div>
              )}
            </div>

            <div className="hall-drawer-footer">
              <Button onClick={() => setDetailId(null)}>关闭</Button>
              {detailTask.status === 'OPEN' && !detailTask.issuedByMe && (
                <Button
                  type="primary"
                  size="large"
                  loading={claiming}
                  className="hall-claim-btn"
                  onClick={() => void handleClaim(detailTask)}
                >
                  <ThunderboltOutlined /> 立即接榜
                </Button>
              )}
              {detailTask.status === 'OPEN' && detailTask.issuedByMe && (
                <Button size="large" disabled>我发布的悬赏</Button>
              )}
              {detailTask.status === 'CLAIMED' && (
                <Button size="large" disabled>
                  {detailTask.claimedByMe ? '已接榜 · 进行中' : `已被 ${detailTask.claimerName ?? '其他道友'} 接榜`}
                </Button>
              )}
              {detailTask.status === 'DONE' && (
                <Button size="large" disabled>已结榜</Button>
              )}
            </div>
          </div>
        )}
      </Drawer>
    </div>
  );
}