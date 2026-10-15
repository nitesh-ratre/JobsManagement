import React, { useEffect, useState, useMemo } from 'react';
import {
  Table,
  Button,
  Input,
  Tag,
  Space,
  Popconfirm,
  Card,
  Typography,
  Tooltip,
  message,
  Select,
  Tabs,
  Badge,
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  EditOutlined,
  DeleteOutlined,
  DownloadOutlined,
  ReloadOutlined,
  LinkOutlined,
  ClearOutlined,
  EnvironmentOutlined,
} from '@ant-design/icons';
import {
  getJobs,
  deleteJob,
  STATUS_LIST,
  STATUS_COLORS,
  STATUS_HEX_COLORS,
  PRIORITY_LIST,
  PRIORITY_COLORS,
  COMPANY_TYPES,
  COMMON_CITIES,
} from '../api/jobs';
import JobFormModal from './JobFormModal';

const { Title, Text } = Typography;
const { Option } = Select;

const JobsTable = () => {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');
  const [cityFilter, setCityFilter] = useState('ALL');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);

  const fetchJobsData = async () => {
    try {
      setLoading(true);
      const data = await getJobs();
      setJobs(data);
    } catch (err) {
      console.error('Failed to load applications:', err);
      message.error('Failed to load job applications.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobsData();
  }, []);

  const handleEdit = (record) => {
    setEditingJob(record);
    setIsModalOpen(true);
  };

  const handleAdd = () => {
    setEditingJob(null);
    setIsModalOpen(true);
  };

  const handleDelete = async (id, company) => {
    try {
      await deleteJob(id);
      message.success(`Application for "${company}" removed successfully.`);
      fetchJobsData();
    } catch (err) {
      console.error('Failed to delete job:', err);
      message.error('Failed to delete application.');
    }
  };

  const handleModalSuccess = () => {
    setIsModalOpen(false);
    setEditingJob(null);
    fetchJobsData();
  };

  // Count applications by status for tabs
  const statusCounts = useMemo(() => {
    const counts = { ALL: jobs.length };
    STATUS_LIST.forEach((s) => {
      counts[s] = 0;
    });
    jobs.forEach((j) => {
      const s = j.status || 'To Apply';
      counts[s] = (counts[s] || 0) + 1;
    });
    return counts;
  }, [jobs]);

  // Tab items for each status
  const tabItems = useMemo(() => [
    {
      key: 'ALL',
      label: (
        <Space size={6} style={{ cursor: 'pointer', padding: '0 4px' }}>
          <span>All Statuses</span>
          <Badge
            count={statusCounts['ALL'] || 0}
            overflowCount={999}
            style={{
              backgroundColor: statusFilter === 'ALL' ? '#1677ff' : '#f0f0f0',
              color: statusFilter === 'ALL' ? '#ffffff' : '#595959',
              boxShadow: 'none',
              fontWeight: 600,
            }}
          />
        </Space>
      ),
    },
    ...STATUS_LIST.map((status) => {
      const count = statusCounts[status] || 0;
      const color = STATUS_HEX_COLORS[status] || '#1677ff';
      const isActive = statusFilter === status;
      return {
        key: status,
        label: (
          <Space size={6} style={{ cursor: 'pointer', padding: '0 4px' }}>
            <span
              style={{
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: color,
                display: 'inline-block',
              }}
            />
            <span>{status}</span>
            <Badge
              count={count}
              overflowCount={999}
              style={{
                backgroundColor: isActive ? color : '#f0f0f0',
                color: isActive ? '#ffffff' : '#595959',
                boxShadow: 'none',
                fontWeight: 600,
              }}
            />
          </Space>
        ),
      };
    }),
  ], [statusCounts, statusFilter]);

  // Extract unique cities from jobs for dynamic filter options
  const uniqueCities = useMemo(() => {
    const set = new Set();
    jobs.forEach((j) => {
      if (j.city) set.add(j.city.trim());
    });
    COMMON_CITIES.forEach((c) => set.add(c));
    return Array.from(set).sort();
  }, [jobs]);

  // Extract unique company types
  const uniqueTypes = useMemo(() => {
    const set = new Set();
    jobs.forEach((j) => {
      if (j.company_type) set.add(j.company_type.trim());
    });
    COMPANY_TYPES.forEach((t) => set.add(t));
    return Array.from(set).sort();
  }, [jobs]);

  // Client-side filtering and sorting: latest created on top
  const filteredJobs = useMemo(() => {
    const matched = jobs.filter((job) => {
      const query = searchText.trim().toLowerCase();

      // Search matching
      const matchesSearch =
        !query ||
        (job.company && job.company.toLowerCase().includes(query)) ||
        (job.role && job.role.toLowerCase().includes(query)) ||
        (job.city && job.city.toLowerCase().includes(query)) ||
        (job.company_type && job.company_type.toLowerCase().includes(query)) ||
        (job.current_stage && job.current_stage.toLowerCase().includes(query)) ||
        (job.notes && job.notes.toLowerCase().includes(query));

      // Status matching (via Tab or filter)
      const matchesStatus =
        statusFilter === 'ALL' ||
        (job.status && job.status.toLowerCase() === statusFilter.toLowerCase());

      // Priority matching
      const matchesPriority =
        priorityFilter === 'ALL' ||
        (job.priority && job.priority.toLowerCase() === priorityFilter.toLowerCase());

      // City matching
      const matchesCity =
        cityFilter === 'ALL' ||
        (job.city && job.city.toLowerCase() === cityFilter.toLowerCase());

      // Company type matching
      const matchesType =
        typeFilter === 'ALL' ||
        (job.company_type && job.company_type.toLowerCase() === typeFilter.toLowerCase());

      return matchesSearch && matchesStatus && matchesPriority && matchesCity && matchesType;
    });

    // Sort latest created data on top (highest created_at timestamp, fallback to highest id)
    return [...matched].sort((a, b) => {
      if (a.created_at && b.created_at) {
        const timeDiff = new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        if (timeDiff !== 0) return timeDiff;
      }
      return (Number(b.id) || 0) - (Number(a.id) || 0);
    });
  }, [jobs, searchText, statusFilter, priorityFilter, cityFilter, typeFilter]);

  // Export to CSV
  const handleExportCSV = () => {
    if (!filteredJobs.length) {
      message.warning('No jobs to export.');
      return;
    }

    const headers = [
      'ID',
      'Company',
      'Role',
      'Status',
      'Priority',
      'Company Type',
      'City',
      'Stage',
      'Salary',
      'Application Date',
      'Follow-up Date',
      'Job URL',
      'Recruiter Name',
      'Recruiter Email',
      'Notes',
    ];

    const escapeCsv = (val) => {
      if (val === null || val === undefined) return '""';
      const str = String(val).replace(/"/g, '""');
      return `"${str}"`;
    };

    const csvRows = [
      headers.join(','),
      ...filteredJobs.map((job) =>
        [
          escapeCsv(job.id || job._id),
          escapeCsv(job.company),
          escapeCsv(job.role || job.position),
          escapeCsv(job.status),
          escapeCsv(job.priority),
          escapeCsv(job.company_type),
          escapeCsv(job.city),
          escapeCsv(job.current_stage),
          escapeCsv(job.salary),
          escapeCsv(job.application_date),
          escapeCsv(job.follow_up_date),
          escapeCsv(job.job_url || job.url),
          escapeCsv(job.contact_person),
          escapeCsv(job.contact_email),
          escapeCsv(job.notes),
        ].join(',')
      ),
    ];

    const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute(
      'download',
      `JobTrack_Applications_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    message.success(`Exported ${filteredJobs.length} applications to CSV.`);
  };

  const handleResetFilters = () => {
    setSearchText('');
    setStatusFilter('ALL');
    setPriorityFilter('ALL');
    setCityFilter('ALL');
    setTypeFilter('ALL');
  };

  // Ant Design Table Columns
  const columns = [
    {
      title: 'Company',
      dataIndex: 'company',
      key: 'company',
      sorter: (a, b) => (a.company || '').localeCompare(b.company || ''),
      render: (company, record) => (
        <div>
          <Text strong style={{ fontSize: 14 }}>
            {company}
          </Text>
          {record.company_type && (
            <div style={{ marginTop: 2 }}>
              <Tag bordered={false} color="blue" style={{ fontSize: 11, padding: '0 6px' }}>
                {record.company_type}
              </Tag>
            </div>
          )}
        </div>
      ),
    },
    {
      title: 'Role',
      dataIndex: 'role',
      key: 'role',
      sorter: (a, b) => (a.role || '').localeCompare(b.role || ''),
      render: (role, record) => (
        <Text>{role || record.position || <Text type="secondary">—</Text>}</Text>
      ),
    },
    {
      title: 'City',
      dataIndex: 'city',
      key: 'city',
      sorter: (a, b) => (a.city || '').localeCompare(b.city || ''),
      filters: uniqueCities.map((c) => ({ text: c, value: c })),
      onFilter: (value, record) => (record.city || '').toLowerCase() === value.toLowerCase(),
      filterSearch: true,
      render: (city) =>
        city ? (
          <Space size={4}>
            <EnvironmentOutlined style={{ color: '#8c8c8c', fontSize: 12 }} />
            <span>{city}</span>
          </Space>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: 'Company Type',
      dataIndex: 'company_type',
      key: 'company_type',
      sorter: (a, b) => (a.company_type || '').localeCompare(b.company_type || ''),
      filters: uniqueTypes.map((t) => ({ text: t, value: t })),
      onFilter: (value, record) =>
        (record.company_type || '').toLowerCase() === value.toLowerCase(),
      filterSearch: true,
      render: (type) =>
        type ? (
          <Tag color="geekblue" bordered={false}>
            {type}
          </Tag>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: 'Status',
      dataIndex: 'status',
      key: 'status',
      sorter: (a, b) => (a.status || '').localeCompare(b.status || ''),
      filters: STATUS_LIST.map((s) => ({ text: s, value: s })),
      onFilter: (value, record) =>
        (record.status || '').toLowerCase() === value.toLowerCase(),
      render: (status) => {
        const val = status || 'To Apply';
        return (
          <Tag
            color={STATUS_COLORS[val] || 'default'}
            style={{ fontWeight: 500, padding: '2px 8px' }}
          >
            {val}
          </Tag>
        );
      },
    },
    {
      title: 'Priority',
      dataIndex: 'priority',
      key: 'priority',
      sorter: (a, b) => {
        const rank = { High: 3, Medium: 2, Low: 1 };
        return (rank[a.priority] || 0) - (rank[b.priority] || 0);
      },
      filters: PRIORITY_LIST.map((p) => ({ text: p, value: p })),
      onFilter: (value, record) =>
        (record.priority || '').toLowerCase() === value.toLowerCase(),
      render: (priority) => {
        const val = priority || 'Medium';
        return (
          <Tag
            color={PRIORITY_COLORS[val] || 'default'}
            style={{ fontWeight: 500 }}
          >
            {val}
          </Tag>
        );
      },
    },
    {
      title: 'Stage',
      dataIndex: 'current_stage',
      key: 'current_stage',
      sorter: (a, b) => (a.current_stage || '').localeCompare(b.current_stage || ''),
      render: (stage) =>
        stage ? (
          <Text style={{ fontSize: 13 }}>{stage}</Text>
        ) : (
          <Text type="secondary">—</Text>
        ),
    },
    {
      title: 'Applied Date',
      dataIndex: 'application_date',
      key: 'application_date',
      sorter: (a, b) =>
        new Date(a.application_date || 0) - new Date(b.application_date || 0),
      render: (date) => (date ? date : <Text type="secondary">—</Text>),
    },
    {
      title: 'Added On',
      dataIndex: 'created_at',
      key: 'created_at',
      sorter: (a, b) =>
        new Date(a.created_at || 0) - new Date(b.created_at || 0),
      render: (date) => {
        if (!date) return <Text type="secondary">—</Text>;
        const d = new Date(date);
        return (
          <Tooltip title={d.toLocaleString()}>
            <Text style={{ fontSize: 13 }}>{d.toLocaleDateString()}</Text>
          </Tooltip>
        );
      },
    },
    {
      title: 'Link',
      key: 'job_url',
      render: (_, record) => {
        const url = record.job_url || record.url;
        if (!url) return <Text type="secondary">—</Text>;
        return (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <LinkOutlined /> View
          </a>
        );
      },
    },
    {
      title: 'Actions',
      key: 'actions',
      fixed: 'right',
      width: 110,
      render: (_, record) => (
        <Space size={4}>
          <Tooltip title="Edit Application">
            <Button
              type="text"
              icon={<EditOutlined style={{ color: '#1677ff' }} />}
              onClick={() => handleEdit(record)}
              size="small"
            />
          </Tooltip>
          <Tooltip title="Delete Application">
            <Popconfirm
              title="Delete Application"
              description={`Delete application for "${record.company}"?`}
              okText="Delete"
              cancelText="Cancel"
              okButtonProps={{ danger: true }}
              onConfirm={() => handleDelete(record.id || record._id, record.company)}
            >
              <Button
                type="text"
                danger
                icon={<DeleteOutlined />}
                size="small"
              />
            </Popconfirm>
          </Tooltip>
        </Space>
      ),
    },
  ];

  return (
    <div className="jobs-table-container">
      {/* Title & Actions Bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 16,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0 }}>
            Applications Table
          </Title>
          <Text type="secondary">
            Manage, search, and track all your job applications with custom filters
          </Text>
        </div>
        <Space>
          <Button
            icon={<DownloadOutlined />}
            onClick={handleExportCSV}
            disabled={filteredJobs.length === 0}
          >
            Export CSV
          </Button>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={handleAdd}
          >
            Add Application
          </Button>
        </Space>
      </div>

      <Card bordered={false} className="chart-card">
        {/* Tabwise Status Navigation */}
        <Tabs
          activeKey={statusFilter}
          onChange={(key) => setStatusFilter(key)}
          items={tabItems}
          type="line"
          size="middle"
          style={{ marginBottom: 16 }}
        />

        {/* Filter and Search Bar */}
        <div className="table-toolbar">
          <div className="table-toolbar-left">
            <Input
              placeholder="Search company, role, stage, notes..."
              prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              style={{ width: 260 }}
              allowClear
            />

            <Select
              value={priorityFilter}
              onChange={setPriorityFilter}
              style={{ width: 130 }}
            >
              <Option value="ALL">All Priorities</Option>
              {PRIORITY_LIST.map((p) => (
                <Option key={p} value={p}>
                  {p} Priority
                </Option>
              ))}
            </Select>

            <Select
              value={cityFilter}
              onChange={setCityFilter}
              style={{ width: 150 }}
              showSearch
            >
              <Option value="ALL">All Cities</Option>
              {uniqueCities.map((c) => (
                <Option key={c} value={c}>
                  {c}
                </Option>
              ))}
            </Select>

            <Select
              value={typeFilter}
              onChange={setTypeFilter}
              style={{ width: 140 }}
            >
              <Option value="ALL">All Types</Option>
              {uniqueTypes.map((t) => (
                <Option key={t} value={t}>
                  {t}
                </Option>
              ))}
            </Select>

            {(searchText ||
              statusFilter !== 'ALL' ||
              priorityFilter !== 'ALL' ||
              cityFilter !== 'ALL' ||
              typeFilter !== 'ALL') && (
              <Button
                icon={<ClearOutlined />}
                onClick={handleResetFilters}
                type="dashed"
              >
                Clear Filters
              </Button>
            )}
          </div>

          <div className="table-toolbar-right">
            <Text type="secondary" style={{ fontSize: 13 }}>
              Showing {filteredJobs.length} of {jobs.length} applications
            </Text>
            <Tooltip title="Refresh Table">
              <Button
                icon={<ReloadOutlined />}
                onClick={fetchJobsData}
                loading={loading}
                shape="circle"
              />
            </Tooltip>
          </div>
        </div>

        {/* Ant Design Main Table */}
        <Table
          columns={columns}
          dataSource={filteredJobs}
          rowKey={(record) => record.id || record._id || `${record.company}-${record.role}`}
          loading={loading}
          scroll={{ x: 1200 }}
          pagination={{
            defaultPageSize: 10,
            pageSizeOptions: ['10', '20', '50', '100'],
            showSizeChanger: true,
            showTotal: (total, range) =>
              `${range[0]}-${range[1]} of ${total} applications`,
          }}
        />
      </Card>

      {/* Add / Edit Modal */}
      <JobFormModal
        open={isModalOpen}
        onCancel={() => {
          setIsModalOpen(false);
          setEditingJob(null);
        }}
        onSuccess={handleModalSuccess}
        jobToEdit={editingJob}
      />
    </div>
  );
};

export default JobsTable;
