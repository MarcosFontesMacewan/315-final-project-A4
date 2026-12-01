import { Outlet, Navigate } from 'react-router-dom';
import NavBar from '../ui/NavBar';
import { useAuth } from '../../context/AuthContext';

export default function Layout({ librarian = false }) {

  const { user, checking } = useAuth();
  // Wait for the answer of GET /api/me, so a refresh does not send the user to the login page
  if (checking) return <p>Loading...</p>;
  // Business rule said that all pages needs a login
  const role = librarian ? 'librarian' : 'member';
  if (!user || user.role !== role) {
    return <Navigate to={librarian ? '/librarian' : '/'} replace />;
  }

  return (
    <div className="app-shell">
      <NavBar librarian={librarian} />
      <main className="page-content">
        <Outlet />
      </main>
    </div>
  );
}