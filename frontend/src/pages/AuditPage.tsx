import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  App,
  Button,
  Descriptions,
  Popconfirm,
  Select,
  Table,
  Tabs,
  Tag,
  Typography,
} from 'antd';
import { ReloadOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import { auditApi, type AuditQuery } from '../api/endpoints';
import { describeError } from '../api/http';
import type { AuditLogResponse, OutboxEventResponse, OutboxStatus } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { OUTBOX_META, formatDateTime } from '../ui/meta';

const ACTION_OPTIONS = [
  'REQUIREMENT_CREATED',
  'REQUIREMENT_UPDATED',
  'REQUIREMENT_STATUS_CHANGED',
  'REQUIREMENT_CLAIMED',
  'REQUIREMENT_ASSIGNED',
  'REQUIREMENT_TRANSFERRED',
  'REQUIREMENT_PROGRESS_LOGGED',
  'REQUIREMENT_ACCEPTED',
  'REQUIREMENT_REWORK_REQUESTED',
  'EVALUATION_SAVED',
  'CHECKLIST_UPDATED',
  'ACCEPTANCE_RECORDED',
  'FEEDBACK_SUBMITTED',
  'CODE_CHANGE_REGISTERED',
  'RELEASE_REGISTERED',
  'PROJECT_CREATED',
  'PROJECT_UPDATED',
  'PROJECT_MEMBER_ADDED',
  'PROJECT_MEMBER_ROLE_CHANGED',
  'PROJECT_MEMBER_REMOVED',
  'EMPLOYEE_CREATED',
  'EMPLOYEE_UPDATED',
  'EMPLOYEE_DISABLED',
  'EMPLOYEE_ENABLED',
  'PLATFORM_ROLES_UPDATED',
  'DEPARTMENT_CREATED',
  'DEPARTMENT_UPDATED',
  'DEPARTMENT_DEACTIVATED',
  'EXTERNAL_ACCOUNT_BOUND',
  'EXTERNAL_ACCOUNT_UNBOUND',
];

function prettyPayload(raw: string): string {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

export default function AuditPage() {
  const { message } = App.useApp();
  const { me, version } = useAuth();
  const isGovernanceAdmin = (me?.platformRoles?.some((r) => r === 'PLATFORM_ADMIN' || r === 'ORG_ADMIN')) ?? false;
  const isPlatformAdmin = me?.platformRoles?.includes('PLATFORM_ADMIN') ?? false;

  const [tab, setTab] = useState('audit');
  const [searchParams, setSearchParams] = useSearchParams();
  const resourceId = Number(searchParams.get('resourceId')) || undefined;

  // 审计日志
  const [logs, setLogs] = useState<AuditLogResponse[]>([]);
  const [logTotal, setLogTotal] = useState(0);
  const [logPage, setLogPage] = useState(0);
  const [logSize, setLogSize] = useState(15);
  const [actionFilter, setActionFilter] = useState<string | undefined>();
  const [resourceFilter, setResourceFilter] = useState(searchParams.get('resourceType') || undefined);
  const [logLoading, setLogLoading] = useState(false);
  const [logError, setLogError] = useState<string | null>(null);

  // Outbox
  const [events, setEvents] = useState<OutboxEventResponse[]>([]);
  const [eventTotal, setEventTotal] = useState(0);
  const [eventPage, setEventPage] = useState(0);
  const [eventSize, setEventSize] = useState(10);
  const [statusFilter, setStatusFilter] = useState<OutboxStatus | undefined>();
  const [eventLoading, setEventLoading] = useState(false);
  const [eventError, setEventError] = useState<string | null>(null);

  const loadLogs = useCallback(async () => {
    if (!isGovernanceAdmin) return;
    setLogLoading(true);
    setLogError(null);
    try {
      const query: AuditQuery = {
        action: actionFilter,
        resourceType: resourceFilter,
        resourceId,
        page: logPage,
        size: logSize,
      };
      const result = await auditApi.search(query);
      setLogs(result.items);
      setLogTotal(result.total);
    } catch (err) {
      setLogError(describeError(err));
    } finally {
      setLogLoading(false);
    }
  }, [isGovernanceAdmin, actionFilter, resourceFilter, resourceId, logPage, logSize]);

  const loadEvents = useCallback(async () => {
    if (!isPlatformAdmin) return;
    setEventLoading(true);
    setEventError(null);
    try {
      const result = await auditApi.outbox({ status: statusFilter, page: eventPage, size: eventSize });
      setEvents(result.items);
      setEventTotal(result.total);
    } catch (err) {
      setEventError(describeError(err));
    } finally {
      setEventLoading(false);
    }
  }, [isPlatformAdmin, statusFilter, eventPage, eventSize]);

  useEffect(() => {
    void loadLogs();
  }, [loadLogs, version]);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents, version]);

  const retryEvent = async (event: OutboxEventResponse) => {
    try {
      await auditApi.retryOutbox(event.id);
      message.success(`事件 #${event.id} 已重置为待投递`);
      await loadEvents();
    } catch (err) {
      message.error(describeError(err));
    }
  };

  const auditTab = !isGovernanceAdmin ? (
    <Alert
      type="warning"
      showIcon
      title="仅平台管理员或组织管理员可查询审计日志"
      description={`当前身份：${me?.name}（${me?.employeeNo}）。可在右上角切换为 ADMIN / ORGADMIN 后查看。`}
    />
  ) : (
    <>
      <div className="toolbar">
        <Select
          allowClear
          showSearch
          placeholder="动作（全部）"
          style={{ width: 260 }}
          value={actionFilter}
          onChange={(value) => {
            setActionFilter(value);
            setLogPage(0);
          }}
          options={ACTION_OPTIONS.map((a) => ({ value: a, label: a }))}
        />
        <Select
          allowClear
          placeholder="资源类型（全部）"
          style={{ width: 170 }}
          value={resourceFilter}
          onChange={(value) => {
            setResourceFilter(value);
            setSearchParams({}, { replace: true });
            setLogPage(0);
          }}
          options={[
            { value: 'REQUIREMENT', label: '需求 REQUIREMENT' },
            { value: 'PROJECT', label: '项目 PROJECT' },
            { value: 'PROJECT_MEMBER', label: '项目成员 PROJECT_MEMBER' },
            { value: 'EMPLOYEE', label: '员工 EMPLOYEE' },
            { value: 'DEPARTMENT', label: '部门 DEPARTMENT' },
          ]}
        />
        {resourceId && (
          <Tag closable onClose={() => {
            setSearchParams({}, { replace: true });
            setLogPage(0);
          }}>
            资源 #{resourceId}
          </Tag>
        )}
        <div className="spacer" />
        <Button icon={<ReloadOutlined />} onClick={() => void loadLogs()} />
      </div>
      {logError && <Alert type="error" showIcon title="加载审计日志失败" description={logError} style={{ marginBottom: 12 }} />}
      <Table<AuditLogResponse>
        rowKey="id"
        size="small"
        loading={logLoading}
        dataSource={logs}
        scroll={{ x: 980 }}
        expandable={{
          rowExpandable: (record) => !!(record.beforeData || record.afterData || record.reason),
          expandedRowRender: (record) => (
            <Descriptions column={1} size="small" bordered style={{ margin: '4px 0 8px' }}>
              {record.reason && <Descriptions.Item label="理由 / 备注">{record.reason}</Descriptions.Item>}
              {record.beforeData && (
                <Descriptions.Item label="变更前">
                  <span className="mono" style={{ whiteSpace: 'pre-wrap' }}>{record.beforeData}</span>
                </Descriptions.Item>
              )}
              {record.afterData && (
                <Descriptions.Item label="变更后">
                  <span className="mono" style={{ whiteSpace: 'pre-wrap' }}>{record.afterData}</span>
                </Descriptions.Item>
              )}
              <Descriptions.Item label="关联项目 ID">{record.projectId ?? '—'}</Descriptions.Item>
            </Descriptions>
          ),
        }}
        pagination={{
          current: logPage + 1,
          pageSize: logSize,
          total: logTotal,
          showSizeChanger: true,
          pageSizeOptions: [10, 15, 30, 50],
          showTotal: (total) => `共 ${total} 条审计记录`,
          onChange: (nextPage, nextSize) => {
            setLogPage(nextSize !== logSize ? 0 : nextPage - 1);
            setLogSize(nextSize);
          },
        }}
        columns={[
          {
            title: '时间',
            dataIndex: 'occurredAt',
            width: 142,
            render: (v: string) => <span className="muted">{formatDateTime(v)}</span>,
          },
          { title: '操作人', dataIndex: 'actorName', width: 96, render: (v: string | null) => v ?? '系统' },
          {
            title: '动作',
            dataIndex: 'action',
            width: 214,
            render: (v: string) => <Tag style={{ fontFamily: 'Consolas, monospace', fontSize: 11 }}>{v}</Tag>,
          },
          {
            title: '资源',
            width: 150,
            render: (_: unknown, record) => (
              <span className="mono">
                {record.resourceType}
                {record.resourceId != null ? `#${record.resourceId}` : ''}
              </span>
            ),
          },
          { title: '摘要', dataIndex: 'summary' },
        ]}
      />
    </>
  );

  const outboxTab = !isPlatformAdmin ? (
    <Alert
      type="warning"
      showIcon
      title="仅平台管理员可查看与重试 Outbox 事件"
      description={`当前身份：${me?.name}（${me?.employeeNo}）。可在右上角切换为 ADMIN 后查看。`}
    />
  ) : (
    <>
      <div className="toolbar">
        <Select
          allowClear
          placeholder="投递状态（全部）"
          style={{ width: 160 }}
          value={statusFilter}
          onChange={(value) => {
            setStatusFilter(value);
            setEventPage(0);
          }}
          options={[
            { value: 'PENDING', label: '待投递 PENDING' },
            { value: 'SENT', label: '已投递 SENT' },
            { value: 'FAILED', label: '投递失败 FAILED' },
          ]}
        />
        <Typography.Text type="secondary" style={{ fontSize: 12 }}>
          Outbox 与业务数据同事务落库，由后台调度器异步投递；失败按退避重试，超过上限标记 FAILED，可人工重试。
        </Typography.Text>
        <div className="spacer" />
        <Button icon={<ReloadOutlined />} onClick={() => void loadEvents()} />
      </div>
      {eventError && <Alert type="error" showIcon title="加载 Outbox 事件失败" description={eventError} style={{ marginBottom: 12 }} />}
      <Table<OutboxEventResponse>
        rowKey="id"
        size="small"
        loading={eventLoading}
        dataSource={events}
        scroll={{ x: 1000 }}
        expandable={{
          expandedRowRender: (record) => (
            <div style={{ padding: '4px 0 8px' }}>
              <div className="muted" style={{ fontSize: 12, marginBottom: 4 }}>
                事件负载 JSON（事件 #{record.id}）
              </div>
              <pre className="pre-block mono" style={{ margin: 0, maxHeight: 220, overflow: 'auto' }}>
                {prettyPayload(record.payload)}
              </pre>
            </div>
          ),
        }}
        pagination={{
          current: eventPage + 1,
          pageSize: eventSize,
          total: eventTotal,
          showSizeChanger: true,
          pageSizeOptions: [10, 20, 50],
          showTotal: (total) => `共 ${total} 条事件`,
          onChange: (nextPage, nextSize) => {
            setEventPage(nextSize !== eventSize ? 0 : nextPage - 1);
            setEventSize(nextSize);
          },
        }}
        columns={[
          { title: 'ID', dataIndex: 'id', width: 64 },
          {
            title: '事件类型',
            dataIndex: 'eventType',
            width: 190,
            render: (v: string) => <span className="mono">{v}</span>,
          },
          {
            title: '聚合',
            width: 150,
            render: (_: unknown, record) => (
              <span className="mono">
                {record.aggregateType}#{record.aggregateId}
              </span>
            ),
          },
          {
            title: '状态',
            dataIndex: 'status',
            width: 96,
            render: (value: OutboxStatus) => <Tag color={OUTBOX_META[value].color}>{OUTBOX_META[value].label}</Tag>,
          },
          { title: '尝试次数', dataIndex: 'attempts', width: 84, align: 'right' },
          {
            title: '下次可投递',
            dataIndex: 'availableAt',
            width: 142,
            render: (v: string) => <span className="muted">{formatDateTime(v)}</span>,
          },
          {
            title: '处理时间',
            dataIndex: 'processedAt',
            width: 142,
            render: (v: string | null) => <span className="muted">{v ? formatDateTime(v) : '—'}</span>,
          },
          {
            title: '最近错误',
            dataIndex: 'lastError',
            width: 180,
            ellipsis: true,
            render: (v: string | null) => v || <span className="muted">—</span>,
          },
          {
            title: '操作',
            width: 84,
            fixed: 'right',
            render: (_: unknown, record) =>
              record.status !== 'PENDING' ? (
                <Popconfirm title={`重试事件 #${record.id}？`} description="事件将重置为待投递并清空尝试次数。" onConfirm={() => void retryEvent(record)}>
                  <Button size="small" type="link">
                    重试
                  </Button>
                </Popconfirm>
              ) : (
                <span className="muted" style={{ fontSize: 12 }}>
                  等待投递
                </span>
              ),
          },
        ]}
      />
    </>
  );

  return (
    <div className="glass-table-card">
      <Tabs
        activeKey={tab}
        onChange={setTab}
        items={[
          { key: 'audit', label: '审计日志', children: auditTab },
          { key: 'outbox', label: 'Outbox 事件', children: outboxTab },
        ]}
      />
    </div>
  );
}
