import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { IsDobleOptIn } from './parameters';
import EmailNotVerifiedModal from '../features/login/components/EmailNotVerifiedModal';
import { clearSession, getSession } from '../services/auth';

type ProtectedRouteProps = {
  allowedRoles?: string[];
  children?: ReactNode;
};

export default function ProtectedRoute({ allowedRoles, children }: ProtectedRouteProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const session = getSession();

  if (!session) {
    return (
      <Navigate
        to="/login"
        replace
        state={{ from: `${location.pathname}${location.search}` }}
      />
    );
  }

  const isAdminRole = Boolean(session.user.is_admin) || session.user.role === 'administrador';
  const requiresValidation = !isAdminRole && (session.user.requires_email_validation ?? IsDobleOptIn);
  if (requiresValidation && session.user.is_verified !== true) {
    return (
      <EmailNotVerifiedModal
        onClose={() => {
          clearSession();
          navigate('/login', { replace: true });
        }}
      />
    );
  }

  const isAdmin = Boolean(session.user.is_admin) || session.user.role === 'administrador';
  if (allowedRoles && allowedRoles.length > 0 && !isAdmin && !allowedRoles.includes(session.user.role)) {
    return <Navigate to="/app/home" replace />;
  }

  return children ? <>{children}</> : <Outlet />;
}
