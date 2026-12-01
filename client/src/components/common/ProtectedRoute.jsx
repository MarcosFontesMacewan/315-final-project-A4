import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedRoute({ role }) {
  const { user, checking } = useAuth();
  if (checking) return <div className="page"><p>Checking your session...</p></div>;
  if (!user) return <Navigate to={role === 'librarian' ? '/librarian' : '/'} replace />;
  if (user.role !== role) return <Navigate to={user.role === 'librarian' ? '/librarian/home' : '/home'} replace />;
  return <Outlet />;
}