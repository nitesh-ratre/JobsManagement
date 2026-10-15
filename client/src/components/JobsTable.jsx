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

  // Client-side filtering for search & toolbar dropdowns
  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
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

      // Status matching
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

      return matchesSearch && matchesStatus && matchesPriority && matchesCity;
    });
  }, [jobs, searchText, statusFilter, priorityFilter, cityFilter]);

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
              value={statusFilter}
              onChange={setStatusFilter}
              style={{ width: 140 }}
            >
              <Option value="ALL">All Statuses</Option>
              {STATUS_LIST.map((s) => (
                <Option key={s} value={s}>
                  {s}
                </Option>
              ))}
            </Select>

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

            {(searchText ||
              statusFilter !== 'ALL' ||
              priorityFilter !== 'ALL' ||
              cityFilter !== 'ALL') && (
              <Button
                icon={<ClearOutlined />}
                onClick={handleResetFilters}
                type="dashed"
              >
                Clear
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
