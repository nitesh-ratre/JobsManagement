import React, { useEffect, useState, useMemo } from 'react';
import {
  Typography,
  Card,
  Tag,
  Badge,
  Button,
  Space,
  Input,
  Tooltip,
  message,
  Popconfirm,
  Spin,
} from 'antd';
import {
  PlusOutlined,
  SearchOutlined,
  ReloadOutlined,
  EditOutlined,
  DeleteOutlined,
  EnvironmentOutlined,
  GlobalOutlined,
  LinkOutlined,
} from '@ant-design/icons';
import {
  getJobs,
  updateJobStatus,
  deleteJob,
  STATUS_LIST,
  STATUS_HEX_COLORS,
  PRIORITY_COLORS,
} from '../api/jobs';
import JobFormModal from './JobFormModal';

const { Title, Text } = Typography;

const COLUMN_BORDER_COLORS = {
  'To Apply': '#8c8c8c',
  'Applied': '#1677ff',
  'In Progress': '#fa8c16',
  'Offer': '#52c41a',
  'Rejected': '#ff4d4f',
  'Withdrawn': '#bfbfbf',
};

const COLUMN_BG_HEADER = {
  'To Apply': '#f0f0f0',
  'Applied': '#e6f4ff',
  'In Progress': '#fff7e6',
  'Offer': '#f6ffed',
  'Rejected': '#fff1f0',
  'Withdrawn': '#f5f5f5',
};

