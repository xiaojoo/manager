import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { App as AntdApp, ConfigProvider, theme as antdTheme } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import dayjs from 'dayjs';
import 'dayjs/locale/zh-cn';
import App from './App';
import AppTooltip from './components/AppTooltip';
import { AuthProvider } from './auth/AuthContext';
import { ThemeProvider, useTheme } from './theme/ThemeContext';
import './styles/global.css';

dayjs.locale('zh-cn');

const BASE_TOKENS = {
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
};

function ThemedRoot() {
  const { theme } = useTheme();
  const dark = theme === 'dark';

  return (
    <ConfigProvider
      locale={zhCN}
      theme={{
        algorithm: dark ? antdTheme.darkAlgorithm : antdTheme.defaultAlgorithm,
        token: {
          ...BASE_TOKENS,
          ...(dark
            ? {
                colorBgBase: '#0b1422',
                colorBgLayout: '#0b1422',
                colorBgContainer: '#111e31',
                colorBgElevated: '#15243a',
                colorBgSpotlight: '#1d304a',
                colorFillAlter: 'rgba(255, 255, 255, 0.04)',
                colorBorder: 'rgba(255, 255, 255, 0.14)',
                colorBorderSecondary: 'rgba(255, 255, 255, 0.08)',
                colorText: '#e8f0fb',
                colorTextSecondary: '#a9bbd0',
                colorTextTertiary: '#7b91aa',
                colorTextQuaternary: '#5f748c',
              }
            : {}),
        },
        components: {
          Layout: { headerBg: 'transparent', bodyBg: 'transparent', siderBg: 'transparent' },
          Card: { headerBg: 'transparent' },
          Table: {
            headerBg: dark ? 'rgba(18, 30, 47, 0.85)' : 'rgba(246, 249, 252, 0.9)',
            ...(dark
              ? {
                  headerColor: '#9bb0c7',
                  borderColor: 'rgba(255, 255, 255, 0.08)',
                  rowHoverBg: 'rgba(255, 255, 255, 0.045)',
                }
              : {}),
          },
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
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <ThemedRoot />
    </ThemeProvider>
  </StrictMode>,
);