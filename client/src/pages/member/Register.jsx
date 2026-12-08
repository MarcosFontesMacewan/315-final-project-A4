import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function Register() {
  const { registerMember } = useAuth();
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const navigate = useNavigate();

  async function handleSubmit(e) {
    e.preventDefault();
    const res = await registerMember({ firstName, lastName, email, password });
    
    if (!res.ok) {
      setError(res.error);
    } else {
      navigate('/home'); // Send them to the home page upon success
    }
  }

  return (
    <div className="auth-page">
      <form className="auth-card" onSubmit={handleSubmit}>
        <h1>Create an Account</h1>
        {error && <p className="error">{error}</p>}
        
        
        <input type="text" placeholder="First Name" value={firstName}
                onChange={(e) => setFirstName(e.target.value)} required style={{ flex: 1 }} />
        <input type="text" placeholder="Last Name" value={lastName}
                 onChange={(e) => setLastName(e.target.value)} required style={{ flex: 1 }} />

        <input type="email" placeholder="Email" value={email}
               onChange={(e) => setEmail(e.target.value)} required />
        <input type="password" placeholder="Password" value={password}
               onChange={(e) => setPassword(e.target.value)} required />
               
        <button type="submit">Register</button>
        
        <Link to="/">Already have an account? Log in</Link>
      </form>
    </div>
  );
}   