import { useState } from 'react';
import { Alert, App, Form, Input, Modal, Select } from 'antd';
import { topologyApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type { CodeChangePayload, CodeFileNode, WorkflowTaskNode } from '../api/types';

interface Props {
  kind: 'code' | 'release';
  task: WorkflowTaskNode;
  onClose: () => void;
  onSaved: () => void;
}

interface Values {
  commitSha: string;
  branchName: string;
  title: string;
  status: CodeChangePayload['status'];
  diff: string;
  patch?: string;
  releaseTag: string;
  environment: string;
  codeChangeId?: number;
  time?: string;
  notes?: string;
}

/** 接受 git show --numstat 的文本文件统计，保留路径内的空格。 */
function parseFiles(diff: string): CodeFileNode[] {
  const paths = new Set<string>();
  return diff.trim().split(/\r?\n/).map((line, index) => {
    const match = line.trim().match(/^(\d+)\s+(\d+)\s+(.+)$/);
    if (!match) throw new Error(`第 ${index + 1} 行应包含新增行数、删除行数和文件路径`);
    const [, added, removed, path] = match;
    if (paths.has(path)) throw new Error(`第 ${index + 1} 行的文件路径重复`);
    paths.add(path);
    return { path, insertedLines: Number(added), deletedLines: Number(removed) };
  });
}

export default function DeliveryForm({ kind, task, onClose, onSaved }: Props) {
  const { message } = App.useApp();
  const [form] = Form.useForm<Values>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const code = kind === 'code';

  async function save(values: Values) {
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      const time = values.time ? new Date(values.time).toISOString() : undefined;
      if (code) {
        await topologyApi.registerChange(task.id, {
          commitSha: values.commitSha.trim(),
          branchName: values.branchName.trim(),
          title: values.title.trim(),
          status: values.status,
          summary: values.notes?.trim() || null,
          occurredAt: time,
          files: parseFiles(values.diff),
          patch: values.patch?.trim() ? values.patch : undefined,
        });
      } else {
        await topologyApi.registerRelease(task.id, {
          releaseTag: values.releaseTag.trim(),
          environment: values.environment.trim(),
          codeChangeId: values.codeChangeId ?? null,
          releasedAt: time,
          notes: values.notes?.trim() || null,
        });
      }
      message.success(code ? '已登记代码变更' : '已登记发布');
      onSaved();
    } catch (err) {
      setError(describeError(err));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open title={code ? '登记代码变更' : '登记发布'} okText="保存" cancelText="取消"
      onOk={form.submit} onCancel={onClose} confirmLoading={saving}
      closable={!saving} cancelButtonProps={{ disabled: saving }}>
      <Form form={form} layout="vertical" onFinish={save} disabled={saving} initialValues={{ status: 'REVIEW' }}>
        <p>{task.projectName} · {task.title}</p>
        {code ? (
          <>
            <Form.Item name="title" label="提交标题" rules={[{ required: true, whitespace: true }]}>
              <Input maxLength={200} />
            </Form.Item>
            <Form.Item name="commitSha" label="提交哈希" rules={[
              { required: true, pattern: /^[a-fA-F0-9]{7,64}$/, message: '请输入 7 至 64 位十六进制提交哈希' },
            ]}>
              <Input maxLength={64} />
            </Form.Item>
            <Form.Item name="branchName" label="分支" rules={[{ required: true, whitespace: true }]}>
              <Input maxLength={160} />
            </Form.Item>
            <Form.Item name="status" label="提交状态" rules={[{ required: true }]}>
              <Select options={[
                { value: 'IN_PROGRESS', label: '进行中' }, { value: 'REVIEW', label: '评审中' },
                { value: 'READY', label: '待合并' }, { value: 'MERGED', label: '已合并' },
              ]} />
            </Form.Item>
            <Form.Item name="diff" label="文件变更" extra="可粘贴 git show --format= --numstat 的文本文件统计，最多 500 行。"
              rules={[{ required: true, whitespace: true, message: '请填写变更文件' }]}>
              <Input.TextArea rows={3} placeholder="每行填写新增行数、删除行数和文件路径，使用空格或制表符分隔" />
            </Form.Item>
            <Form.Item name="patch" label="代码差异" extra="可选。粘贴同一提交的 git show --format= --patch --no-color 输出。"
              rules={[{ max: 262144, message: '代码差异最多 262144 个字符' }]}>
              <Input.TextArea className="mono" rows={3} spellCheck={false} placeholder="diff --git a/… b/…" />
            </Form.Item>
          </>
        ) : (
          <>
            <Form.Item name="releaseTag" label="发布版本" rules={[{ required: true, whitespace: true }]}>
              <Input maxLength={100} />
            </Form.Item>
            <Form.Item name="environment" label="发布环境" rules={[{ required: true, whitespace: true }]}>
              <Input maxLength={80} />
            </Form.Item>
            {task.codeChanges.length > 0 && (
              <Form.Item name="codeChangeId" label="关联提交">
                <Select allowClear options={task.codeChanges.map((change) => ({
                  value: change.id, label: `${change.commitSha} · ${change.title}`,
                }))} />
              </Form.Item>
            )}
          </>
        )}
        <Form.Item name="time" label={code ? '提交时间' : '发布时间'} extra="留空使用当前时间。">
          <Input type="datetime-local" />
        </Form.Item>
        <Form.Item name="notes" label={code ? '变更摘要' : '发布说明'}>
          <Input.TextArea rows={2} maxLength={1000} />
        </Form.Item>
        {error && <Alert type="error" title={error} showIcon />}
      </Form>
    </Modal>
  );
}
