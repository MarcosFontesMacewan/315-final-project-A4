import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useData } from '../../context/DataContext'

export default function Members() {
  const navigate = useNavigate();
  const { members, suspendMember } = useData();
  const [notice, setNotice] = useState('');

  //  Suspends one member, then shows the answer of the server (success or the reason it failed)
  async function handleSuspend(memberId) {
    const result = await suspendMember(memberId);
    setNotice({ kind: result.ok ? 'ok' : 'error', text: result.ok ? 'Member suspended.' : result.reason });
  }

  return (
    <div className="page">
      {/* Top Header Area matching wireframe */}
      <div className="members-header">
        <h1>Member List</h1>
        
        <div className="action-buttons">
          <button className="btn" onClick={() => navigate('/librarian/members/loan-request')}>
            Loan Requests
          </button>
          <button className="btn" onClick={() => navigate('/librarian/members/renewal-request')}>
            Renewal Requests
          </button>
          <button className="btn" onClick={() => navigate('/librarian/members/suspensions')}>
            View Suspensions
          </button>
        </div>
      </div>

      <hr className="divider" />

      {notice && <p className={`notice notice-${notice.kind}`}>{notice.text}</p>}

      {/* Member Grid */}
      <div className="members-grid">
        {members.map((member) => (
          <div key={member.id} className="member-card">
            {/* Default Image */}
            <img src="/person.png" alt="Member avatar" className="member-avatar" />
            
            {/* User Info */}
            <h3 className="member-name">{member.firstName} {member.lastName}</h3>
            <p className="member-id">ID: {member.id}</p>
            <p className={`member-status ${member.status.toLowerCase()}`}>
            Status: {member.status}
            </p>
            {/* Only active members can be suspended. A suspended member is lifted on the Suspensions page */}
            {member.status === 'Active' && (
              <button className="btn" onClick={() => handleSuspend(member.id)}>
                Suspend
              </button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}