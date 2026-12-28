import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App as AntdApp, ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import App from './App';
import AppTooltip from './components/AppTooltip';
import { AuthProvider } from './auth/AuthContext';
import './styles/global.css';

dayjs.locale('zh-cn');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ConfigProvider
      locale={zhCN}
      theme={{
        token: {
          colorPrimary: '#2f6fed',
          colorInfo: '#2f6fed',
          colorSuccess: '#22c07a',
          colorWarning: '#f5a13d',
          colorError: '#e05555',
          borderRadius: 7,
          borderRadiusLG: 10,
          borderRadiusSM: 4,
          borderRadiusXS: 2,
          fontFamily:
            "'Inter', 'SF Pro Text', -apple-system, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif",
        },
        components: {
          Layout: { headerBg: 'transparent', bodyBg: 'transparent', siderBg: 'transparent' },
          Card: { headerBg: 'transparent' },
          Table: { headerBg: 'rgba(246, 249, 252, 0.9)' },
          Tabs: { horizontalMargin: '0 0 12px 0' },
        },
      }}
    >
      <AntdApp>
        <BrowserRouter>
          <AuthProvider>
            <App />
            <AppTooltip />
          </AuthProvider>
        </BrowserRouter>
      </AntdApp>
    </ConfigProvider>
  </StrictMode>,
);