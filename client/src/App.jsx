import React, { useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate, Link } from 'react-router-dom';
import { Layout, Menu, Breadcrumb, Typography, Button, Space, Avatar, Badge } from 'antd';
import {
  DashboardOutlined,
  TableOutlined,
  ProjectOutlined,
  MenuUnfoldOutlined,
  MenuFoldOutlined,
  ThunderboltFilled,
  BellOutlined,
  UserOutlined,
} from '@ant-design/icons';
import Dashboard from './components/Dashboard';
import JobsTable from './components/JobsTable';
import KanbanBoard from './components/KanbanBoard';

const { Header, Sider, Content, Footer } = Layout;
const { Text } = Typography;

const App = () => {
  const [collapsed, setCollapsed] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Determine active menu item based on current URL path
  const currentPath = location.pathname;
  let selectedKey = '/dashboard';
  if (currentPath.startsWith('/applications')) {
    selectedKey = '/applications';
  } else if (currentPath.startsWith('/kanban')) {
    selectedKey = '/kanban';
  }

  // Breadcrumb label mapper
  const getBreadcrumbTitle = () => {
    switch (selectedKey) {
      case '/applications':
        return 'Applications Table';
      case '/kanban':
        return 'Kanban Board';
      case '/dashboard':
      default:
        return 'Dashboard Overview';
    }
  };

  const menuItems = [
    {
      key: '/dashboard',
      icon: <DashboardOutlined style={{ fontSize: 16 }} />,
      label: 'Dashboard',
    },
    {
      key: '/applications',
      icon: <TableOutlined style={{ fontSize: 16 }} />,
      label: 'Applications',
    },
    {
      key: '/kanban',
      icon: <ProjectOutlined style={{ fontSize: 16 }} />,
      label: 'Kanban Board',
    },
  ];

  return (
    <Layout className="app-layout">
      {/* Collapsible Dark Sider */}
      <Sider
        collapsible
        collapsed={collapsed}
        onCollapse={(value) => setCollapsed(value)}
        theme="dark"
        width={240}
        className="app-sider"
        breakpoint="lg"
      >
        <div className="sider-logo">
          <ThunderboltFilled className="logo-icon" />
          {!collapsed && <span className="logo-text">JobTrack</span>}
        </div>
        <Menu
          theme="dark"
          mode="inline"
          selectedKeys={[selectedKey]}
          items={menuItems}
          onClick={({ key }) => navigate(key)}
          style={{ marginTop: 8 }}
        />
      </Sider>

      {/* Main Layout Area */}
      <Layout>
        {/* Header with Title and Breadcrumb */}
        <Header className="app-header">
          <div className="header-left">
            <Button
              type="text"
              icon={collapsed ? <MenuUnfoldOutlined /> : <MenuFoldOutlined />}
              onClick={() => setCollapsed(!collapsed)}
              style={{ fontSize: 16, width: 40, height: 40 }}
            />
            <div className="header-title-section">
              <span className="header-title">JobTrack</span>
              <Breadcrumb
                className="header-breadcrumb"
                items={[
                  { title: <Link to="/dashboard">Home</Link> },
                  { title: getBreadcrumbTitle() },
                ]}
              />
            </div>
          </div>

          <div className="header-right">
            <Space size={16}>
              <Badge dot status="processing">
                <Button
                  type="text"
                  shape="circle"
                  icon={<BellOutlined style={{ fontSize: 16, color: '#595959' }} />}
                />
              </Badge>
              <Space size={8}>
                <Avatar
                  style={{ backgroundColor: '#1677ff' }}
                  icon={<UserOutlined />}
                />
                <Text strong style={{ fontSize: 13, display: 'none', md: 'inline' }}>
                  Candidate
                </Text>
              </Space>
            </Space>
          </div>
        </Header>

        {/* Dynamic Route Content */}
        <Content className="app-content">
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/applications" element={<JobsTable />} />
            <Route path="/kanban" element={<KanbanBoard />} />
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
        </Content>

        {/* Global Footer */}
        <Footer style={{ textAlign: 'center', color: '#8c8c8c', padding: '16px 24px' }}>
          JobTrack © {new Date().getFullYear()} — Full-Stack Job Application Tracker
        </Footer>
      </Layout>
    </Layout>
  );
};

export default App;
