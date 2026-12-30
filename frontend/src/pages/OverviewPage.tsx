import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { Alert, Button, Empty, Segmented, Skeleton, Table, Tag } from 'antd';
import {
  CheckCircleOutlined,
  ClockCircleOutlined,
  InboxOutlined,
  RiseOutlined,
  WarningOutlined,
} from '@ant-design/icons';
import { Link, useNavigate } from 'react-router-dom';
import { reportApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type { DashboardOverviewResponse, ProjectOverview, RequirementStatus } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import ThroughputChart from '../components/ThroughputChart';
import RequirementLineChart from '../components/RequirementLineChart';
import StatusPieChart from '../components/StatusPieChart';
import ChartTip, { placeChartTip, type ChartTipData } from '../components/ChartTip';
import { STATUS_META, formatDate, formatDateTime } from '../ui/meta';

const STATUS_COLORS: Record<RequirementStatus, string> = {
  DRAFT: '#9aa8b8',
  SUBMITTED: '#2f6fed',
  TRIAGE: '#f5a13d',
  OPEN: '#0e7490',
  IN_PROGRESS: '#1d55c4',
  IN_REVIEW: '#7c3aed',
  DONE: '#22c07a',
  REJECTED: '#d94b4b',
  ON_HOLD: '#e07b1a',
  REWORK: '#ec5a8a',
  CANCELLED: '#9aa8b8',
};

const PRIORITY_ORDER = ['URGENT', 'HIGH', 'MEDIUM', 'LOW'] as const;

const PRIORITY_META: Record<(typeof PRIORITY_ORDER)[number], { label: string; color: string }> = {
  URGENT: { label: '紧急', color: '#d94b4b' },
  HIGH: { label: '高', color: '#f5a13d' },
  MEDIUM: { label: '中', color: '#2f6fed' },
  LOW: { label: '低', color: '#9aa8b8' },
};

const TYPE_ORDER = ['FEATURE', 'ENHANCEMENT', 'DEFECT', 'RESEARCH'] as const;

const TYPE_META: Record<(typeof TYPE_ORDER)[number], { label: string; color: string }> = {
  FEATURE: { label: '功能', color: '#2f6fed' },
  ENHANCEMENT: { label: '优化', color: '#0e7490' },
  DEFECT: { label: '缺陷', color: '#d94b4b' },
  RESEARCH: { label: '调研', color: '#7c3aed' },
};

const STATUS_ORDER: RequirementStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'TRIAGE',
  'OPEN',
  'IN_PROGRESS',
  'ON_HOLD',
  'REWORK',
  'IN_REVIEW',
  'DONE',
  'REJECTED',
  'CANCELLED',
];

