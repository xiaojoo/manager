import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CSSProperties, ReactNode, PointerEvent as ReactPointerEvent } from 'react';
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
  Rate,
  Select,
  Skeleton,
} from 'antd';
import dayjs, { type Dayjs } from 'dayjs';
import {
  ApartmentOutlined,
  ArrowRightOutlined,
  CheckCircleFilled,
  ClockCircleOutlined,
  CloseOutlined,
  CloudUploadOutlined,
  CrownOutlined,
  DownOutlined,
  FireOutlined,
  GiftOutlined,
  HistoryOutlined,
  LockOutlined,
  MessageOutlined,
  PlusOutlined,
  RollbackOutlined,
  SearchOutlined,
  SendOutlined,
  ShareAltOutlined,
  StarFilled,
  TeamOutlined,
  ThunderboltOutlined,
  TrophyOutlined,
  UnlockOutlined,
  UserOutlined,
} from '@ant-design/icons';
import { attachmentApi, taskHallApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type {
  TaskHallCategory,
  TaskHallOverviewResponse,
  TaskHallRarity,
  TaskHallTaskResponse,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import AttachmentList from '../components/AttachmentList';
import AttachmentPicker from '../components/AttachmentPicker';
import { formatDate } from '../ui/meta';
import '../styles/task-hall.css';

type FilterKey = 'ALL' | 'OPEN' | 'MINE' | 'ISSUED' | 'DONE';

const FILTERS: Array<{ key: FilterKey; label: string }> = [
  { key: 'ALL', label: '全部悬赏' },
  { key: 'OPEN', label: '可接榜' },
  { key: 'MINE', label: '我的接榜' },
  { key: 'ISSUED', label: '我的发榜' },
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
  { value: 'SHENG', label: '圣级悬赏' },
  { value: 'TIAN', label: '天级悬赏' },
  { value: 'DI', label: '地级悬赏' },
  { value: 'XUAN', label: '玄级悬赏' },
  { value: 'HUANG', label: '黄级悬赏' },
  { value: 'FAN', label: '凡级悬赏' },
];

const RARITY_BRANCHES: Array<{ key: TaskHallRarity; glyph: string; label: string; motto: string }> = [
  { key: 'SHENG', glyph: '圣', label: '圣级悬赏', motto: '镇宗之秘 · 万中无一' },
  { key: 'TIAN', glyph: '天', label: '天级悬赏', motto: '宗门至宝 · 力挽狂澜' },
  { key: 'DI', glyph: '地', label: '地级悬赏', motto: '中流砥柱 · 独当一面' },
  { key: 'XUAN', glyph: '玄', label: '玄级悬赏', motto: '历练精进 · 稳步登阶' },
  { key: 'HUANG', glyph: '黄', label: '黄级悬赏', motto: '初试锋芒 · 日拱一卒' },
  { key: 'FAN', glyph: '凡', label: '凡级悬赏', motto: '山门杂务 · 积跬步至千里' },
];

interface CategoryGroup {
  key: string;
  label: string;
  tasks: TaskHallTaskResponse[];
}

type HallView = 'columns' | 'tree';
const HALL_VIEW_STORAGE_KEY = 'manager.taskHallView';

/** 树形视图布局常量：单列类别宽 / 类别间距 / 等级分支间距 / 等级节点宽 / 空枝占位宽 */
const BIGTREE_CAT_W = 178;
const BIGTREE_CAT_GAP = 14;
const BIGTREE_BRANCH_GAP = 26;
const BIGTREE_RARITY_W = 180;
const BIGTREE_EMPTY_W = 150;

/** 树形视图连线：竖向 S 曲线，与组织树 / 工作流拓扑图一致 */
function hallCurve(x1: number, y1: number, x2: number, y2: number): string {
  const my = (y1 + y2) / 2;
  return `M${x1} ${y1} C${x1} ${my} ${x2} ${my} ${x2} ${y2}`;
}

/** 带高度过渡的折叠容器：展开/收起均平滑过渡，展开完成后高度回落为 auto。 */
function Collapsible({
  open,
  className,
  children,
}: {
  open: boolean;
  className?: string;
  children: ReactNode;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const innerRef = useRef<HTMLDivElement | null>(null);
  const firstRef = useRef(true);

  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const inner = innerRef.current;
    if (!wrap || !inner) return;
    if (firstRef.current) {
      firstRef.current = false;
      wrap.style.height = open ? 'auto' : '0px';
      wrap.style.pointerEvents = open ? '' : 'none';
      return;
    }
    const prevHeight = wrap.getBoundingClientRect().height;
    const targetHeight = open ? inner.scrollHeight : 0;
    wrap.style.transition = 'none';
    wrap.style.height = `${prevHeight}px`;
    void wrap.offsetHeight;
    wrap.style.transition = 'height 0.32s cubic-bezier(0.4, 0, 0.2, 1)';
    wrap.style.height = `${targetHeight}px`;
    wrap.style.pointerEvents = open ? '' : 'none';
    const handleEnd = (event: TransitionEvent) => {
      if (event.target !== wrap || event.propertyName !== 'height') return;
      if (open) wrap.style.height = 'auto';
      wrap.style.transition = '';
      wrap.removeEventListener('transitionend', handleEnd);
    };
    wrap.addEventListener('transitionend', handleEnd);
    return () => wrap.removeEventListener('transitionend', handleEnd);
  }, [open]);

  return (
    <div ref={wrapRef} className={className} style={{ overflow: 'hidden' }}>
      <div ref={innerRef} className="hall-tree-expand-inner">{children}</div>
    </div>
  );
}

/** 悬赏任务卡片：列式视图与树形视图共用 */
function HallTaskCard({
  task,
  active,
  onOpen,
}: {
  task: TaskHallTaskResponse;
  active: boolean;
  onOpen: (id: number) => void;
}) {
  return (
    <article
      className={`hall-tree-task status-${task.status.toLowerCase()}${active ? ' active' : ''}`}
      role="button"
      tabIndex={0}
      onClick={() => onOpen(task.id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onOpen(task.id);
        }
      }}
    >
      <div className="hall-tree-task-top">
        <span className={`hall-status-pill status-${task.status.toLowerCase()}`}>{task.statusLabel}</span>
      </div>
      <h3 className="hall-tree-task-title">{task.title}</h3>
      <p className="hall-tree-task-summary">{task.summary}</p>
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
      <div className="hall-tree-task-foot">
        <span className="hall-reward-points">
          <ThunderboltOutlined /> {task.rewardPoints}
          <small>功勋</small>
        </span>
        <span className="hall-card-enter">
          {cardActionText(task)}
          <ArrowRightOutlined />
        </span>
      </div>
      {task.rewardTitle && <span className="hall-reward-title">{task.rewardTitle}</span>}
      {task.status !== 'OPEN' && task.claimerName && (
        <div className="hall-card-claimer">
          {task.claimedByMe ? <CheckCircleFilled /> : <UserOutlined />}
          {claimerStateText(task)}
        </div>
      )}
    </article>
  );
}

