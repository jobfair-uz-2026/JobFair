import { Navigate, Route, Routes } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';
import { useAuth } from './lib/auth';
import type { Role } from './lib/types';
import Layout from './components/Layout';
import Register from './pages/Register';
import Login from './pages/Login';
import Pending from './pages/Pending';
import Dashboard from './pages/Dashboard';
import Candidates from './pages/Candidates';
import CandidateDetail from './pages/CandidateDetail';
import Vacancies from './pages/Vacancies';
import Campaigns from './pages/Campaigns';
import UsersPage from './pages/Users';

function Guard({ children, roles }: { children: ReactNode; roles?: Role[] }) {
  const { session, profile, loading, can } = useAuth();
  const { t } = useTranslation();
  if (loading) return <div className="p-10 text-center text-slate-500">{t('common.loading')}</div>;
  if (!session) return <Navigate to="/login" replace />;
  if (!profile) return <div className="p-10 text-center text-slate-500">{t('common.loading')}</div>;
  if (!profile.role || !profile.is_active) return <Pending />;
  if (roles && !can(...roles)) return <Navigate to="/admin" replace />;
  return <>{children}</>;
}

export default function App() {
  const { t } = useTranslation();
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/register" replace />} />
      <Route path="/register" element={<Register />} />
      <Route path="/login" element={<Login />} />
      <Route path="/admin" element={<Guard><Layout /></Guard>}>
        <Route index element={<Dashboard />} />
        <Route path="candidates" element={<Candidates />} />
        <Route path="candidates/:id" element={<CandidateDetail />} />
        <Route path="vacancies" element={<Guard roles={['super_admin', 'hr_manager']}><Vacancies /></Guard>} />
        <Route path="campaigns" element={<Guard roles={['super_admin', 'hr_manager']}><Campaigns /></Guard>} />
        <Route path="users" element={<Guard roles={['super_admin']}><UsersPage /></Guard>} />
      </Route>
      <Route path="*" element={<div className="p-10 text-center">{t('notFound')}</div>} />
    </Routes>
  );
}