export default function OverviewPage() {
  const { version, me } = useAuth();
  const navigate = useNavigate();
  const [days, setDays] = useState(14);
  const [data, setData] = useState<DashboardOverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const statusCardRef = useRef<HTMLDivElement>(null);
  const workloadCardRef = useRef<HTMLDivElement>(null);
  const [statusHover, setStatusHover] = useState<{ key: RequirementStatus; tip: ChartTipData } | null>(null);
  const [workloadHover, setWorkloadHover] = useState<{ key: number; tip: ChartTipData } | null>(null);
  const [barHidden, setBarHidden] = useState({ created: false, completed: false });
  const [lineHidden, setLineHidden] = useState({ created: false, completed: false });

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await reportApi.overview(days);
      setData(result);
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [days]);

  useEffect(() => {
    void load();
  }, [load, version]);

  const createdTotal = useMemo(() => data?.throughput.reduce((sum, p) => sum + p.created, 0) ?? 0, [data]);
  const completedTotal = useMemo(() => data?.throughput.reduce((sum, p) => sum + p.completed, 0) ?? 0, [data]);
  const statusEntries = useMemo(() => {
    if (!data) return [];
    return STATUS_ORDER.map((status) => ({ status, count: data.byStatus[status] ?? 0 })).filter((item) => item.count > 0);
  }, [data]);
  const priorityEntries = useMemo(() => {
    if (!data) return [];
    return PRIORITY_ORDER.map((priority) => ({
      priority,
      count: data.byPriority[priority] ?? 0,
    })).filter((item) => item.count > 0);
  }, [data]);
  const typeEntries = useMemo(() => {
    if (!data) return [];
    return TYPE_ORDER.map((type) => ({
      type,
      count: data.byType?.[type] ?? 0,
    })).filter((item) => item.count > 0);
  }, [data]);
  const maxStatusCount = Math.max(1, ...statusEntries.map((s) => s.count));
  const maxWorkload = Math.max(1, ...(data?.workload.map((w) => w.activeCount) ?? [0]));
  const totalStatusCount = Math.max(1, data?.total ?? 1);
  const totalWorkload = Math.max(1, data?.workload.reduce((sum, w) => sum + w.activeCount, 0) ?? 1);

  const showStatusTip = (status: RequirementStatus, count: number, event: ReactPointerEvent<HTMLDivElement>) => {
    const pos = placeChartTip(statusCardRef.current, event.clientX, event.clientY);
    if (!pos) return;
    setStatusHover({
      key: status,
      tip: {
        ...pos,
        title: STATUS_META[status].label,
        rows: [
          { color: STATUS_COLORS[status], label: '需求数', value: `${count} 条` },
          { label: '占比', value: `${Math.round((count / totalStatusCount) * 100)}%` },
        ],
      },
    });
  };

  const showWorkloadTip = (
    item: DashboardOverviewResponse['workload'][number],
    event: ReactPointerEvent<HTMLDivElement>,
  ) => {
    const pos = placeChartTip(workloadCardRef.current, event.clientX, event.clientY);
    if (!pos) return;
    setWorkloadHover({
      key: item.employeeId,
      tip: {
        ...pos,
        title: `${item.name} · ${item.title ?? item.employeeNo}`,
        rows: [
          { color: '#2f6fed', label: '进行中', value: `${item.activeCount} 个` },
          { label: '占 Top 合计', value: `${Math.round((item.activeCount / totalWorkload) * 100)}%` },
        ],
      },
    });
  };

  if (error) {
    return (
      <Alert
        type="error"
        showIcon
        title="加载总览数据失败"
        description={error}
        action={<Button onClick={() => void load()}>重试</Button>}
      />
    );
  }

  return (
    <div className="stack">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <div>
          <div style={{ fontWeight: 600 }}>你好，{me?.name}</div>
          <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
            {data
              ? `统计范围 ${formatDate(data.from)} ~ ${formatDate(data.to)} · 生成于 ${formatDateTime(data.generatedAt)}`
              : '正在加载统计数据…'}
          </div>
        </div>
        <div className="spacer" />
        <Segmented
          value={days}
          onChange={(value) => setDays(Number(value))}
          options={[
            { label: '近 7 天', value: 7 },
            { label: '近 14 天', value: 14 },
            { label: '近 30 天', value: 30 },
          ]}
        />
      </div>

      {loading && !data ? (
        <div className="glass-card">
          <Skeleton active paragraph={{ rows: 8 }} />
        </div>
      ) : data ? (
        <>
          <div className="kpi-grid">
            <KpiCard
              label="需求总数"
              value={data.total}
              foot={`参与统计项目 ${data.projectCount} 个`}
              icon={<InboxOutlined />}
              color="#2f6fed"
              bg="#e9f1ff"
            />
            <KpiCard
              label="未完成"
              value={data.open}
              foot="含草稿、待分诊、进行中、待验收等"
              icon={<ClockCircleOutlined />}
              color="#b56a12"
              bg="#fff3e2"
            />
            <KpiCard
              label={`近 ${data.days} 天完成`}
              value={data.completedInPeriod}
              foot="按需求完成时间统计"
              icon={<CheckCircleOutlined />}
              color="#16865a"
              bg="#e5f7ef"
            />
            <KpiCard
              label="已逾期"
              value={data.overdue}
              foot="截止日期已过且未完成"
              icon={<WarningOutlined />}
              color="#c43d3d"
              bg="#fdeaea"
            />
            <KpiCard
              label="完成率"
              value={`${Number(data.completionRate ?? 0).toFixed(1)}%`}
              foot={`累计完成 ${data.done} / ${data.total}`}
              icon={<RiseOutlined />}
              color="#1d55c4"
              bg="#e9f1ff"
            />
          </div>

          <div className="two-col-even chart-row">
            <div className="glass-card">
              <div className="card-head">
                <div>
                  <div className="card-title">需求吞吐趋势</div>
                  <div className="card-sub">
                    近 {data.days} 天 · 新增 {createdTotal} 条 · 完成 {completedTotal} 条
                  </div>
                </div>
                <div className="chart-legend">
                  <button
                    type="button"
                    className={`chart-legend-item${barHidden.created ? ' off' : ''}`}
                    onClick={() => setBarHidden((prev) => ({ ...prev, created: !prev.created }))}
                    aria-pressed={!barHidden.created}
                  >
                    <i className="legend-dot" style={{ background: '#2f6fed' }} />
                    新增
                  </button>
                  <button
                    type="button"
                    className={`chart-legend-item${barHidden.completed ? ' off' : ''}`}
                    onClick={() => setBarHidden((prev) => ({ ...prev, completed: !prev.completed }))}
                    aria-pressed={!barHidden.completed}
                  >
                    <i className="legend-dot" style={{ background: '#22c07a' }} />
                    完成
                  </button>
                </div>
              </div>
              {data.throughput.length === 0 ? (
                <Empty description="暂无趋势数据" />
              ) : (
                <ThroughputChart data={data.throughput} hidden={barHidden} />
              )}
            </div>

            <div className="glass-card">
              <div className="card-head">
                <div>
                  <div className="card-title">需求累计吞吐</div>
                  <div className="card-sub">近 {data.days} 天累计新增与累计完成走势</div>
                </div>
                <div className="chart-legend">
                  <button
                    type="button"
                    className={`chart-legend-item${lineHidden.created ? ' off' : ''}`}
                    onClick={() => setLineHidden((prev) => ({ ...prev, created: !prev.created }))}
                    aria-pressed={!lineHidden.created}
                  >
                    <i className="legend-dot" style={{ background: '#2f6fed' }} />
                    累计新增
                  </button>
                  <button
                    type="button"
                    className={`chart-legend-item${lineHidden.completed ? ' off' : ''}`}
                    onClick={() => setLineHidden((prev) => ({ ...prev, completed: !prev.completed }))}
                    aria-pressed={!lineHidden.completed}
                  >
                    <i className="legend-dot" style={{ background: '#22c07a' }} />
                    累计完成
                  </button>
                </div>
              </div>
              {data.throughput.length === 0 ? (
                <Empty description="暂无趋势数据" />
              ) : (
                <RequirementLineChart data={data.throughput} hidden={lineHidden} />
              )}
            </div>
          </div>

          <div className="overview-status-row">
            <div className="glass-card status-main" ref={statusCardRef} onPointerLeave={() => setStatusHover(null)}>
              <div className="card-head">
                <div>
                  <div className="card-title">状态分布</div>
                  <div className="card-sub">当前可见项目下的需求状态</div>
                </div>
              </div>
              {statusEntries.length === 0 ? (
                <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无需求" />
              ) : (
                statusEntries.map(({ status, count }) => (
                  <div
                    className={`status-bar-row${
                      statusHover ? (statusHover.key === status ? ' active' : ' dimmed') : ''
                    }`}
                    key={status}
                    onPointerEnter={(event) => showStatusTip(status, count, event)}
                    onPointerMove={(event) => showStatusTip(status, count, event)}
                  >
                    <span className="label">{STATUS_META[status].label}</span>
                    <span className="bar">
                      <i
                        style={{
                          width: `${Math.max(6, Math.round((count / maxStatusCount) * 100))}%`,
                          background: STATUS_COLORS[status],
                        }}
                      />
                    </span>
                    <span className="count">{count}</span>
                  </div>
                ))
              )}
              <div className="detail-section-title" style={{ marginTop: 16 }}>
                优先级分布
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {(['URGENT', 'HIGH', 'MEDIUM', 'LOW'] as const).map((priority) => {
                  const count = data.byPriority[priority] ?? 0;
                  if (count === 0) return null;
                  const color =
                    priority === 'URGENT' ? 'red' : priority === 'HIGH' ? 'orange' : priority === 'MEDIUM' ? 'blue' : 'default';
                  const label = priority === 'URGENT' ? '紧急' : priority === 'HIGH' ? '高' : priority === 'MEDIUM' ? '中' : '低';
                  return (
                    <Tag color={color} key={priority} style={{ fontSize: 12, padding: '2px 10px', marginInlineEnd: 0 }}>
                      {label}优先级 · {count}
                  </Tag>
                );
              })}
              </div>
              <ChartTip tip={statusHover?.tip ?? null} />
            </div>

            <div className="status-side">
              <div className="glass-card">
                <div className="card-head">
                  <div>
                    <div className="card-title">需求类型分布</div>
                    <div className="card-sub">按类型（左）与优先级（右）拆分</div>
                  </div>
                </div>
                <div className="pie-duo">
                  <div className="pie-duo-main">
                    <StatusPieChart
                      total={data.total}
                      slices={typeEntries.map(({ type, count }) => ({
                        key: type,
                        label: TYPE_META[type].label,
                        color: TYPE_META[type].color,
                        count,
                      }))}
                    />
                  </div>
                  <div className="pie-duo-side">
                    <StatusPieChart
                      total={data.total}
                      slices={priorityEntries.map(({ priority, count }) => ({
                        key: priority,
                        label: PRIORITY_META[priority].label,
                        color: PRIORITY_META[priority].color,
                        count,
                      }))}
                    />
                  </div>
                </div>
              </div>

              <div
                className="glass-card workload-card"
                ref={workloadCardRef}
                onPointerLeave={() => setWorkloadHover(null)}
              >
                <div className="card-head">
                  <div>
                    <div className="card-title">成员负载</div>
                    <div className="card-sub">当前名下未完成需求数量 Top</div>
                  </div>
                </div>
                {data.workload.length === 0 ? (
                  <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无进行中的需求" />
                ) : (
                  <div className="stack" style={{ gap: 12 }}>
                    {data.workload.map((item) => (
                      <div
                        key={item.employeeId}
                        className={`workload-item${
                          workloadHover ? (workloadHover.key === item.employeeId ? ' active' : ' dimmed') : ''
                        }`}
                        onPointerEnter={(event) => showWorkloadTip(item, event)}
                        onPointerMove={(event) => showWorkloadTip(item, event)}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 4 }}>
                          <span>
                            {me?.employeeId === item.employeeId || me?.platformRoles.length ? (
                              <Link to={`/topology?employeeId=${item.employeeId}`} data-tip="查看员工工作流拓扑">
                                <strong>{item.name}</strong>
                              </Link>
                            ) : <strong>{item.name}</strong>}
                            <span className="muted" style={{ marginLeft: 8 }}>
                              {item.title ?? item.employeeNo}
                            </span>
                          </span>
                          <span style={{ fontWeight: 600 }}>{item.activeCount} 个进行中</span>
                        </div>
                        <div style={{ height: 8, background: 'var(--track)', borderRadius: 99, overflow: 'hidden' }}>
                          <div
                            className="workload-bar-fill"
                            style={{
                              width: `${Math.max(8, Math.round((item.activeCount / maxWorkload) * 100))}%`,
                              height: '100%',
                              borderRadius: 99,
                              background: 'linear-gradient(90deg,#4a86f5,#1d55c4)',
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <ChartTip tip={workloadHover?.tip ?? null} />
              </div>
            </div>
          </div>

          <div className="glass-card">
              <div className="card-head">
                <div>
                  <div className="card-title">项目概览</div>
                  <div className="card-sub">按项目汇总的需求与逾期情况</div>
                </div>
              </div>
              <Table<ProjectOverview>
                rowKey="id"
                size="small"
                pagination={false}
                dataSource={data.projects}
                locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无项目" /> }}
                columns={[
                  {
                    title: '项目',
                    dataIndex: 'name',
                    render: (_: unknown, record) => (
                      <div>
                        <a
                          className="clickable"
                          onClick={() => navigate(`/requirements?projectId=${record.id}`)}
                        >
                          {record.name}
                        </a>
                        <div className="muted mono">{record.code}</div>
                      </div>
                    ),
                  },
                  { title: '总数', dataIndex: 'total', width: 60, align: 'right' },
                  { title: '进行中', dataIndex: 'inProgress', width: 72, align: 'right' },
                  { title: '待处理', dataIndex: 'open', width: 72, align: 'right' },
                  {
                    title: '逾期',
                    dataIndex: 'overdue',
                    width: 60,
                    align: 'right',
                    render: (value: number) =>
                      value > 0 ? <span style={{ color: '#c43d3d', fontWeight: 600 }}>{value}</span> : value,
                  },
                  { title: '完成', dataIndex: 'done', width: 60, align: 'right' },
                ]}
              />
            </div>

        </>
      ) : null}
    </div>
  );
}

function KpiCard(props: {
  label: string;
  value: number | string;
  foot: string;
  icon: React.ReactNode;
  color: string;
  bg: string;
}) {
  return (
    <div className="kpi-card">
      <div className="kpi-label">{props.label}</div>
      <div className="kpi-value">{props.value}</div>
      <div className="kpi-foot">{props.foot}</div>
      <div className="kpi-icon" style={{ color: props.color, background: props.bg }}>
        {props.icon}
      </div>
    </div>
  );
}