interface HallBigTreeProps {
  groupedTasks: Map<TaskHallRarity, Map<string, CategoryGroup>>;
  totalTasks: number;
  collapsedRarities: Set<TaskHallRarity>;
  collapsedCategories: Set<string>;
  onToggleRarity: (rarity: TaskHallRarity) => void;
  onToggleCategory: (key: string) => void;
  detailId: number | null;
  onOpenTask: (id: number) => void;
}

interface BigTreeView {
  x: number;
  y: number;
  zoom: number;
}

const BIGTREE_ZOOM_MIN = 0.35;
const BIGTREE_ZOOM_MAX = 1.6;

function clampBigTreeZoom(value: number, min = BIGTREE_ZOOM_MIN) {
  return Math.min(BIGTREE_ZOOM_MAX, Math.max(min, Number(value.toFixed(3))));
}

/**
 * 悬赏大厅树形视图（全厅一棵大树）：
 * 任务大厅 → 6 个等级节点 → 各类别节点 → 悬赏卡片。
 * 分支按子树宽度自适应居中排布，连线用 SVG 虚线 + 流动圆点；
 * 整个视图是一块画布：滚轮缩放、拖动平移，无滚动条。
 */
function HallBigTree({
  groupedTasks,
  totalTasks,
  collapsedRarities,
  collapsedCategories,
  onToggleRarity,
  onToggleCategory,
  detailId,
  onOpenTask,
}: HallBigTreeProps) {
  const shellRef = useRef<HTMLDivElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const viewRef = useRef<BigTreeView>({ x: 0, y: 0, zoom: 1 });
  const fittedRef = useRef(false);
  const [view, setView] = useState<BigTreeView>({ x: 0, y: 0, zoom: 1 });
  const [dragging, setDragging] = useState(false);
  const [links, setLinks] = useState<string[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  viewRef.current = view;

  const fitCanvas = useCallback((mode: 'height' | 'all') => {
    const shell = shellRef.current;
    const box = boxRef.current;
    if (!shell || !box) return;
    const cw = shell.clientWidth;
    const ch = shell.clientHeight;
    const bw = box.offsetWidth;
    const bh = box.offsetHeight;
    if (cw < 1 || ch < 1 || bw < 1 || bh < 1) return;
    const fit = mode === 'all'
      ? Math.min((cw - 28) / bw, (ch - 28) / bh)
      : (ch - 24) / bh;
    setView({ x: 0, y: 0, zoom: clampBigTreeZoom(Math.min(1, fit)) });
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return undefined;
    let raf = 0;
    let lastSig = '';

    const draw = () => {
      raf = 0;
      const cr = box.getBoundingClientRect();
      if (cr.width < 1 || cr.height < 1) return;
      const z = viewRef.current.zoom || 1;
      const ox = cr.left;
      const oy = cr.top;
      const round = (n: number) => Math.round(n * 10) / 10;
      const rectOf = (el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return {
          cx: round((r.left + r.width / 2 - ox) / z),
          top: round((r.top - oy) / z),
          bottom: round((r.bottom - oy) / z),
        };
      };
      const next: string[] = [];
      const rootEl = box.querySelector<HTMLElement>('.hall-bigtree-root .hall-tree-root-node');
      if (rootEl) {
        const rootRect = rectOf(rootEl);
        box.querySelectorAll<HTMLElement>('.hall-bigtree-branch').forEach((branch) => {
          const rarityEl = branch.querySelector<HTMLElement>(':scope > .hall-bigtree-rarity');
          if (!rarityEl) return;
          const rarityRect = rectOf(rarityEl);
          next.push(hallCurve(rootRect.cx, rootRect.bottom, rarityRect.cx, rarityRect.top));
          branch
            .querySelectorAll<HTMLElement>(':scope > .hall-bigtree-cats > .hall-bigtree-cat > .hall-bigtree-cat-head')
            .forEach((head) => {
              const headRect = rectOf(head);
              next.push(hallCurve(rarityRect.cx, rarityRect.bottom, headRect.cx, headRect.top));
            });
        });
      }
      const w = box.offsetWidth;
      const h = box.offsetHeight;
      if (w < 1 || h < 1) return;
      if (!fittedRef.current) {
        fittedRef.current = true;
        fitCanvas('all');
      }
      const sig = `${w}x${h}|${next.join('|')}`;
      if (sig === lastSig) return;
      lastSig = sig;
      setSize({ w, h });
      setLinks(next);
    };

    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(draw);
    };
    schedule();
    const ro = new ResizeObserver(schedule);
    ro.observe(box);
    const mo = new MutationObserver(schedule);
    mo.observe(box, { childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', schedule);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      ro.disconnect();
      mo.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [fitCanvas]);

  // 滚轮缩放画布（以鼠标位置为中心）
  useEffect(() => {
    const shell = shellRef.current;
    if (!shell) return undefined;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = shell.getBoundingClientRect();
      const mx = event.clientX - (rect.left + rect.width / 2);
      const my = event.clientY - (rect.top + rect.height / 2);
      const factor = event.deltaY > 0 ? 0.9 : 1.1;
      setView((prev) => {
        const next = clampBigTreeZoom(prev.zoom * factor);
        if (next === prev.zoom) return prev;
        const k = next / prev.zoom;
        return { x: mx - (mx - prev.x) * k, y: my - (my - prev.y) * k, zoom: next };
      });
    };
    shell.addEventListener('wheel', onWheel, { passive: false });
    return () => shell.removeEventListener('wheel', onWheel);
  }, []);

  const zoomBy = (factor: number) => {
    setView((prev) => {
      const next = clampBigTreeZoom(prev.zoom * factor);
      if (next === prev.zoom) return prev;
      const k = next / prev.zoom;
      return { x: prev.x * k, y: prev.y * k, zoom: next };
    });
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement;
    if (target.closest('button, article, a, input, textarea, [role="button"]')) return;
    dragRef.current = { x: event.clientX, y: event.clientY, ox: viewRef.current.x, oy: viewRef.current.y };
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    setView((prev) => ({
      ...prev,
      x: drag.ox + event.clientX - drag.x,
      y: drag.oy + event.clientY - drag.y,
    }));
  };

  const endDrag = () => {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
  };

  return (
    <div
      ref={shellRef}
      className={`hall-bigtree-shell${dragging ? ' dragging' : ''}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      <div
        className="hall-bigtree"
        ref={boxRef}
        style={{
          '--bigtree-gap': `${BIGTREE_BRANCH_GAP}px`,
          zoom: view.zoom,
          transform: `translate(-50%, -50%) translate(${view.x / view.zoom}px, ${view.y / view.zoom}px)`,
        } as CSSProperties}
      >
        {size.w > 0 && (
          <svg
            className="hall-bigtree-lines"
            width={size.w}
            height={size.h}
            viewBox={`0 0 ${size.w} ${size.h}`}
            aria-hidden="true"
          >
            {links.map((d, index) => (
              <Fragment key={index}>
                <path className="hall-wire" d={d} />
                <circle className="hall-wdot" r="2.6" fill={index % 2 === 0 ? '#2f6fed' : '#5f8fe8'}>
                  <animateMotion dur={index % 2 === 0 ? '3.6s' : '4.4s'} repeatCount="indefinite" path={d} />
                </circle>
              </Fragment>
            ))}
          </svg>
        )}
        <div className="hall-bigtree-root">
          <div className="hall-tree-root-node">
            <span className="hall-tree-root-icon"><ApartmentOutlined /></span>
            <div className="hall-tree-root-text">
              <b>任务大厅</b>
              <span>共 {totalTasks} 桩悬赏 · 等级为父节点，类别为叶子节点</span>
            </div>
          </div>
        </div>
        <div className="hall-bigtree-branches">
          {RARITY_BRANCHES.map((branch) => {
            const categoryMap = groupedTasks.get(branch.key) ?? new Map<string, CategoryGroup>();
            const categoryGroups = Array.from(categoryMap.values());
            const tasks = categoryGroups.flatMap((group) => group.tasks);
            const totalPoints = tasks.reduce((sum, task) => sum + task.rewardPoints, 0);
            const rarityCollapsed = collapsedRarities.has(branch.key);
            const hasTasks = tasks.length > 0;
            const branchWidth =
              rarityCollapsed || !hasTasks
                ? Math.max(BIGTREE_RARITY_W, BIGTREE_EMPTY_W)
                : Math.max(
                    BIGTREE_RARITY_W,
                    categoryGroups.length * BIGTREE_CAT_W + (categoryGroups.length - 1) * BIGTREE_CAT_GAP,
                  );
            return (
              <section
                key={branch.key}
                className={`hall-bigtree-branch rarity-${branch.key.toLowerCase()}${rarityCollapsed ? ' collapsed' : ''}${hasTasks ? '' : ' is-empty'}`}
                style={{ width: branchWidth }}
              >
                <button
                  type="button"
                  className="hall-bigtree-rarity"
                  aria-expanded={!rarityCollapsed}
                  onClick={() => onToggleRarity(branch.key)}
                >
                  <span className="hall-tree-caret" aria-hidden="true"><DownOutlined /></span>
                  <span className="hall-tree-leaf-glyph">{branch.glyph}</span>
                  <span className="hall-tree-rarity-info">
                    <b>{branch.label}</b>
                    <em>{branch.motto}</em>
                  </span>
                  <span className="hall-tree-rarity-stats">
                    <span className="hall-tree-leaf-count">{tasks.length}</span>
                    {hasTasks && (
                      <span className="hall-tree-points"><ThunderboltOutlined /> {totalPoints.toLocaleString()} 功勋</span>
                    )}
                  </span>
                </button>
                {!rarityCollapsed && (
                  categoryGroups.length === 0 ? (
                    <div className="hall-bigtree-empty">此枝暂无悬赏</div>
                  ) : (
                    <div className="hall-bigtree-cats">
                      {categoryGroups.map((cat) => {
                        const catKey = `${branch.key}:${cat.key}`;
                        const catCollapsed = collapsedCategories.has(catKey);
                        return (
                          <div
                            key={cat.key}
                            className={`hall-bigtree-cat${catCollapsed ? ' collapsed' : ''}`}
                            style={{ width: BIGTREE_CAT_W }}
                          >
                            <button
                              type="button"
                              className="hall-bigtree-cat-head"
                              aria-expanded={!catCollapsed}
                              onClick={() => onToggleCategory(catKey)}
                            >
                              <span className="hall-tree-caret" aria-hidden="true"><DownOutlined /></span>
                              <span className="hall-tree-category-glyph">{cat.label.slice(0, 1)}</span>
                              <b>{cat.label}</b>
                              <span className="hall-tree-category-count">{cat.tasks.length}</span>
                            </button>
                            {!catCollapsed && (
                              <div className="hall-bigtree-tasks">
                                {cat.tasks.map((task) => (
                                  <HallTaskCard
                                    key={task.id}
                                    task={task}
                                    active={detailId === task.id}
                                    onOpen={onOpenTask}
                                  />
                                ))}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )
                )}
              </section>
            );
          })}
        </div>
      </div>
      <div className="hall-canvas-hint">滚轮缩放 · 拖动平移</div>
      <div className="hall-canvas-tools" role="group" aria-label="画布缩放">
        <button type="button" aria-label="缩小" onClick={() => zoomBy(0.88)}>−</button>
        <span>{Math.round(view.zoom * 100)}%</span>
        <button type="button" aria-label="放大" onClick={() => zoomBy(1.14)}>+</button>
        <i />
        <button type="button" className="fit" onClick={() => fitCanvas('height')}>居中</button>
        <button type="button" className="fit" onClick={() => fitCanvas('all')}>适应</button>
      </div>
    </div>
  );
}

interface PublishFormValues {  title: string;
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

function formatDateTime(value: string | null) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function cardActionText(task: TaskHallTaskResponse) {
  if (task.status === 'CLAIMED' && task.claimedByMe) return '提交交付';
  if (task.status === 'SUBMITTED' && task.issuedByMe) return '去审批';
  if (task.status === 'APPROVED' && task.issuedByMe) return '关闭悬赏';
  return '查看详情';
}

function claimerStateText(task: TaskHallTaskResponse) {
  if (task.status === 'SUBMITTED') return task.claimedByMe ? '你已提交交付' : `${task.claimerName} 已提交交付`;
  if (task.status === 'APPROVED') {
    return `已通过审批${task.reviewScore != null ? ` · ${task.reviewScore} 分` : ''}`;
  }
  if (task.status === 'DONE') return task.claimedByMe ? '你已完成结榜' : `${task.claimerName} 已结榜`;
  return task.claimedByMe ? '你已接榜' : `${task.claimerName} 已接榜`;
}

export default function TaskHallPage() {
  const { message, modal } = App.useApp();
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
  const [submitOpen, setSubmitOpen] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<'submit' | 'append'>('submit');
  const [submitting, setSubmitting] = useState(false);
  const [submitNote, setSubmitNote] = useState('');
  const [submitFiles, setSubmitFiles] = useState<File[]>([]);
  const [commentText, setCommentText] = useState('');
  const [commentFiles, setCommentFiles] = useState<File[]>([]);
  const [commentRating, setCommentRating] = useState(5);
  const [commenting, setCommenting] = useState(false);
  const [commentsToggling, setCommentsToggling] = useState(false);
  const [reviewMode, setReviewMode] = useState<'approve' | 'reject' | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewScore, setReviewScore] = useState<number>(90);
  const [reviewNote, setReviewNote] = useState('');
  const [collapsedRarities, setCollapsedRarities] = useState<Set<TaskHallRarity>>(new Set());
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(new Set());
  const [boardCollapsed, setBoardCollapsed] = useState(false);
  const [myCardCollapsed, setMyCardCollapsed] = useState(false);
  const [hallView, setHallView] = useState<HallView>(() => {
    try {
      return localStorage.getItem(HALL_VIEW_STORAGE_KEY) === 'tree' ? 'tree' : 'columns';
    } catch {
      return 'columns';
    }
  });

  const changeHallView = (view: HallView) => {
    setHallView(view);
    try {
      localStorage.setItem(HALL_VIEW_STORAGE_KEY, view);
    } catch {
      /* ignore */
    }
  };
  const treeRef = useRef<HTMLDivElement | null>(null);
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

  // 顶部筛选变化时展开全部枝叶，并在渲染后滚动定位到第一个命中的父节点（下钻）
  useEffect(() => {
    setCollapsedRarities(new Set());
    setCollapsedCategories(new Set());
  }, [filter, category, keyword]);

  useEffect(() => {
    if (filter === 'ALL' && category === 'ALL') return;
    const timer = window.setTimeout(() => {
      treeRef.current?.querySelector<HTMLElement>('.hall-tree-rarity.has-tasks')?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }, 80);
    return () => window.clearTimeout(timer);
  }, [filter, category]);

  useEffect(() => {
    setCommentText('');
    setCommentFiles([]);
    setCommentRating(5);
  }, [detailId]);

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
      ISSUED: tasks.filter((t) => t.issuedByMe).length,
      DONE: tasks.filter((t) => t.status === 'DONE').length,
    };
  }, [data]);

  const visibleTasks = useMemo(() => {
    const q = keyword.trim().toLowerCase();
    return (data?.tasks ?? []).filter((task) => {
      if (filter === 'OPEN' && task.status !== 'OPEN') return false;
      if (filter === 'MINE' && !task.claimedByMe) return false;
      if (filter === 'ISSUED' && !task.issuedByMe) return false;
      if (filter === 'DONE' && task.status !== 'DONE') return false;
      if (category !== 'ALL' && task.category !== category) return false;
      if (q) {
        const haystack = `${task.title} ${task.summary} ${task.description} ${task.issuerName} ${task.submissionNote ?? ''} ${task.reviewNote ?? ''}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [data, filter, category, keyword]);

  // 悬赏等级（父节点）→ 任务类别（子叶子）→ 悬赏节点
  const groupedTasks = useMemo(() => {
    const grouped = new Map<TaskHallRarity, Map<string, CategoryGroup>>();
    RARITY_BRANCHES.forEach((branch) => grouped.set(branch.key, new Map()));
    visibleTasks.forEach((task) => {
      const categoryMap = grouped.get(task.rarity);
      if (!categoryMap) return;
      const existing = categoryMap.get(task.category);
      if (existing) {
        existing.tasks.push(task);
      } else {
        categoryMap.set(task.category, { key: task.category, label: task.categoryLabel, tasks: [task] });
      }
    });
    return grouped;
  }, [visibleTasks]);

  const toggleRarity = (rarity: TaskHallRarity) => {
    setCollapsedRarities((prev) => {
      const next = new Set(prev);
      if (next.has(rarity)) next.delete(rarity);
      else next.add(rarity);
      return next;
    });
  };

  const toggleCategory = (key: string) => {
    setCollapsedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const drilling = filter !== 'ALL' || category !== 'ALL' || keyword.trim() !== '';
  const activeFilterLabel = FILTERS.find((item) => item.key === filter)?.label ?? '全部悬赏';
  const activeCategoryLabel = categories.find((item) => item.key === category)?.label;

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
      setCollapsedRarities(new Set());
      setCollapsedCategories(new Set());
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

  const openSubmitModal = (mode: 'submit' | 'append' = 'submit') => {
    setDeliveryMode(mode);
    setSubmitNote('');
    setSubmitFiles([]);
    setSubmitOpen(true);
  };

  const handleSubmitDelivery = async (task: TaskHallTaskResponse) => {
    const appendMode = deliveryMode === 'append';
    const note = submitNote.trim();
    if (!note) {
      message.warning(appendMode ? '请填写追加交付内容' : '请填写交付说明');
      return;
    }
    setSubmitting(true);
    try {
      const attachmentIds: number[] = [];
      for (const file of submitFiles) {
        const uploaded = await attachmentApi.upload(file, 'TASK_HALL');
        attachmentIds.push(uploaded.id);
      }
      const updated = appendMode
        ? await taskHallApi.appendDelivery(task.id, { note, attachmentIds })
        : await taskHallApi.submit(task.id, { note, attachmentIds });
      setSubmitOpen(false);
      setSubmitNote('');
      setSubmitFiles([]);
      await load(false);
      setDetailId(updated.id);
      message.success(appendMode ? '追加内容已提交' : '交付已提交，等待发榜人审批');
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAddComment = async (task: TaskHallTaskResponse) => {
    const content = commentText.trim();
    if (!content) {
      message.warning('请填写评论内容');
      return;
    }
    setCommenting(true);
    try {
      const attachmentIds: number[] = [];
      for (const file of commentFiles) {
        const uploaded = await attachmentApi.upload(file, 'TASK_HALL_COMMENT');
        attachmentIds.push(uploaded.id);
      }
      const updated = await taskHallApi.addComment(task.id, {
        content,
        rating: commentRating || null,
        attachmentIds,
      });
      setCommentText('');
      setCommentFiles([]);
      setCommentRating(5);
      await load(false);
      setDetailId(updated.id);
      message.success('评论已发表');
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setCommenting(false);
    }
  };

  const handleToggleComments = async (task: TaskHallTaskResponse, closed: boolean) => {
    setCommentsToggling(true);
    try {
      const updated = await taskHallApi.setCommentsClosed(task.id, closed);
      await load(false);
      setDetailId(updated.id);
      message.success(closed ? '评论已关闭' : '评论已重新开启');
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setCommentsToggling(false);
    }
  };

  const openReviewModal = (mode: 'approve' | 'reject') => {
    setReviewScore(90);
    setReviewNote('');
    setReviewMode(mode);
  };

  const handleReview = async (task: TaskHallTaskResponse) => {
    if (!reviewMode) return;
    if (reviewMode === 'reject' && !reviewNote.trim()) {
      message.warning('请填写退回原因');
      return;
    }
    setReviewing(true);
    try {
      const updated = reviewMode === 'approve'
        ? await taskHallApi.approve(task.id, { score: reviewScore, note: reviewNote.trim() || undefined })
        : await taskHallApi.reject(task.id, { note: reviewNote.trim() });
      setReviewMode(null);
      await load(false);
      setDetailId(updated.id);
      message.success(reviewMode === 'approve' ? '审批通过，评分已记录' : '已退回修改，等待接榜人重新提交');
    } catch (err) {
      message.error(describeError(err));
      await load(false);
    } finally {
      setReviewing(false);
    }
  };

  const handleCloseTask = (task: TaskHallTaskResponse) => {
    modal.confirm({
      title: '关闭悬赏',
      content: `确认关闭「${task.title}」？关闭后将结榜，并向 ${task.claimerName ?? '接榜人'} 发放 ${task.rewardPoints} 功勋。`,
      okText: '确认关闭',
      cancelText: '取消',
      onOk: async () => {
        try {
          const updated = await taskHallApi.close(task.id);
          await load(false);
          setDetailId(updated.id);
          message.success('悬赏已关闭并结榜');
        } catch (err) {
          message.error(describeError(err));
          await load(false);
        }
      },
    });
  };

  const drillBar = drilling ? (
    <div className="hall-tree-drill">
      <span>
        已下钻至 <b>{activeFilterLabel}</b>
        {activeCategoryLabel && <> · <b>{activeCategoryLabel}</b></>}
        {keyword.trim() && <> · 关键字「<b>{keyword.trim()}</b>」</>}
      </span>
      <button
        type="button"
        onClick={() => {
          setFilter('ALL');
          setCategory('ALL');
          setKeyword('');
        }}
      >
        返回全部悬赏
      </button>
    </div>
  ) : null;

  const hallTreeFocus = hallView === 'tree' && !!data && visibleTasks.length > 0;

  return (
    <div className={`task-hall-page${hallTreeFocus ? ' hall-tree-mode' : ''}`}>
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

          <div className="hall-cards-area">
          {data && visibleTasks.length > 0 && (
            <div className="hall-view-bar">
              <div className="hall-view-switch" role="group" aria-label="视图切换">
                <button
                  type="button"
                  className={hallView === 'columns' ? 'active' : ''}
                  aria-pressed={hallView === 'columns'}
                  onClick={() => changeHallView('columns')}
                >
                  <ApartmentOutlined /> 六列视图
                </button>
                <button
                  type="button"
                  className={hallView === 'tree' ? 'active' : ''}
                  aria-pressed={hallView === 'tree'}
                  onClick={() => changeHallView('tree')}
                >
                  <ShareAltOutlined /> 树形视图
                </button>
              </div>
            </div>
          )}
          {loading && !data ? (
            <div className="hall-tree-skeleton glass-card">
              <Skeleton active paragraph={{ rows: 8 }} />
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
                description={
                  filter === 'MINE'
                    ? '尚未接榜，去挑一桩悬赏试试身手'
                    : filter === 'ISSUED'
                      ? '尚未发榜，点右上角「发榜」发布一桩悬赏'
                      : '暂无符合条件的悬赏'
                }
              />
            </div>
          ) : (
            <>
              {hallView === 'tree' ? (
                <>
                  {drillBar}
                  <HallBigTree
                    groupedTasks={groupedTasks}
                    totalTasks={visibleTasks.length}
                    collapsedRarities={collapsedRarities}
                    collapsedCategories={collapsedCategories}
                    onToggleRarity={toggleRarity}
                    onToggleCategory={toggleCategory}
                    detailId={detailId}
                    onOpenTask={setDetailId}
                  />
                </>
              ) : (
                <div className={`hall-tree${drilling ? ' drilling' : ''}`} ref={treeRef}>
                  {drillBar}
                  <div className="hall-tree-root">
                <div className="hall-tree-root-node">
                  <span className="hall-tree-root-icon"><ApartmentOutlined /></span>
                  <div className="hall-tree-root-text">
                    <b>任务大厅</b>
                    <span>共 {visibleTasks.length} 桩悬赏 · 等级为父节点，类别为叶子节点</span>
                  </div>
                </div>
              </div>
              <div className="hall-tree-bus" aria-hidden="true" />
              <div className="hall-tree-columns">
                {RARITY_BRANCHES.map((branch) => {
                  const categoryMap = groupedTasks.get(branch.key) ?? new Map<string, CategoryGroup>();
                  const categoryGroups = Array.from(categoryMap.values());
                  const tasks = categoryGroups.flatMap((group) => group.tasks);
                  const totalPoints = tasks.reduce((sum, task) => sum + task.rewardPoints, 0);
                  const rarityCollapsed = collapsedRarities.has(branch.key);
                  const hasTasks = tasks.length > 0;
                  const drillMatch = drilling && hasTasks;
                  return (
                    <section
                      key={branch.key}
                      className={`hall-tree-rarity rarity-${branch.key.toLowerCase()}${rarityCollapsed ? ' collapsed' : ''}${hasTasks ? ' has-tasks' : ' is-empty'}${drillMatch ? ' drill-match' : ''}`}
                    >
                      <button
                        type="button"
                        className="hall-tree-rarity-head"
                        aria-expanded={!rarityCollapsed}
                        onClick={() => toggleRarity(branch.key)}
                      >
                        <span className="hall-tree-caret" aria-hidden="true"><DownOutlined /></span>
                        <span className="hall-tree-leaf-glyph">{branch.glyph}</span>
                        <span className="hall-tree-rarity-info">
                          <b>{branch.label}</b>
                          <em>{branch.motto}</em>
                        </span>
                        <span className="hall-tree-rarity-stats">
                          <span className="hall-tree-leaf-count">{tasks.length}</span>
                          {hasTasks && (
                            <span className="hall-tree-points"><ThunderboltOutlined /> {totalPoints.toLocaleString()} 功勋</span>
                          )}
                        </span>
                      </button>
                      <Collapsible open={!rarityCollapsed} className="hall-tree-expand">
                        <div className="hall-tree-categories">
                          {categoryGroups.length === 0 ? (
                              <div className="hall-tree-node-empty">此枝暂无悬赏</div>
                            ) : (
                              categoryGroups.map((cat) => {
                                const catKey = `${branch.key}:${cat.key}`;
                                const catCollapsed = collapsedCategories.has(catKey);
                                return (
                                  <div
                                    key={cat.key}
                                    className={`hall-tree-category${catCollapsed ? ' collapsed' : ''}`}
                                  >
                                    <button
                                      type="button"
                                      className="hall-tree-category-head"
                                      aria-expanded={!catCollapsed}
                                      onClick={() => toggleCategory(catKey)}
                                    >
                                      <span className="hall-tree-caret" aria-hidden="true"><DownOutlined /></span>
                                      <span className="hall-tree-category-glyph">{cat.label.slice(0, 1)}</span>
                                      <b>{cat.label}</b>
                                      <span className="hall-tree-category-count">{cat.tasks.length}</span>
                                    </button>
                                    <Collapsible open={!catCollapsed} className="hall-tree-expand hall-tree-expand-tasks">
                                      <div className="hall-tree-tasks">
                                        {cat.tasks.map((task) => (
                                          <HallTaskCard
                                            key={task.id}
                                            task={task}
                                            active={detailId === task.id}
                                            onOpen={setDetailId}
                                          />
                                          ))}
                                        </div>
                                    </Collapsible>
                                  </div>
                                );
                              })
                            )}
                        </div>
                      </Collapsible>
                    </section>
                  );
                })}
              </div>
            </div>
          )}
            </>
          )}
          </div>
        </main>

        <aside className="hall-aside">
          <section className={`hall-board${boardCollapsed ? ' collapsed' : ''}`}>
            <div className="hall-panel-stack">
              <button
                type="button"
                className="hall-rail-btn hall-board-rail"
                aria-expanded={!boardCollapsed}
                aria-label="展开天骄榜"
                onClick={() => setBoardCollapsed(false)}
              >
                <CrownOutlined />
              </button>
              <div className="hall-panel-body">
                <div className="hall-panel-inner">
                  <button
                    type="button"
                    className="hall-board-head"
                    aria-expanded={!boardCollapsed}
                    onClick={() => setBoardCollapsed(true)}
                  >
                    <div className="hall-board-title">
                      <span className="hall-board-crown"><CrownOutlined /></span>
                      <div>
                        <b>天骄榜</b>
                        <span>本月功勋榜 · 实时排名</span>
                      </div>
                    </div>
                    <span className="hall-board-actions">
                      <TrophyOutlined className="hall-board-trophy" />
                    </span>
                  </button>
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
                </div>
              </div>
            </div>
          </section>

          <section className={`hall-my-card glass-card${myCardCollapsed ? ' collapsed' : ''}`}>
            <div className="hall-panel-stack">
              <button
                type="button"
                className="hall-rail-btn hall-my-rail"
                aria-expanded={!myCardCollapsed}
                aria-label="展开我的接榜"
                onClick={() => setMyCardCollapsed(false)}
              >
                <ThunderboltOutlined />
              </button>
              <div className="hall-panel-body">
                <div className="hall-panel-inner">
                  <button
                    type="button"
                    className="hall-my-head"
                    aria-expanded={!myCardCollapsed}
                    onClick={() => setMyCardCollapsed(true)}
                  >
                    <div>
                      <b>我的接榜</b>
                      <span>进行中 {data?.me.inProgressCount ?? 0} 桩</span>
                    </div>
                    <span className="hall-my-actions">
                      <ThunderboltOutlined />
                    </span>
                  </button>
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
                </div>
              </div>
            </div>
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

              {detailTask.submissionNote && (
                <section className="hall-detail-section">
                  <h3>交付说明</h3>
                  <p className="hall-delivery-note">{detailTask.submissionNote}</p>
                  {detailTask.submittedAt && (
                    <div className="hall-delivery-time">
                      <ClockCircleOutlined /> 提交于 {formatDateTime(detailTask.submittedAt)}
                    </div>
                  )}
                </section>
              )}

              {detailTask.status !== 'OPEN' && (
                <section className="hall-detail-section">
                  <h3>交付附件</h3>
                  <AttachmentList attachments={detailTask.attachments} emptyText="暂未提交交付附件" />
                </section>
              )}

              {detailTask.reviewScore != null && (
                <section className="hall-detail-section">
                  <h3>发榜人审批</h3>
                  <div className="hall-review-card">
                    <div className="hall-review-score">
                      <span>评分</span>
                      <b>{detailTask.reviewScore}<small>分</small></b>
                    </div>
                    <div className="hall-review-info">
                      {detailTask.reviewNote
                        ? <p>{detailTask.reviewNote}</p>
                        : <p className="muted">发榜人未填写评语</p>}
                      {detailTask.reviewedAt && <span>审批于 {formatDateTime(detailTask.reviewedAt)}</span>}
                    </div>
                  </div>
                </section>
              )}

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

              <section className="hall-detail-section">
                <h3><HistoryOutlined /> 悬赏动态</h3>
                {detailTask.events.length === 0 ? (
                  <div className="hall-events-empty">暂无交互动态</div>
                ) : (
                  <ol className="hall-events">
                    {detailTask.events.map((event) => (
                      <li key={event.id} className={`hall-event type-${event.type.toLowerCase()}`}>
                        <span className="hall-event-dot" />
                        <div className="hall-event-main">
                          <div className="hall-event-head">
                            <b>{event.typeLabel}</b>
                            <span className="hall-event-actor">{event.actorName}</span>
                            <time>{formatDateTime(event.createdAt)}</time>
                          </div>
                          <p className="hall-event-content">{event.content}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </section>

              <section className="hall-detail-section hall-comments-section">
                <div className="hall-comments-head">
                  <h3><MessageOutlined /> 悬赏评论</h3>
                  {detailTask.canManageComments && (
                    <Button
                      size="small"
                      loading={commentsToggling}
                      icon={detailTask.commentsClosed ? <UnlockOutlined /> : <LockOutlined />}
                      onClick={() => void handleToggleComments(detailTask, !detailTask.commentsClosed)}
                    >
                      {detailTask.commentsClosed ? '开启评论' : '关闭评论'}
                    </Button>
                  )}
                </div>
                {detailTask.commentsClosed && (
                  <div className="hall-comments-closed">
                    <LockOutlined /> 评论已关闭
                    {detailTask.canManageComments ? '，可点击右上角重新开启' : '，暂不能发表新评论'}
                  </div>
                )}
                {detailTask.comments.length === 0 ? (
                  <div className="hall-events-empty">暂无评论</div>
                ) : (
                  <ul className="hall-comment-list">
                    {detailTask.comments.map((comment) => (
                      <li key={comment.id} className="hall-comment">
                        <span className="hall-comment-avatar">{comment.authorName.slice(0, 1)}</span>
                        <div className="hall-comment-main">
                          <div className="hall-comment-head">
                            <b>{comment.authorName}</b>
                            {comment.rating != null && (
                              <Rate
                                disabled
                                value={comment.rating}
                                count={5}
                                className="hall-comment-stars"
                              />
                            )}
                            <time>{formatDateTime(comment.createdAt)}</time>
                          </div>
                          <p>{comment.content}</p>
                          {comment.attachments.length > 0 && (
                            <div className="hall-comment-attachments">
                              <AttachmentList attachments={comment.attachments} compact emptyText="" />
                            </div>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
                {!detailTask.commentsClosed && (
                  <div className="hall-comment-form">
                    <TextArea
                      id="hall-comment-input"
                      rows={3}
                      maxLength={1000}
                      showCount
                      value={commentText}
                      disabled={commenting}
                      onChange={(e) => setCommentText(e.target.value)}
                      placeholder="说点什么…任何员工都可以参与讨论"
                    />
                    <AttachmentPicker
                      files={commentFiles}
                      onChange={setCommentFiles}
                      disabled={commenting}
                      hint="支持图片/常用文档，单个不超过 20MB，最多 10 个"
                    />
                    <div className="hall-comment-toolbar">
                      <span className="hall-comment-rate">
                        <span>评分</span>
                        <Rate
                          value={commentRating}
                          disabled={commenting}
                          onChange={(value) => setCommentRating(value)}
                        />
                      </span>
                      <Button
                        type="primary"
                        icon={<SendOutlined />}
                        loading={commenting}
                        onClick={() => void handleAddComment(detailTask)}
                      >
                        发表评论
                      </Button>
                    </div>
                  </div>
                )}
              </section>

              {detailTask.issuedByMe && detailTask.status === 'OPEN' && (
                <div className="hall-issued-note">
                  <TeamOutlined /> 这是你发布的悬赏，等待其他道友接榜；不能接自己发布的悬赏。
                </div>
              )}
              {detailTask.issuedByMe && detailTask.status === 'SUBMITTED' && (
                <div className="hall-issued-note">
                  <HistoryOutlined /> 接榜人已提交交付，请查看交付说明与附件并审批评分。
                </div>
              )}
              {detailTask.issuedByMe && detailTask.status === 'APPROVED' && (
                <div className="hall-issued-note">
                  <CheckCircleFilled /> 审批已通过，点击下方「关闭悬赏」结榜并向接榜人发放功勋。
                </div>
              )}
              {detailTask.claimedByMe && detailTask.status === 'CLAIMED' && (
                <div className="hall-claimed-note">
                  <CheckCircleFilled /> 你已接下此榜，完成后可在下方上传交付说明与附件并提交审批。
                </div>
              )}
              {detailTask.claimedByMe && detailTask.status === 'SUBMITTED' && (
                <div className="hall-claimed-note">
                  <ClockCircleOutlined /> 交付已提交，等待发榜人审批评分；结榜前可继续追加交付内容与附件。
                </div>
              )}
              {detailTask.claimedByMe && detailTask.status === 'APPROVED' && (
                <div className="hall-claimed-note">
                  <CheckCircleFilled /> 发榜人已审批通过，等待发榜人关闭悬赏后结榜并发放功勋；结榜前仍可追加交付内容。
                </div>
              )}
              {detailTask.claimedByMe && detailTask.status === 'DONE' && (
                <div className="hall-claimed-note">
                  <CheckCircleFilled /> 悬赏已结榜，功勋已发放到你的天骄榜战绩。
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
              {detailTask.status === 'CLAIMED' && detailTask.claimedByMe && (
                <Button
                  type="primary"
                  size="large"
                  className="hall-claim-btn"
                  icon={<CloudUploadOutlined />}
                  onClick={() => openSubmitModal('submit')}
                >
                  上传交付并提交
                </Button>
              )}
              {detailTask.status === 'CLAIMED' && !detailTask.claimedByMe && (
                <Button size="large" disabled>
                  {detailTask.issuedByMe ? '等待接榜人提交交付' : '进行中'}
                </Button>
              )}
              {detailTask.status === 'SUBMITTED' && detailTask.issuedByMe && (
                <>
                  <Button size="large" icon={<RollbackOutlined />} onClick={() => openReviewModal('reject')}>
                    退回修改
                  </Button>
                  <Button
                    type="primary"
                    size="large"
                    className="hall-claim-btn"
                    onClick={() => openReviewModal('approve')}
                  >
                    审批通过
                  </Button>
                </>
              )}
              {detailTask.status === 'SUBMITTED' && detailTask.claimedByMe && (
                <Button
                  size="large"
                  icon={<CloudUploadOutlined />}
                  onClick={() => openSubmitModal('append')}
                >
                  追加交付
                </Button>
              )}
              {detailTask.status === 'SUBMITTED' && !detailTask.issuedByMe && (
                <Button size="large" disabled>已提交 · 待审批</Button>
              )}
              {detailTask.status === 'APPROVED' && detailTask.issuedByMe && (
                <Button
                  type="primary"
                  size="large"
                  className="hall-claim-btn"
                  onClick={() => handleCloseTask(detailTask)}
                >
                  关闭悬赏
                </Button>
              )}
              {detailTask.status === 'APPROVED' && detailTask.claimedByMe && (
                <Button
                  size="large"
                  icon={<CloudUploadOutlined />}
                  onClick={() => openSubmitModal('append')}
                >
                  追加交付
                </Button>
              )}
              {detailTask.status === 'APPROVED' && !detailTask.issuedByMe && !detailTask.claimedByMe && (
                <Button size="large" disabled>等待发榜人关闭</Button>
              )}
              {detailTask.status === 'DONE' && (
                <Button size="large" disabled>已结榜</Button>
              )}
            </div>
          </div>
        )}
      </Drawer>

      <Modal
        open={submitOpen}
        title={deliveryMode === 'append' ? '追加交付内容' : '上传交付并提交'}
        onCancel={() => { if (!submitting) setSubmitOpen(false); }}
        onOk={() => { if (detailTask) void handleSubmitDelivery(detailTask); }}
        confirmLoading={submitting}
        okText={deliveryMode === 'append' ? '确认追加' : '提交审批'}
        cancelText="取消"
        width={540}
        destroyOnHidden
        rootClassName="hall-action-modal"
        okButtonProps={{ className: 'hall-publish-submit' }}
      >
        <div className="hall-action-form">
          <div className="hall-action-hint">
            <CloudUploadOutlined /> {deliveryMode === 'append'
              ? '追加内容会累加到已有交付说明末尾，新上传的附件会一并展示；悬赏关闭前可持续追加。'
              : '填写交付说明并可上传附件，提交后由发榜人审批评分；悬赏关闭前仍可继续追加交付内容。'}
          </div>
          <label className="hall-action-label" htmlFor="hall-submit-note">
            {deliveryMode === 'append' ? '追加内容' : '交付说明'} <em>*</em>
          </label>
          <TextArea
            id="hall-submit-note"
            rows={4}
            maxLength={2000}
            showCount
            value={submitNote}
            disabled={submitting}
            onChange={(e) => setSubmitNote(e.target.value)}
            placeholder={deliveryMode === 'append'
              ? '补充新的进展、交付物位置或验收说明'
              : '说明完成情况、交付物位置与验收方式'}
          />
          <label className="hall-action-label">交付附件（可选）</label>
          <AttachmentPicker
            files={submitFiles}
            onChange={setSubmitFiles}
            disabled={submitting}
            hint="支持图片/常用文档，单个不超过 20MB，最多 10 个，提交后全员可下载"
          />
        </div>
      </Modal>

      <Modal
        open={reviewMode !== null}
        title={reviewMode === 'approve' ? '审批通过 · 评分' : '退回修改'}
        onCancel={() => { if (!reviewing) setReviewMode(null); }}
        onOk={() => { if (detailTask) void handleReview(detailTask); }}
        confirmLoading={reviewing}
        okText={reviewMode === 'approve' ? '确认通过' : '确认退回'}
        cancelText="取消"
        width={480}
        destroyOnHidden
        rootClassName="hall-action-modal"
        okButtonProps={{
          className: reviewMode === 'approve' ? 'hall-publish-submit' : undefined,
          danger: reviewMode === 'reject',
        }}
      >
        {reviewMode && (
          <div className="hall-action-form">
            <div className="hall-action-hint">
              {reviewMode === 'approve'
                ? '通过审批并记录评分，之后可关闭悬赏并向接榜人发放功勋。'
                : '退回后接榜人可修改交付说明并重新提交。'}
            </div>
            {reviewMode === 'approve' && (
              <>
                <label className="hall-action-label" htmlFor="hall-review-score">评分（1-100） <em>*</em></label>
                <InputNumber
                  id="hall-review-score"
                  min={1}
                  max={100}
                  precision={0}
                  value={reviewScore}
                  disabled={reviewing}
                  onChange={(value) => setReviewScore(typeof value === 'number' ? value : 90)}
                  style={{ width: '100%' }}
                  suffix="分"
                />
              </>
            )}
            <label className="hall-action-label hall-action-label-gap" htmlFor="hall-review-note">
              {reviewMode === 'approve' ? '审批评语（可选）' : '退回原因'} {reviewMode === 'reject' && <em>*</em>}
            </label>
            <TextArea
              id="hall-review-note"
              rows={3}
              maxLength={1000}
              showCount
              value={reviewNote}
              disabled={reviewing}
              onChange={(e) => setReviewNote(e.target.value)}
              placeholder={reviewMode === 'approve' ? '给接榜人的评价与建议' : '说明需要修改或补充的内容'}
            />
          </div>
        )}
      </Modal>
    </div>
  );
}