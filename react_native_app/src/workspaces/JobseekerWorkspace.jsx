import React, { useState } from 'react';
import AppShell from '../components/AppShell';
import { NotificationsProvider } from '../context/NotificationsContext';
import NotificationsScreen from '../screens/shared/NotificationsScreen';
import BrowseJobsScreen from '../screens/jobseeker/BrowseJobsScreen';
import CandidateProfileScreen from '../screens/jobseeker/CandidateProfileScreen';
import JobseekerDashboardScreen from '../screens/jobseeker/JobseekerDashboardScreen';
import JobseekerInterviewScreen from '../screens/jobseeker/JobseekerInterviewScreen';
import MyApplicationsScreen from '../screens/jobseeker/MyApplicationsScreen';
import UploadCvScreen from '../screens/jobseeker/UploadCvScreen';
import SettingsScreen from '../screens/shared/SettingsScreen';

/** Converted from the JobseekerWorkspace widget in flutter_app/lib/main.dart */
const JS_NAV = [
  {
    keyName: 'dashboard',
    label: 'Dashboard',
    icon: 'home',
    section: 'Workspace',
  },
  {
    keyName: 'browse_jobs',
    label: 'Browse Jobs',
    icon: 'work-outline',
    section: 'Workspace',
  },
  {
    keyName: 'my_applications',
    label: 'My Applications',
    icon: 'assignment',
    section: 'Workspace',
  },
  {
    keyName: 'upload_cv',
    label: 'Upload CV',
    icon: 'upload-file',
    section: 'My Resume',
  },
  {
    keyName: 'my_cv_analysis',
    label: 'My CV Analysis',
    icon: 'fact-check',
    section: 'My Resume',
  },
  {
    keyName: 'ai_interview',
    label: 'AI Interview',
    icon: 'chat-bubble-outline',
    section: 'Interviews',
  },
  {
    keyName: 'interview_history',
    label: 'Interview History',
    icon: 'history',
    section: 'Interviews',
  },
  {
    keyName: 'profile',
    label: 'My Profile',
    icon: 'person-outline',
    section: 'Account',
  },
  {
    keyName: 'notifications',
    label: 'Notifications',
    icon: 'notifications-none',
    section: 'Account',
  },
];

export default function JobseekerWorkspace() {
  return (
    <NotificationsProvider>
      <JobseekerWorkspaceBody />
    </NotificationsProvider>
  );
}

function JobseekerWorkspaceBody() {
  const [active, setActive] = useState('dashboard');
  const [applyJobId, setApplyJobId] = useState(null);

  const go = key => setActive(key);

  const applyToJob = jobId => {
    setApplyJobId(jobId);
    setActive('upload_cv');
  };

  let body;
  let title = 'Applicant Home';
  switch (active) {
    case 'browse_jobs':
      title = 'Browse Jobs';
      body = <BrowseJobsScreen onApplyJob={applyToJob} />;
      break;
    case 'upload_cv':
      title = 'Upload CV';
      body = (
        <UploadCvScreen
          preselectedJobId={applyJobId}
          onAnalysisCompleted={() => go('my_applications')}
        />
      );
      break;
    case 'my_applications':
    case 'my_cv_analysis':
      title =
        active === 'my_cv_analysis' ? 'My CV Analysis' : 'My Applications';
      body = <MyApplicationsScreen />;
      break;
    case 'ai_interview':
      title = 'AI Interview';
      body = <JobseekerInterviewScreen showHistoryOnly={false} />;
      break;
    case 'interview_history':
      title = 'Interview History';
      body = <JobseekerInterviewScreen showHistoryOnly />;
      break;
    case 'profile':
      title = 'My Profile';
      body = <CandidateProfileScreen />;
      break;
    case 'notifications':
      title = 'Notifications';
      body = <NotificationsScreen isHr={false} onNavigate={go} />;
      break;
    case 'settings':
      title = 'Settings';
      body = <SettingsScreen onEditProfile={() => go('profile')} />;
      break;
    default:
      title = 'Applicant Home';
      body = (
        <JobseekerDashboardScreen onNavigate={go} onApplyJob={applyToJob} />
      );
  }

  return (
    <AppShell
      title={title}
      activeKey={active}
      navItems={JS_NAV}
      onSelect={go}
      body={body}
      onOpenNotifications={() => go('notifications')}
      isHr={false}
    />
  );
}
