import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { useAuth } from './lib/auth';
import type { Role } from './lib/types';
import Layout from './components/Layout';
import Entry from './pages/Entry';
import Register from './pages/Register';
import Pending from './pages/Pending';
import Dashboard from './pages/Dashboard';
import Candidates from './pages/Candidates';
import CandidateDetail from './pages/CandidateDetail';
import Vacancies from './pages/Vacancies';
import Campaigns from './pages/Campaigns';
import UsersPage from './pages/Users';
import Criteria from './pages/Criteria';
import Texts from './pages/Texts';
import Design from './pages/Design';

function Guard({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { session, profile, loading, can } = useAuth();
  const { t } = useTranslation();
  if (loading) return <div className="p-10 text-center text-slate-500">{t('common.loading')}</div>;
  if (!session) return <Navigate to="/?tab=hr" replace />;
  if (!profile) return <div className="p-10 text-center text-slate-500">{t('common.loading')}</div>;
  if (!profile.role || !profile.is_active) return <Pending />;
  if (roles && !can(...roles)) return <Navigate to="/admin" replace />;
  return <>{children}</>;
}

const SA: Role[] = ['super_admin'];
const MGR: Role[] = ['super_admin', 'hr_manager'];

export default function App() {
  const { t } = useTranslation();
  return (
    <Routes>
      <Route path="/" element={<Entry />} />
      <Route path="/register" element={<Register />} />
      <Route path="/login" element={<Navigate to="/?tab=hr" replace />} />
      <Route path="/admin" element={<Guard><Layout /></Guard>}>
        <Route index element={<Dashboard />} />
        <Route path="candidates" element={<Candidates />} />
        <Route path="candidates/:id" element={<CandidateDetail />} />
        <Route path="vacancies" element={<Guard roles={MGR}><Vacancies /></Guard>} />
        <Route path="campaigns" element={<Guard roles={MGR}><Campaigns /></Guard>} />
        <Route path="criteria" element={<Guard roles={MGR}><Criteria /></Guard>} />
        <Route path="users" element={<Guard roles={SA}><UsersPage /></Guard>} />
        <Route path="texts" element={<Guard roles={SA}><Texts /></Guard>} />
        <Route path="design" element={<Guard roles={SA}><Design /></Guard>} />
      </Route>
      <Route path="*" element={<div className="p-10 text-center">{t('notFound')}</div>} />
    </Routes>
  );
}
