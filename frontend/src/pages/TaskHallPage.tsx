import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { App, Button, Drawer, Empty, Pagination, Skeleton } from 'antd';
import {
  ArrowRightOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  CloseOutlined,
  CrownOutlined,
  FireOutlined,
  GiftOutlined,
  SearchOutlined,
  StarFilled,
  TeamOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { taskHallApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type { TaskHallOverviewResponse, TaskHallTaskResponse } from '../api/types';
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

function deadlineText(task: TaskHallTaskResponse) {
  if (task.status === 'DONE') return '已结榜';
  if (task.remainingDays < 0) return `已截止 ${Math.abs(task.remainingDays)} 天`;
  if (task.remainingDays === 0) return '今日截止';
  if (task.remainingDays === 1) return '明日截止';
  return `余 ${task.remainingDays} 天`;
}

export default function TaskHallPage() {
  const { message } = App.useApp();
  const { version } = useAuth();
  const [data, setData] = useState<TaskHallOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [category, setCategory] = useState<string>('ALL');
  const [keyword, setKeyword] = useState('');
  const [detailId, setDetailId] = useState<number | null>(null);
  const [claiming, setClaiming] = useState(false);
  const [page, setPage] = useState(1);
  const [columns, setColumns] = useState(3);
  const gridAreaRef = useRef<HTMLDivElement | null>(null);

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
            <label className="hall-search">
              <SearchOutlined />
              <input
                value={keyword}
                onChange={(e) => setKeyword(e.target.value)}
                placeholder="搜索悬赏 / 发布方"
                aria-label="搜索悬赏"
              />
            </label>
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
                    <TeamOutlined /> {task.issuerName}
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

              {detailTask.claimedByMe && detailTask.status === 'CLAIMED' && (
                <div className="hall-claimed-note">
                  <CheckCircleFilled /> 你已接下此榜，请按试炼要求推进并静候结榜。
                </div>
              )}
            </div>

            <div className="hall-drawer-footer">
              <Button onClick={() => setDetailId(null)}>关闭</Button>
              {detailTask.status === 'OPEN' && (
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