const KanbanBoard = () => {
  const [jobs, setJobs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchText, setSearchText] = useState('');
  const [draggedJobId, setDraggedJobId] = useState(null);
  const [dragOverColumn, setDragOverColumn] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingJob, setEditingJob] = useState(null);

  const fetchJobs = async () => {
    try {
      setLoading(true);
      const data = await getJobs();
      setJobs(data);
    } catch (err) {
      console.error('Failed to load jobs for Kanban board:', err);
      message.error('Failed to load board data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
  }, []);

  // Filter jobs by search
  const filteredJobs = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter((job) => {
      return (
        (job.company && job.company.toLowerCase().includes(q)) ||
        (job.role && job.role.toLowerCase().includes(q)) ||
        (job.city && job.city.toLowerCase().includes(q)) ||
        (job.company_type && job.company_type.toLowerCase().includes(q))
      );
    });
  }, [jobs, searchText]);

  // Group jobs by status
  const jobsByStatus = useMemo(() => {
    const map = {};
    STATUS_LIST.forEach((s) => {
      map[s] = [];
    });
    filteredJobs.forEach((job) => {
      const s = job.status || 'To Apply';
      if (map[s]) {
        map[s].push(job);
      } else {
        if (!map['To Apply']) map['To Apply'] = [];
        map['To Apply'].push(job);
      }
    });
    return map;
  }, [filteredJobs]);

  // Handle Drag & Drop
  const handleDragStart = (e, job) => {
    const id = String(job.id || job._id);
    e.dataTransfer.setData('text/plain', id);
    e.dataTransfer.effectAllowed = 'move';
    setDraggedJobId(id);
  };

  const handleDragEnd = () => {
    setDraggedJobId(null);
    setDragOverColumn(null);
  };

  const handleDragOver = (e, status) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (dragOverColumn !== status) {
      setDragOverColumn(status);
    }
  };

  const handleDragLeave = (e, status) => {
    // Only clear if leaving to outside the column
    if (e.currentTarget.contains(e.relatedTarget)) return;
    if (dragOverColumn === status) {
      setDragOverColumn(null);
    }
  };

  const handleDrop = async (e, targetStatus) => {
    e.preventDefault();
    setDragOverColumn(null);
    const jobIdStr = e.dataTransfer.getData('text/plain');
    if (!jobIdStr) return;

    const targetJob = jobs.find(
      (j) => String(j.id || j._id) === String(jobIdStr)
    );

    if (!targetJob || targetJob.status === targetStatus) {
      return;
    }

    const previousStatus = targetJob.status;
    const realId = targetJob.id || targetJob._id;

    // Optimistic UI update
    setJobs((prevJobs) =>
      prevJobs.map((j) =>
        String(j.id || j._id) === String(realId)
          ? { ...j, status: targetStatus }
          : j
      )
    );

    message.loading({ content: `Moving to ${targetStatus}...`, key: 'move-job' });

    try {
      await updateJobStatus(realId, targetStatus);
      message.success({
        content: `Moved "${targetJob.company}" to "${targetStatus}"`,
        key: 'move-job',
        duration: 2,
      });
    } catch (err) {
      console.error('Failed to update status on drop:', err);
      message.error({
        content: 'Failed to update application status.',
        key: 'move-job',
      });
      // Rollback optimistic update
      setJobs((prevJobs) =>
        prevJobs.map((j) =>
          String(j.id || j._id) === String(realId)
            ? { ...j, status: previousStatus }
            : j
        )
      );
    }
  };

  // Card Actions
  const handleEdit = (job) => {
    setEditingJob(job);
    setIsModalOpen(true);
  };

  const handleDelete = async (job) => {
    const id = job.id || job._id;
    try {
      await deleteJob(id);
      message.success(`Deleted application for "${job.company}"`);
      fetchJobs();
    } catch (err) {
      console.error('Failed to delete job:', err);
      message.error('Failed to delete application.');
    }
  };

  const handleModalSuccess = () => {
    setIsModalOpen(false);
    setEditingJob(null);
    fetchJobs();
  };

  return (
    <div className="kanban-page">
      {/* Header bar */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 20,
          flexWrap: 'wrap',
          gap: 12,
        }}
      >
        <div>
          <Title level={3} style={{ margin: 0 }}>
            Kanban Board
          </Title>
          <Text type="secondary">
            Drag and drop applications across recruitment stages
          </Text>
        </div>
        <Space>
          <Input
            placeholder="Search in board..."
            prefix={<SearchOutlined style={{ color: '#bfbfbf' }} />}
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            style={{ width: 220 }}
            allowClear
          />
          <Tooltip title="Refresh Board">
            <Button
              icon={<ReloadOutlined />}
              onClick={fetchJobs}
              loading={loading}
            />
          </Tooltip>
          <Button
            type="primary"
            icon={<PlusOutlined />}
            onClick={() => {
              setEditingJob(null);
              setIsModalOpen(true);
            }}
          >
            Add Application
          </Button>
        </Space>
      </div>

      {loading && jobs.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '100px 0' }}>
          <Spin size="large" tip="Loading Kanban Board..." />
        </div>
      ) : (
        <div className="kanban-container">
          {STATUS_LIST.map((status) => {
            const columnCards = jobsByStatus[status] || [];
            const isOver = dragOverColumn === status;

            return (
              <div key={status} className="kanban-column">
                {/* Column Header */}
                <div
                  className="kanban-column-header"
                  style={{
                    backgroundColor: COLUMN_BG_HEADER[status] || '#f5f5f5',
                    borderBottomColor: COLUMN_BORDER_COLORS[status] || '#1677ff',
                  }}
                >
                  <Space size={6}>
                    <span
                      style={{
                        display: 'inline-block',
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        backgroundColor: COLUMN_BORDER_COLORS[status],
                      }}
                    />
                    <Text strong style={{ fontSize: 14 }}>
                      {status}
                    </Text>
                  </Space>
                  <Badge
                    count={columnCards.length}
                    style={{
                      backgroundColor:
                        columnCards.length > 0
                          ? COLUMN_BORDER_COLORS[status]
                          : '#d9d9d9',
                    }}
                  />
                </div>

                {/* Droppable Cards Container */}
                <div
                  className={`kanban-cards-wrapper ${isOver ? 'drag-over' : ''}`}
                  onDragOver={(e) => handleDragOver(e, status)}
                  onDragLeave={(e) => handleDragLeave(e, status)}
                  onDrop={(e) => handleDrop(e, status)}
                >
                  {columnCards.map((job) => {
                    const id = String(job.id || job._id);
                    const isDragging = draggedJobId === id;

                    return (
                      <div
                        key={id}
                        className={`kanban-card ${isDragging ? 'is-dragging' : ''}`}
                        draggable
                        onDragStart={(e) => handleDragStart(e, job)}
                        onDragEnd={handleDragEnd}
                      >
                        {/* Company & Actions */}
                        <div className="kanban-card-title">
                          <Text strong style={{ fontSize: 14 }}>
                            {job.company}
                          </Text>
                          <Space size={2}>
                            <Tooltip title="Edit">
                              <Button
                                type="text"
                                size="small"
                                icon={<EditOutlined style={{ fontSize: 12 }} />}
                                onClick={() => handleEdit(job)}
                              />
                            </Tooltip>
                            <Popconfirm
                              title="Delete"
                              description="Delete this application?"
                              okText="Yes"
                              cancelText="No"
                              okButtonProps={{ danger: true, size: 'small' }}
                              cancelButtonProps={{ size: 'small' }}
                              onConfirm={() => handleDelete(job)}
                            >
                              <Button
                                type="text"
                                danger
                                size="small"
                                icon={<DeleteOutlined style={{ fontSize: 12 }} />}
                              />
                            </Popconfirm>
                          </Space>
                        </div>

                        {/* Role / Position */}
                        <div className="kanban-card-role">
                          <Text type="secondary" ellipsis style={{ maxWidth: 220 }}>
                            {job.role || job.position || 'Software Engineer'}
                          </Text>
                        </div>

                        {/* Badges / Meta Info */}
                        <Space wrap size={[4, 6]} style={{ marginBottom: 6 }}>
                          {job.priority && (
                            <Tag
                              color={PRIORITY_COLORS[job.priority] || 'default'}
                              style={{ fontSize: 11, lineHeight: '18px', padding: '0 6px' }}
                            >
                              {job.priority}
                            </Tag>
                          )}
                          {job.company_type && (
                            <Tag
                              bordered={false}
                              color="blue"
                              style={{ fontSize: 11, lineHeight: '18px', padding: '0 6px' }}
                            >
                              {job.company_type}
                            </Tag>
                          )}
                          {job.current_stage && (
                            <Tag
                              bordered={false}
                              color="purple"
                              style={{ fontSize: 11, lineHeight: '18px', padding: '0 6px' }}
                            >
                              {job.current_stage}
                            </Tag>
                          )}
                        </Space>

                        {/* Card Footer: Location & Link */}
                        <div className="kanban-card-footer">
                          <Space size={4}>
                            <EnvironmentOutlined style={{ fontSize: 11, color: '#8c8c8c' }} />
                            <span>{job.city || 'Remote / Unspecified'}</span>
                          </Space>
                          {(job.job_url || job.url) && (
                            <a
                              href={job.job_url || job.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              style={{ color: '#1677ff' }}
                            >
                              <Tooltip title="Open job posting">
                                <LinkOutlined />
                              </Tooltip>
                            </a>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Edit / Add Modal */}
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

export default KanbanBoard;
