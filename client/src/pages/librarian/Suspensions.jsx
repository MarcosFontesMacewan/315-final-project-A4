import { useState } from 'react';
import { useData } from '../../context/DataContext';
import DataStatus from '../../components/common/DataStatus';

export default function Suspensions() {
  const { members, unsuspendMember, loading, loadError } = useData();
  const [notice, setNotice] = useState('');
  const suspendedMembers = members.filter((member) => member.status === 'Suspended');

  async function handleUnsuspend(memberId) {
    const result = await unsuspendMember(memberId);
    setNotice({ kind: result.ok ? 'ok' : 'error', text: result.ok ? 'Suspension lifted.' : result.reason });
  }

  return (
    <div className="page">
      <h1>Lift Suspensions</h1>
      <hr className="divider" />
      <DataStatus loading={loading} error={loadError} />
      {notice && <p className={`notice notice-${notice.kind}`} role="status">{notice.text}</p>}
      {!loading && !loadError && suspendedMembers.length === 0 ? (
        <p className="empty-state">There are no suspended members at this time.</p>
      ) : (
        <div className="suspensions-grid">
          {suspendedMembers.map((member) => (
            <div key={member.id} className="suspension-card">
              <img src="/person.png" alt="Member avatar" className="member-avatar" />
              <h3 className="member-name">{member.firstName} {member.lastName}</h3>
              <p className="member-id">ID: {member.id}</p>
              <p className="member-status suspended">Status: Suspended</p>
              <button className="btn btn-primary" style={{ marginTop: '10px' }}
                onClick={() => handleUnsuspend(member.id)}>
                Lift Suspension
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}