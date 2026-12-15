import { Navigate, Outlet, useLocation } from 'react-router-dom';
import Spinner from '../components/Spinner.jsx';
import { useAuth } from './AuthContext.jsx';

export default function ProtectedRoute() {
  const { status, sessionExpired } = useAuth();
  const location = useLocation();

  if (status === 'loading') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <Spinner label="Checking your session" />
      </div>
    );
  }

  if (status !== 'authenticated') {
    const next = `${location.pathname}${location.search}${location.hash}`;
    const params = new URLSearchParams({ next });
    return (
      <Navigate
        to={{ pathname: '/login', search: `?${params.toString()}` }}
        state={sessionExpired ? { sessionExpired: true } : undefined}
        replace
      />
    );
  }

  return <Outlet />;
}
