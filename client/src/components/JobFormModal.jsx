import React, { useEffect, useState } from 'react';
import {
  Modal,
  Form,
  Input,
  Select,
  DatePicker,
  TimePicker,
  Row,
  Col,
  message,
  Divider,
} from 'antd';
import {
  BankOutlined,
  GlobalOutlined,
  IdcardOutlined,
  LinkOutlined,
  MailOutlined,
  UserOutlined,
} from '@ant-design/icons';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import {
  createJob,
  updateJob,
  STATUS_LIST,
  PRIORITY_LIST,
  COMPANY_TYPES,
  STAGES_LIST,
  COMMON_CITIES,
} from '../api/jobs';

dayjs.extend(customParseFormat);

const { TextArea } = Input;
const { Option } = Select;

const JobFormModal = ({ open, onCancel, onSuccess, jobToEdit }) => {
  const [form] = Form.useForm();
  const [submitting, setSubmitting] = useState(false);
  const isEditMode = Boolean(jobToEdit && (jobToEdit.id || jobToEdit._id));

  useEffect(() => {
    if (open) {
      if (jobToEdit) {
        // Pre-fill form for editing
        form.setFieldsValue({
          company: jobToEdit.company || '',
          role: jobToEdit.role || jobToEdit.position || '',
          status: jobToEdit.status || 'To Apply',
          priority: jobToEdit.priority || 'Medium',
          company_type: jobToEdit.company_type || undefined,
          city: jobToEdit.city || undefined,
          current_stage: jobToEdit.current_stage || undefined,
          salary: jobToEdit.salary || '',
          job_url: jobToEdit.job_url || jobToEdit.url || '',
          contact_person: jobToEdit.contact_person || '',
          contact_email: jobToEdit.contact_email || '',
          notes: jobToEdit.notes || '',
          application_date: jobToEdit.application_date
            ? dayjs(jobToEdit.application_date)
            : undefined,
          follow_up_date: jobToEdit.follow_up_date
            ? dayjs(jobToEdit.follow_up_date)
            : undefined,
          interview_time: jobToEdit.interview_time
            ? dayjs(jobToEdit.interview_time, 'HH:mm:ss')
            : undefined,
        });
      } else {
        // Defaults for creating new job
        form.resetFields();
        form.setFieldsValue({
          status: 'To Apply',
          priority: 'Medium',
          application_date: dayjs(),
        });
      }
    }
  }, [open, jobToEdit, form]);

  const handleSubmit = async () => {
    try {
      const values = await form.validateFields();
      setSubmitting(true);

      const payload = {
        ...values,
        application_date: values.application_date
          ? values.application_date.format('YYYY-MM-DD')
          : null,
        follow_up_date: values.follow_up_date
          ? values.follow_up_date.format('YYYY-MM-DD')
          : null,
        interview_time: values.interview_time
          ? values.interview_time.format('HH:mm:ss')
          : null,
      };

      if (isEditMode) {
        const jobId = jobToEdit.id || jobToEdit._id;
        await updateJob(jobId, payload);
        message.success(`Updated application for ${payload.company}`);
      } else {
        await createJob(payload);
        message.success(`Added new application for ${payload.company}`);
      }

      onSuccess();
    } catch (err) {
      if (err.errorFields) {
        // Validation errors
        return;
      }
      console.error('Failed to save job application:', err);
      message.error(
        err.response?.data?.message || 'Failed to save job application. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      title={isEditMode ? 'Edit Job Application' : 'Add New Job Application'}
      open={open}
      onOk={handleSubmit}
      onCancel={onCancel}
      confirmLoading={submitting}
      okText={isEditMode ? 'Save Changes' : 'Create Application'}
      cancelText="Cancel"
      width={750}
      destroyOnClose
      maskClosable={false}
    >
      <Form
        form={form}
        layout="vertical"
        requiredMark="optional"
        style={{ marginTop: 16 }}
      >
        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="company"
              label="Company Name"
              rules={[{ required: true, message: 'Please enter company name' }]}
            >
              <Input
                prefix={<BankOutlined style={{ color: '#bfbfbf' }} />}
                placeholder="e.g. Google, Microsoft, Infosys"
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="role"
              label="Job Role / Position"
              rules={[{ required: true, message: 'Please enter the role/title' }]}
            >
              <Input
                prefix={<IdcardOutlined style={{ color: '#bfbfbf' }} />}
                placeholder="e.g. Senior Frontend Engineer"
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item
              name="status"
              label="Application Status"
              rules={[{ required: true, message: 'Please select status' }]}
            >
              <Select placeholder="Select current status">
                {STATUS_LIST.map((status) => (
                  <Option key={status} value={status}>
                    {status}
                  </Option>
                ))}
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="priority"
              label="Priority"
              rules={[{ required: true, message: 'Please select priority' }]}
            >
              <Select placeholder="Select priority">
                {PRIORITY_LIST.map((priority) => (
                  <Option key={priority} value={priority}>
                    {priority}
                  </Option>
                ))}
              </Select>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item name="company_type" label="Company Type">
              <Select
                placeholder="Select or enter company type"
                showSearch
                allowClear
              >
                {COMPANY_TYPES.map((type) => (
                  <Option key={type} value={type}>
                    {type}
                  </Option>
                ))}
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="city" label="City / Location">
              <Select
                placeholder="Select or enter city"
                showSearch
                allowClear
              >
                {COMMON_CITIES.map((city) => (
                  <Option key={city} value={city}>
                    {city}
                  </Option>
                ))}
              </Select>
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item name="current_stage" label="Current Stage">
              <Select placeholder="Select interview stage" allowClear showSearch>
                {STAGES_LIST.map((stage) => (
                  <Option key={stage} value={stage}>
                    {stage}
                  </Option>
                ))}
              </Select>
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item name="salary" label="Expected / Offered Salary">
              <Input placeholder="e.g. ₹20-25 LPA or $130,000" />
            </Form.Item>
          </Col>
        </Row>

        <Divider orientation="left" style={{ margin: '8px 0 16px', fontSize: 13, color: '#8c8c8c' }}>
          Dates & Deadlines
        </Divider>

        <Row gutter={16}>
          <Col xs={24} sm={8}>
            <Form.Item name="application_date" label="Application Date">
              <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="follow_up_date" label="Next Follow-up / Interview">
              <DatePicker style={{ width: '100%' }} format="YYYY-MM-DD" />
            </Form.Item>
          </Col>
          <Col xs={24} sm={8}>
            <Form.Item name="interview_time" label="Interview Time">
              <TimePicker
                style={{ width: '100%' }}
                format="HH:mm"
                minuteStep={15}
                use12Hours
              />
            </Form.Item>
          </Col>
        </Row>

        <Divider orientation="left" style={{ margin: '8px 0 16px', fontSize: 13, color: '#8c8c8c' }}>
          Job Link & Recruiter Contact
        </Divider>

        <Row gutter={16}>
          <Col xs={24} sm={24}>
            <Form.Item
              name="job_url"
              label="Job Posting URL"
              rules={[{ type: 'url', warningOnly: true, message: 'Please enter a valid URL' }]}
            >
              <Input
                prefix={<LinkOutlined style={{ color: '#bfbfbf' }} />}
                placeholder="https://jobs.example.com/posting/123"
              />
            </Form.Item>
          </Col>
        </Row>

        <Row gutter={16}>
          <Col xs={24} sm={12}>
            <Form.Item name="contact_person" label="Contact Person / Recruiter">
              <Input
                prefix={<UserOutlined style={{ color: '#bfbfbf' }} />}
                placeholder="Recruiter or Referrer Name"
              />
            </Form.Item>
          </Col>
          <Col xs={24} sm={12}>
            <Form.Item
              name="contact_email"
              label="Contact Email"
              rules={[{ type: 'email', message: 'Please enter a valid email address' }]}
            >
              <Input
                prefix={<MailOutlined style={{ color: '#bfbfbf' }} />}
                placeholder="recruiter@company.com"
              />
            </Form.Item>
          </Col>
        </Row>

        <Form.Item name="notes" label="Notes & Preparation Details">
          <TextArea
            rows={3}
            placeholder="Important details, interview questions, tech stack requirements, or referral info..."
          />
        </Form.Item>
      </Form>
    </Modal>
  );
};

export default JobFormModal;
