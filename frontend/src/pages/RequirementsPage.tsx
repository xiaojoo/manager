import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  App,
  Button,
  DatePicker,
  Form,
  Input,
  Modal,
  Segmented,
  Select,
  Space,
  Switch,
  Table,
  Tag,
  Typography,
} from 'antd';
import { PlusOutlined, ReloadOutlined, SearchOutlined } from '@ant-design/icons';
import { useSearchParams } from 'react-router-dom';
import dayjs, { type Dayjs } from 'dayjs';
import { attachmentApi, projectApi, requirementApi, type RequirementQuery } from '../api/endpoints';
import { describeError } from '../api/http';
import type {
  ProjectMemberResponse,
  ProjectResponse,
  RequirementPriority,
  RequirementStatus,
  RequirementSummaryResponse,
} from '../api/types';
import { useAuth } from '../auth/AuthContext';
import RequirementDetailDrawer from './RequirementDetailDrawer';
import AttachmentPicker from '../components/AttachmentPicker';
import { PriorityTag, StatusTag, TypeTag, formatDateTime } from '../ui/meta';

const { TextArea } = Input;

const STATUS_OPTIONS: RequirementStatus[] = [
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
const STATUS_LABELS: Record<RequirementStatus, string> = {
  DRAFT: '草稿',
  SUBMITTED: '已提交',
  TRIAGE: '待分诊',
  OPEN: '待领取',
  IN_PROGRESS: '进行中',
  ON_HOLD: '已挂起',
  REWORK: '返工中',
  IN_REVIEW: '待验收',
  DONE: '已完成',
  REJECTED: '已拒绝',
  CANCELLED: '已取消',
};

interface Filters {
  projectId?: number;
  statuses?: RequirementStatus[];
  priority?: RequirementPriority;
  keyword?: string;
  overdue?: boolean;
  unassigned?: boolean;
  sort: string;
}

export default function RequirementsPage() {
  const { message } = App.useApp();
  const { me, devUsers, viewEmployeeNo, version } = useAuth();
  const viewUserOption = devUsers.find((u) => u.employeeNo === (viewEmployeeNo ?? me?.employeeNo));
  const viewUserId = viewUserOption?.id ?? me?.employeeId;
  const [searchParams, setSearchParams] = useSearchParams();
  const [projects, setProjects] = useState<ProjectResponse[]>([]);
  const [filters, setFilters] = useState<Filters>({
    projectId: searchParams.get('projectId') ? Number(searchParams.get('projectId')) : undefined,
    sort: 'createdAt,desc',
  });
  const [keywordInput, setKeywordInput] = useState('');
  const [roleScope, setRoleScope] = useState<'ALL' | 'REQUESTER' | 'ASSIGNEE'>('ALL');
  const [page, setPage] = useState(0);
  const [size, setSize] = useState(10);
  const [data, setData] = useState<{ items: RequirementSummaryResponse[]; total: number; totalPages: number }>({
    items: [],
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<number | null>(
    searchParams.get('open') ? Number(searchParams.get('open')) : null,
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [createFiles, setCreateFiles] = useState<File[]>([]);
  const [createMembers, setCreateMembers] = useState<ProjectMemberResponse[]>([]);
  const [loadingMembers, setLoadingMembers] = useState(false);
  const [createForm] = Form.useForm();
  const createProjectId = Form.useWatch('projectId', createForm);

  const loadProjects = useCallback(async () => {
    try {
      setProjects(await projectApi.list());
    } catch (err) {
      message.error(describeError(err));
    }
  }, [message]);

  const loadList = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const query: RequirementQuery = {
        projectId: filters.projectId,
        statuses: filters.statuses && filters.statuses.length > 0 ? filters.statuses : undefined,
        priority: filters.priority,
        requesterId: roleScope === 'REQUESTER' ? viewUserId : undefined,
        assigneeId: roleScope === 'ASSIGNEE' ? viewUserId : undefined,
        keyword: filters.keyword,
        overdue: filters.overdue ? true : undefined,
        unassigned: filters.unassigned ? true : undefined,
        page,
        size,
        sort: filters.sort,
      };
      const result = await requirementApi.search(query);
      setData({ items: result.items, total: result.total, totalPages: result.totalPages });
    } catch (err) {
      setError(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [filters, page, size, roleScope, viewUserId]);

  useEffect(() => {
    void loadProjects();
  }, [loadProjects, version]);

  useEffect(() => {
    void loadList();
  }, [loadList, version]);

  // 新建需求时，所选项目变化则加载项目成员作为业务负责人候选
  useEffect(() => {
    if (!createOpen || !createProjectId) {
      setCreateMembers([]);
      return;
    }
    let cancelled = false;
    setLoadingMembers(true);
    projectApi
      .get(Number(createProjectId))
      .then((detail) => {
        if (!cancelled) setCreateMembers(detail.members.filter((m) => m.active));
      })
      .catch(() => {
        if (!cancelled) setCreateMembers([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingMembers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [createOpen, createProjectId]);

  const updateFilter = (patch: Partial<Filters>) => {
    setFilters((prev) => ({ ...prev, ...patch }));
    setPage(0);
  };

  const closeDetail = () => {
    setDetailId(null);
    if (searchParams.get('open')) {
      const next = new URLSearchParams(searchParams);
      next.delete('open');
      setSearchParams(next, { replace: true });
    }
  };

  // 点击通知导航到 /requirements?open=id 时，页面可能已挂载在当前路由，需同步打开对应需求详情
  const openParam = searchParams.get('open');
  useEffect(() => {
    if (!openParam) return;
    const nextId = Number(openParam);
    if (Number.isFinite(nextId) && nextId > 0) {
      setDetailId(nextId);
    }
  }, [openParam]);

  const openCreate = () => {
    setCreateOpen(true);
  };

  // 弹窗打开、表单挂载后回填默认值（Modal 关闭时会卸载 Form）
  useEffect(() => {
    if (!createOpen) return;
    createForm.resetFields();
    setCreateFiles([]);
    createForm.setFieldsValue({
      projectId: filters.projectId ?? projects[0]?.id,
      requirementType: 'FEATURE',
      priority: 'MEDIUM',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createOpen]);

  const submitCreate = async () => {
    try {
      const values = await createForm.validateFields();
      setCreating(true);
      const attachmentIds: number[] = [];
      for (const file of createFiles) {
        const uploaded = await attachmentApi.upload(file, 'REQUIREMENT');
        attachmentIds.push(uploaded.id);
      }
      const created = await requirementApi.create({
        projectId: values.projectId,
        title: values.title,
        description: values.description,
        requirementType: values.requirementType,
        priority: values.priority,
        businessOwnerId: values.businessOwnerId ?? null,
        dueDate: values.dueDate ? (values.dueDate as Dayjs).format('YYYY-MM-DD') : null,
        acceptanceCriteria: values.acceptanceCriteria,
        parentRequirementId: values.parentRequirementId ?? null,
        attachmentIds,
      });
      message.success('需求草稿已创建');
      setCreateOpen(false);
      await loadList();
      setDetailId(created.id);
    } catch (err) {
      if (err && typeof err === 'object' && 'errorFields' in err) return;
      message.error(describeError(err));
    } finally {
      setCreating(false);
    }
  };

  const statusOptions = useMemo(
    () => STATUS_OPTIONS.map((status) => ({ value: status, label: STATUS_LABELS[status] })),
    [],
  );

  return (
    <div className="stack">
      <div className="glass-table-card">
        <div className="req-scope-row">
          <Segmented
            className="req-filter-scope"
            value={roleScope}
            onChange={(value) => {
              setRoleScope(value as 'ALL' | 'REQUESTER' | 'ASSIGNEE');
              setPage(0);
            }}
            options={[
              { value: 'ALL', label: '全部需求' },
              { value: 'REQUESTER', label: '我提出的' },
              { value: 'ASSIGNEE', label: '我开发的' },
            ]}
          />
          <span className="muted" style={{ fontSize: 12 }}>
            当前查看：{viewUserOption ? `${viewUserOption.name}（${viewUserOption.employeeNo}）` : (viewEmployeeNo ?? '—')} · 登录账号：{me?.name ?? '—'} · 全部需求范围为查看身份所属项目组
          </span>
        </div>
        <div className="toolbar req-toolbar" style={{ gap: 8 }}>
          <div className="req-filter-group">
            <Select
              allowClear
              className="req-filter-project"
              placeholder="全部项目"
              value={filters.projectId}
              onChange={(value) => updateFilter({ projectId: value })}
              options={projects.map((p) => ({ value: p.id, label: `${p.name}（${p.code}）` }))}
            />
            <Select
              mode="multiple"
              allowClear
              maxTagCount="responsive"
              className="req-filter-status"
              placeholder="状态（可多选）"
              value={filters.statuses}
              onChange={(value) => updateFilter({ statuses: value })}
              options={statusOptions}
            />
            <Select
              allowClear
              className="req-filter-priority"
              placeholder="优先级"
              value={filters.priority}
              onChange={(value) => updateFilter({ priority: value })}
              options={[
                { value: 'URGENT', label: '紧急' },
                { value: 'HIGH', label: '高' },
                { value: 'MEDIUM', label: '中' },
                { value: 'LOW', label: '低' },
              ]}
            />
            <Input
              allowClear
              prefix={<SearchOutlined />}
              className="req-filter-search"
              placeholder="搜索标题 / 描述 / 验收标准"
              value={keywordInput}
              onChange={(e) => setKeywordInput(e.target.value)}
              onPressEnter={() => updateFilter({ keyword: keywordInput.trim() || undefined })}
              onBlur={() => {
                if ((keywordInput.trim() || undefined) !== filters.keyword) {
                  updateFilter({ keyword: keywordInput.trim() || undefined });
                }
              }}
            />
            <div className="req-filter-switches">
              <span>
                <Switch size="small" checked={!!filters.overdue} onChange={(checked) => updateFilter({ overdue: checked || undefined })} />
                仅逾期
              </span>
              <span>
                <Switch size="small" checked={!!filters.unassigned} onChange={(checked) => updateFilter({ unassigned: checked || undefined })} />
                仅待领取
              </span>
            </div>
          </div>
          <div className="req-actions">
            <Select
              style={{ width: 164 }}
              value={filters.sort}
              onChange={(value) => updateFilter({ sort: value })}
              options={[
                { value: 'createdAt,desc', label: '最新创建' },
                { value: 'createdAt,asc', label: '最早创建' },
                { value: 'dueDate,asc', label: '截止日期近→远' },
                { value: 'updatedAt,desc', label: '最近更新' },
              ]}
            />
            <Button icon={<ReloadOutlined />} onClick={() => void loadList()} />
            <Button type="primary" icon={<PlusOutlined />} onClick={openCreate} disabled={projects.length === 0}>
              新建需求
            </Button>
          </div>
        </div>

        {error && <Alert type="error" showIcon title="加载需求列表失败" description={error} style={{ marginBottom: 12 }} />}

        <Table<RequirementSummaryResponse>
          rowKey="id"
          size="middle"
          loading={loading}
          dataSource={data.items}
          locale={{
            emptyText:
              viewUserOption && viewUserOption.employeeNo !== me?.employeeNo
                ? '当前查看身份与登录账号不在共同项目组，无法查看对方需求'
                : '暂无需求',
          }}
          scroll={{ x: 1080 }}
          pagination={{
            current: page + 1,
            pageSize: size,
            total: data.total,
            showSizeChanger: true,
            pageSizeOptions: [10, 20, 50],
            showTotal: (total) => `共 ${total} 条需求`,
            onChange: (nextPage, nextSize) => {
              setPage(nextSize !== size ? 0 : nextPage - 1);
              setSize(nextSize);
            },
          }}
          columns={[
            { title: 'ID', dataIndex: 'id', width: 62 },
            {
              title: '需求标题',
              dataIndex: 'title',
              render: (_: unknown, record) => (
                <div>
                  <a className="clickable" onClick={() => setDetailId(record.id)}>
                    {record.title}
                  </a>
                  <div style={{ marginTop: 4, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                    <TypeTag type={record.requirementType} />
                    <PriorityTag priority={record.priority} />
                    {record.requesterId === viewUserId && <Tag color="blue">我提出的</Tag>}
                    {record.assigneeId === viewUserId && <Tag color="green">我开发的</Tag>}
                    {record.overdue && <Tag color="red">逾期</Tag>}
                  </div>
                </div>
              ),
            },
            {
              title: '项目',
              dataIndex: 'projectName',
              width: 150,
              render: (_: unknown, record) => (
                <div>
                  <div>{record.projectName}</div>
                  <div className="muted mono">{record.projectCode}</div>
                </div>
              ),
            },
            {
              title: '状态',
              dataIndex: 'status',
              width: 92,
              render: (value: RequirementStatus) => <StatusTag status={value} />,
            },
            {
              title: '项目组',
              dataIndex: 'projectGroupName',
              width: 120,
              render: (value: string | null) => value || <span className="muted">—</span>,
            },
            {
              title: '执行人',
              dataIndex: 'assigneeName',
              width: 90,
              render: (value: string | null) => value ?? <span className="muted">待领取</span>,
            },
            { title: '提出人', dataIndex: 'requesterName', width: 86 },
            {
              title: '截止日期',
              dataIndex: 'dueDate',
              width: 104,
              render: (value: string | null, record) =>
                value ? (
                  <span style={{ color: record.overdue ? '#c43d3d' : undefined, fontWeight: record.overdue ? 600 : 400 }}>{value}</span>
                ) : (
                  <span className="muted">—</span>
                ),
            },
            {
              title: '工时',
              dataIndex: 'spentHours',
              width: 70,
              align: 'right',
              render: (value: number) => `${Number(value ?? 0)}h`,
            },
            {
              title: '最近更新',
              dataIndex: 'updatedAt',
              width: 132,
              render: (value: string) => <span className="muted">{formatDateTime(value)}</span>,
            },
          ]}
        />
      </div>

      <RequirementDetailDrawer
        open={detailId !== null}
        requirementId={detailId}
        onClose={closeDetail}
        onChanged={() => void loadList()}
      />

      <Modal
        open={createOpen}
        title="新建需求"
        onCancel={() => setCreateOpen(false)}
        onOk={() => void submitCreate()}
        okText="创建草稿"
        cancelText="取消"
        confirmLoading={creating}
        centered
        width={640}
        destroyOnHidden
      >
        <Form form={createForm} layout="vertical" style={{ marginTop: 8 }}>
          <Form.Item name="projectId" label="所属项目" rules={[{ required: true, message: '请选择所属项目' }]}>
            <Select
              placeholder="选择你是成员的项目"
              options={projects.map((p) => ({ value: p.id, label: `${p.name}（${p.code}）` }))}
            />
          </Form.Item>
          <Form.Item name="title" label="需求标题" rules={[{ required: true, message: '请输入需求标题' }]}>
            <Input maxLength={160} showCount placeholder="一句话说清楚要解决什么问题" />
          </Form.Item>
          <Form.Item name="parentRequirementId" label="上级任务（可选）">
            <Select
              allowClear
              showSearch
              optionFilterProp="label"
              placeholder={createProjectId ? '不选则为顶层任务；选择后作为该主任务的下级任务' : '请先选择项目'}
              options={data.items
                .filter((item) => item.projectId === createProjectId)
                .map((item) => ({ value: item.id, label: `#${item.id} ${item.title}` }))}
            />
          </Form.Item>
          <Form.Item name="description" label="需求描述">
            <TextArea rows={3} maxLength={4000} placeholder="背景、目标与范围" />
          </Form.Item>
          <Space size={16} style={{ display: 'flex' }}>
            <Form.Item name="requirementType" label="需求类型" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select
                options={[
                  { value: 'FEATURE', label: '功能' },
                  { value: 'ENHANCEMENT', label: '优化' },
                  { value: 'DEFECT', label: '缺陷' },
                ]}
              />
            </Form.Item>
            <Form.Item name="priority" label="优先级" rules={[{ required: true }]} style={{ flex: 1 }}>
              <Select
                options={[
                  { value: 'URGENT', label: '紧急' },
                  { value: 'HIGH', label: '高' },
                  { value: 'MEDIUM', label: '中' },
                  { value: 'LOW', label: '低' },
                ]}
              />
            </Form.Item>
          </Space>
          <Space size={16} style={{ display: 'flex' }}>
            <Form.Item name="businessOwnerId" label="业务负责人" style={{ flex: 1 }}>
              <Select
                allowClear
                loading={loadingMembers}
                placeholder={createProjectId ? '可选，需为项目成员' : '请先选择项目'}
                options={createMembers.map((m) => ({ value: m.employeeId, label: `${m.name}（${m.employeeNo}）` }))}
              />
            </Form.Item>
            <Form.Item name="dueDate" label="期望完成日期" style={{ flex: 1 }}>
              <DatePicker style={{ width: '100%' }} disabledDate={(current) => current && current < dayjs().startOf('day')} />
            </Form.Item>
          </Space>
          <Form.Item name="acceptanceCriteria" label="验收标准">
            <TextArea rows={3} maxLength={4000} placeholder="满足哪些条件才算完成" />
          </Form.Item>
          <Form.Item label="附件（图片、文档）" style={{ marginBottom: 12 }}>
            <AttachmentPicker files={createFiles} onChange={setCreateFiles} disabled={creating} />
          </Form.Item>
          <Typography.Text type="secondary" style={{ fontSize: 12 }}>
            创建后为草稿状态，可继续编辑并提交分诊。
          </Typography.Text>
        </Form>
      </Modal>
    </div>
  );
}