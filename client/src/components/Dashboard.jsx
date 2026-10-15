import React, { useEffect, useState } from 'react';
import {
  Row,
  Col,
  Card,
  Statistic,
  List,
  Tag,
  Typography,
  Button,
  Spin,
  Empty,
  Space,
} from 'antd';
import {
  CarryOutOutlined,
  SendOutlined,
  ClockCircleOutlined,
  TrophyOutlined,
  CloseCircleOutlined,
  PlusOutlined,
  ReloadOutlined,
  ArrowRightOutlined,
  EnvironmentOutlined,
  CalendarOutlined,
} from '@ant-design/icons';
import { useNavigate } from 'react-router-dom';
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  Legend,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts';
import {
  getStats,
  STATUS_COLORS,
  STATUS_HEX_COLORS,
} from '../api/jobs';
import JobFormModal from './JobFormModal';

const { Title, Text } = Typography;

const Dashboard = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    totalJobs: 0,
    applied: 0,
    inProgress: 0,
    offers: 0,
    rejected: 0,
    toApply: 0,
    withdrawn: 0,
    statusDistribution: [],
    jobsByCity: [],
    recentActivity: [],
  });
  const [isModalOpen, setIsModalOpen] = useState(false);

  const fetchDashboardStats = async () => {
    try {
      setLoading(true);
      const data = await getStats();
      setStats(data);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const handleModalSuccess = () => {
    setIsModalOpen(false);
    fetchDashboardStats();
  };

  return (
    <div className="dashboard-container">
      {/* Page Header */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0 }}>
            Dashboard Overview
          </Title>
          <Text type="secondary">
            Track your job hunt progress, applications pipeline, and key statistics
          </Text>
        </div>
        <Space>
          <Button
            icon={<ReloadOutlined />}
            onClick={fetchDashboardStats}
            loading={loading}
          >
            Refresh
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => setIsModalOpen(true)}
          >
            Add Application
          </Button>
        </Space>
      </div>

      {loading ? (
        <div style={{ textAlign: 'center', padding: '100px 0' }}>
          <Spin size="large" tip="Loading dashboard metrics..." />
        </div>
      ) : (
        <>
          {/* Key Metric Statistic Cards */}
          <Row gutter={[16, 16]}>
            <Col xs={24} sm={12} md={8} lg={4} xl={4}>
              <Card className="stat-card stat-card-total" bordered={false}>
                <Statistic
                  title="Total Tracked"
                  value={stats.totalJobs}
                  valueStyle={{ color: '#1677ff', fontWeight: 700 }}
                />
                <div
                  className="stat-icon-wrapper"
                  style={{ background: '#e6f4ff', color: '#1677ff' }}
                >
                  <CarryOutOutlined />
                </div>
              </Card>
            </Col>

            <Col xs={24} sm={12} md={8} lg={5} xl={5}>
              <Card className="stat-card stat-card-applied" bordered={false}>
                <Statistic
                  title="Applied"
                  value={stats.applied}
                  valueStyle={{ color: '#0958d9', fontWeight: 700 }}
                />
                <div
                  className="stat-icon-wrapper"
                  style={{ background: '#e6f4ff', color: '#0958d9' }}
                >
                  <SendOutlined />
                </div>
              </Card>
            </Col>

            <Col xs={24} sm={12} md={8} lg={5} xl={5}>
              <Card className="stat-card stat-card-progress" bordered={false}>
                <Statistic
                  title="In Progress"
                  value={stats.inProgress}
                  valueStyle={{ color: '#fa8c16', fontWeight: 700 }}
                />
                <div
                  className="stat-icon-wrapper"
                  style={{ background: '#fff7e6', color: '#fa8c16' }}
                >
                  <ClockCircleOutlined />
                </div>
              </Card>
            </Col>

            <Col xs={24} sm={12} md={8} lg={5} xl={5}>
              <Card className="stat-card stat-card-offers" bordered={false}>
                <Statistic
                  title="Job Offers"
                  value={stats.offers}
                  valueStyle={{ color: '#52c41a', fontWeight: 700 }}
                />
                <div
                  className="stat-icon-wrapper"
                  style={{ background: '#f6ffed', color: '#52c41a' }}
                >
                  <TrophyOutlined />
                </div>
              </Card>
            </Col>

            <Col xs={24} sm={12} md={8} lg={5} xl={5}>
              <Card className="stat-card stat-card-rejected" bordered={false}>
                <Statistic
                  title="Rejected"
                  value={stats.rejected}
                  valueStyle={{ color: '#ff4d4f', fontWeight: 700 }}
                />
                <div
                  className="stat-icon-wrapper"
                  style={{ background: '#fff1f0', color: '#ff4d4f' }}
                >
                  <CloseCircleOutlined />
                </div>
              </Card>
            </Col>
          </Row>

          {/* Charts Row */}
          <Row gutter={[16, 16]} style={{ marginTop: 20 }}>
            {/* Pie Chart: Status Distribution */}
            <Col xs={24} lg={10}>
              <Card
                className="chart-card"
                title="Application Status Breakdown"
                bordered={false}
                style={{ height: '100%' }}
              >
                {stats.statusDistribution && stats.statusDistribution.length > 0 ? (
                  <div style={{ width: '100%', height: 310 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={stats.statusDistribution}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="46%"
                          innerRadius={65}
                          outerRadius={95}
                          paddingAngle={3}
                        >
                          {stats.statusDistribution.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={STATUS_HEX_COLORS[entry.name] || '#1677ff'}
                            />
                          ))}
                        </Pie>
                        <RechartsTooltip
                          formatter={(value, name) => [`${value} jobs`, name]}
                          contentStyle={{
                            borderRadius: 8,
                            boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                            border: '1px solid #f0f0f0',
                          }}
                        />
                        <Legend
                          verticalAlign="bottom"
                          height={36}
                          iconType="circle"
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No status data available"
                    style={{ margin: '60px 0' }}
                  />
                )}
              </Card>
            </Col>

            {/* Bar Chart: Jobs by City */}
            <Col xs={24} lg={14}>
              <Card
                className="chart-card"
                title="Top Locations & Cities"
                bordered={false}
                style={{ height: '100%' }}
              >
                {stats.jobsByCity && stats.jobsByCity.length > 0 ? (
                  <div style={{ width: '100%', height: 310 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={stats.jobsByCity}
                        margin={{ top: 10, right: 20, left: 0, bottom: 20 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                        <XAxis
                          dataKey="city"
                          tick={{ fontSize: 12, fill: '#595959' }}
                          interval={0}
                          angle={-25}
                          textAnchor="end"
                        />
                        <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#595959' }} />
                        <RechartsTooltip
                          formatter={(value) => [`${value} applications`, 'Jobs Count']}
                          contentStyle={{
                            borderRadius: 8,
                            boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                            border: '1px solid #f0f0f0',
                          }}
                        />
                        <Bar
                          dataKey="count"
                          fill="#1677ff"
                          radius={[6, 6, 0, 0]}
                          maxBarSize={45}
                        />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No location data available"
                    style={{ margin: '60px 0' }}
                  />
                )}
              </Card>
            </Col>
          </Row>

          {/* Recent Activity Section */}
          <Row gutter={[16, 16]} style={{ marginTop: 20 }}>
            <Col span={24}>
              <Card
                className="chart-card"
                title="Recent Applications & Activity"
                bordered={false}
                extra={
                  <Button
                    type="link"
                    icon={<ArrowRightOutlined />}
                    onClick={() => navigate('/applications')}
                  >
                    View All Applications
                  </Button>
                }
              >
                {stats.recentActivity && stats.recentActivity.length > 0 ? (
                  <List
                    itemLayout="horizontal"
                    dataSource={stats.recentActivity}
                    renderItem={(item) => (
                      <List.Item
                        actions={[
                          <Tag
                            color={STATUS_COLORS[item.status] || 'default'}
                            key="status"
                            style={{ fontWeight: 500, padding: '2px 10px' }}
                          >
                            {item.status || 'To Apply'}
                          </Tag>,
                          item.priority ? (
                            <Tag
                              color={
                                item.priority === 'High'
                                  ? 'red'
                                  : item.priority === 'Medium'
                                  ? 'blue'
                                  : 'default'
                              }
                              key="priority"
                            >
                              {item.priority}
                            </Tag>
                          ) : null,
                        ]}
                      >
                        <List.Item.Meta
                          title={
                            <Space size={8}>
                              <Text strong style={{ fontSize: 15 }}>
                                {item.company}
                              </Text>
                              {item.company_type && (
                                <Tag bordered={false} color="geekblue" style={{ fontSize: 11 }}>
                                  {item.company_type}
                                </Tag>
                              )}
                            </Space>
                          }
                          description={
                            <Space split={<Text orientation="vertical" type="secondary">|</Text>} wrap>
                              <Text type="secondary">
                                {item.role || item.position || 'Software Engineer'}
                              </Text>
                              {item.city && (
                                <Space size={4}>
                                  <EnvironmentOutlined style={{ fontSize: 12, color: '#8c8c8c' }} />
                                  <Text type="secondary">{item.city}</Text>
                                </Space>
                              )}
                              {item.application_date && (
                                <Space size={4}>
                                  <CalendarOutlined style={{ fontSize: 12, color: '#8c8c8c' }} />
                                  <Text type="secondary">Applied: {item.application_date}</Text>
                                </Space>
                              )}
                            </Space>
                          }
                        />
                      </List.Item>
                    )}
                  />
                ) : (
                  <Empty
                    image={Empty.PRESENTED_IMAGE_SIMPLE}
                    description="No recent activity to display"
                  />
                )}
              </Card>
            </Col>
          </Row>
        </>
      )}

      {/* Modal for Quick Add Application */}
      <JobFormModal
        open={isModalOpen}
        onCancel={() => setIsModalOpen(false)}
        onSuccess={handleModalSuccess}
        jobToEdit={null}
      />
    </div>
  );
};

export default Dashboard;
