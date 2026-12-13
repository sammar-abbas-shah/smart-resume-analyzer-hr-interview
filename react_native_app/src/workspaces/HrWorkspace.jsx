import React, { useState } from 'react';
import AppShell from '../components/AppShell';
import { NotificationsProvider } from '../context/NotificationsContext';
import NotificationsScreen from '../screens/shared/NotificationsScreen';
import HrCvAnalyzerScreen from '../screens/hr/HrCvAnalyzerScreen';
import HrDashboardScreen from '../screens/hr/HrDashboardScreen';
import HrInterviewResultsScreen from '../screens/hr/HrInterviewResultsScreen';
import HrInterviewsScreen from '../screens/hr/HrInterviewsScreen';
import HrManualAuditScreen from '../screens/hr/HrManualAuditScreen';
import ManageJobsScreen from '../screens/hr/ManageJobsScreen';
import PostJobScreen from '../screens/hr/PostJobScreen';
import SettingsScreen from '../screens/shared/SettingsScreen';

/** Converted from the HrWorkspace widget in flutter_app/lib/main.dart */
const HR_NAV = [
  {
    keyName: 'dashboard',
    label: 'Dashboard',
    icon: 'home',
    section: 'Workspace',
  },
  {
    keyName: 'post_job',
    label: 'Post a Job',
    icon: 'add-box',
    section: 'Workspace',
  },
  {
    keyName: 'manage_jobs',
    label: 'Manage Jobs',
    icon: 'work-outline',
    section: 'Workspace',
  },
  {
    keyName: 'all_applicants',
    label: 'All Applicants',
    icon: 'people-outline',
    section: 'Workspace',
  },
  {
    keyName: 'cv_analyzer',
    label: 'CV Analyzer',
    icon: 'fact-check',
    section: 'Candidate Review',
  },
  {
    keyName: 'eligible_cvs',
    label: 'Eligible CVs',
    icon: 'verified',
    section: 'Candidate Review',
  },
  {
    keyName: 'rejected_cvs',
    label: 'Rejected CVs',
    icon: 'highlight-off',
    section: 'Candidate Review',
  },
  {
    keyName: 'pending_review',
    label: 'Pending Review',
    icon: 'schedule',
    section: 'Candidate Review',
  },
  {
    keyName: 'manual_audit',
    label: 'Manual Audit',
    icon: 'gavel',
    section: 'Candidate Review',
  },
  {
    keyName: 'ai_interviews',
    label: 'AI Interviews',
    icon: 'chat-bubble-outline',
    section: 'Interviews',
  },
  {
    keyName: 'interview_results',
    label: 'Interview Results',
    icon: 'bar-chart',
    section: 'Interviews',
  },
  {
    keyName: 'notifications',
    label: 'Notifications',
    icon: 'notifications-none',
    section: 'Account',
  },
];

export default function HrWorkspace() {
  return (
    <NotificationsProvider>
      <HrWorkspaceBody />
    </NotificationsProvider>
  );
}

function HrWorkspaceBody() {
  const [active, setActive] = useState('dashboard');
  const [editingJob, setEditingJob] = useState(null);
  const [filterJobId, setFilterJobId] = useState(null);
  const [interviewAppId, setInterviewAppId] = useState(null);

  const go = key => {
    setActive(key);
    if (key !== 'post_job') {
      setEditingJob(null);
    }
    if (key !== 'cv_analyzer' && key !== 'all_applicants') {
      setFilterJobId(null);
    }
  };

  const inviteForInterview = id => {
    setInterviewAppId(id);
    setActive('ai_interviews');
  };

  let body;
  let title = 'HR Dashboard';
  switch (active) {
    case 'post_job':
      title = editingJob != null ? 'Edit Job' : 'Post a Job';
      body = (
        <PostJobScreen
          key={editingJob != null ? `edit_${editingJob.id}` : 'new'}
          existingJob={editingJob}
          onSaved={() => go('manage_jobs')}
          onCancel={() => go('manage_jobs')}
        />
      );
      break;
    case 'manage_jobs':
      title = 'Manage Jobs';
      body = (
        <ManageJobsScreen
          onPostNew={() => go('post_job')}
          onEditJob={j => {
            setEditingJob(j);
            setActive('post_job');
          }}
          onViewApplicants={jobId => {
            setFilterJobId(jobId);
            setActive('all_applicants');
          }}
        />
      );
      break;
    case 'all_applicants':
      title = 'All Applicants';
      body = (
        <HrCvAnalyzerScreen
          initialTab="all"
          filterJobId={filterJobId}
          onInviteForInterview={inviteForInterview}
        />
      );
      break;
    case 'cv_analyzer':
    case 'eligible_cvs':
      title = 'CV Analyzer';
      body = (
        <HrCvAnalyzerScreen
          initialTab="eligible"
          onInviteForInterview={inviteForInterview}
        />
      );
      break;
    case 'rejected_cvs':
      title = 'Rejected CVs';
      body = (
        <HrCvAnalyzerScreen
          initialTab="rejected"
          onInviteForInterview={inviteForInterview}
        />
      );
      break;
    case 'pending_review':
      title = 'Pending Review';
      body = (
        <HrCvAnalyzerScreen
          initialTab="pending"
          onInviteForInterview={inviteForInterview}
        />
      );
      break;
    case 'manual_audit':
      title = 'Manual Audit';
      body = <HrManualAuditScreen onInviteForInterview={inviteForInterview} />;
      break;
    case 'ai_interviews':
      title = 'AI Interviews';
      body = <HrInterviewsScreen preselectedApplicationId={interviewAppId} />;
      break;
    case 'interview_results':
      title = 'Interview Results';
      body = <HrInterviewResultsScreen />;
      break;
    case 'notifications':
      title = 'Notifications';
      body = <NotificationsScreen isHr={true} onNavigate={go} />;
      break;
    case 'settings':
      title = 'Settings';
      body = <SettingsScreen />;
      break;
    default:
      title = 'HR Dashboard';
      body = <HrDashboardScreen onNavigate={go} />;
  }

  return (
    <AppShell
      title={title}
      activeKey={active}
      navItems={HR_NAV}
      onSelect={go}
      body={body}
      onOpenNotifications={() => go('notifications')}
      isHr
    />
  );
}
