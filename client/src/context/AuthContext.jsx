import { createContext, useContext, useState, useEffect } from 'react';
import { request } from '../api/http';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null); // { role: 'member'|'librarian', ...user }
  const [checking, setChecking] = useState(true); // true until GET /api/me has answered

  // On page load: the browser still has the session cookie, so ask the server who this is
  useEffect(() => {
    request('GET', '/me').then((res) => {
      if (res.ok) setUser(res.user);
      setChecking(false);
    });
  }, []);

  // POST /api/login. The server answers { user } and sets the session cookie
  async function login(body) {
    const res = await request('POST', '/login', body);
    if (!res.ok) return { ok: false, error: res.reason };
    setUser(res.user);
    return { ok: true };
  }

  function loginMember(email, password) {
    return login({ role: 'member', email, password });
  }

  function loginLibrarian(username, password) {
    return login({ role: 'librarian', username, password });
  }

   async function registerMember({ firstName, lastName, email, password }) {
    const res = await request('POST', '/register', { 
      firstName, 
      lastName, 
      email, 
      password 
    });
    
    if (!res.ok) return { ok: false, error: res.reason };
    setUser(res.user);
    return { ok: true };
  }

  // POST /api/logout ends the session on the server, then the user is cleared here
  async function logout() {
    await request('POST', '/logout');
    setUser(null);
  }

  return (
    <AuthContext.Provider value={{ user, checking, loginMember, loginLibrarian, registerMember, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() { return useContext(AuthContext); }