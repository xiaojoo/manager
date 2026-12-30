import { useCallback, useEffect, useState } from 'react';
import { App, Badge, Button, Empty, Popover, Spin } from 'antd';
import { BellOutlined } from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import { authApi, notificationApi } from '../api/endpoints';
import { describeError } from '../api/http';
import type { AuthMeResponse, NotificationResponse } from '../api/types';
import { useAuth } from '../auth/AuthContext';
import { formatDateTime } from '../ui/meta';

export default function NotificationBell() {
  const { message } = App.useApp();
  const navigate = useNavigate();
  const { version, loginEmployeeNo } = useAuth();
  const notifyUser = loginEmployeeNo ?? undefined;
  const [loginMe, setLoginMe] = useState<AuthMeResponse | null>(null);
  const [count, setCount] = useState(0);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<NotificationResponse[]>([]);

  useEffect(() => {
    if (!notifyUser) return;
    authApi.me(notifyUser).then(setLoginMe).catch(() => setLoginMe(null));
  }, [notifyUser]);

  const refreshCount = useCallback(async () => {
    try {
      const result = await notificationApi.unreadCount(notifyUser);
      setCount(result.count);
    } catch {
      // 忽略轮询失败，避免打断当前操作
    }
  }, [notifyUser]);

  const loadList = useCallback(async () => {
    setLoading(true);
    try {
      // 拉取全部未读，保证列表中的未读条数与顶部徽标数字一致；再补最近若干条已读
      const unreadItems: NotificationResponse[] = [];
      let page = 0;
      let total = 0;
      for (;;) {
        const result = await notificationApi.list({ unreadOnly: true, page, size: 100 }, notifyUser);
        unreadItems.push(...result.items);
        total = result.total;
        if (result.items.length < 100 || unreadItems.length >= total || page >= 19) break;
        page += 1;
      }
      const recent = await notificationApi.list({ page: 0, size: 8 }, notifyUser);
      const readRecent = recent.items.filter((item) => !!item.readAt);
      setItems([...unreadItems, ...readRecent]);
    } catch (err) {
      message.error(describeError(err));
    } finally {
      setLoading(false);
    }
  }, [message, notifyUser]);

  useEffect(() => {
    void refreshCount();
    const timer = window.setInterval(refreshCount, 20000);
    return () => window.clearInterval(timer);
  }, [refreshCount, version]);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void loadList();
  };

  const handleClick = async (item: NotificationResponse) => {
    try {
      if (!item.readAt) {
        await notificationApi.markRead(item.id, notifyUser);
        void refreshCount();
      }
      setOpen(false);
      if (item.link) {
        const target = item.link.startsWith('/requirements/')
          ? `/requirements?open=${item.link.split('/').pop()}`
          : item.link;
        navigate(target);
      }
    } catch (err) {
      message.error(describeError(err));
    }
  };

  const handleReadAll = async () => {
    try {
      await notificationApi.markAllRead(notifyUser);
      message.success('已将全部通知标为已读');
      void refreshCount();
      void loadList();
    } catch (err) {
      message.error(describeError(err));
    }
  };

  const content = (
    <div className="notif-list">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <span style={{ fontWeight: 700 }}>
          登录账号：{loginMe?.name ?? loginEmployeeNo ?? '—'}
          {loginEmployeeNo ? `（${loginEmployeeNo}）` : ''} 的通知
        </span>
        <Button type="link" size="small" onClick={handleReadAll} disabled={count === 0}>
          全部标为已读
        </Button>
      </div>
      {loading ? (
        <div style={{ padding: 24, textAlign: 'center' }}>
          <Spin size="small" />
        </div>
      ) : items.length === 0 ? (
        <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description="暂无通知" />
      ) : (
        items.map((item) => (
          <div key={item.id} className="notif-item" onClick={() => void handleClick(item)}>
            <div className="t">
              {!item.readAt && <span className="unread-dot" />}
              <span>{item.title}</span>
            </div>
            {item.body && <div className="b">{item.body}</div>}
            <div className="m">{formatDateTime(item.createdAt)}</div>
          </div>
        ))
      )}
    </div>
  );

  return (
    <Popover content={content} trigger="click" placement="bottomRight" open={open} onOpenChange={onOpenChange}>
      <Badge count={count} size="small" overflowCount={99}>
        <Button shape="circle" icon={<BellOutlined />} aria-label="通知" />
      </Badge>
    </Popover>
  );
}