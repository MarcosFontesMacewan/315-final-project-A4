import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useData } from '../../context/DataContext';
import { addDays } from '../../utils/dates';
import { bookForLoan, renewalDaysError } from '../../utils/businessRules';
import FormField from '../../components/forms/FormField';
import DataStatus from '../../components/common/DataStatus';
import '../../styles/forms.css';

export default function RenewalRequest() {
  const { user } = useAuth();
  const { books, copies, loans, renewLoan, loading, loadError } = useData();
  const navigate = useNavigate();
  const [loanId, setLoanId] = useState('');
  const [days, setDays] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const myLoans = loans.filter((loan) => loan.memberId === user?.id && loan.status === 'Active');
  const selected = myLoans.find((loan) => loan.id === loanId);
  const extraDays = days.trim() === '' ? NaN : Number(days);
  const daysProblem = renewalDaysError(extraDays);
  const newDue = selected && !daysProblem ? addDays(selected.expectedReturnDate, extraDays) : null;

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setError('');
    const result = await renewLoan(loanId, extraDays);
    setSubmitting(false);
    if (!result.ok) return setError(result.reason);
    const title = bookForLoan(selected, copies, books)?.title || 'your book';
    navigate('/home/rentals', { state: { notice: `Renewal requested for "${title}".` } });
  }

  if (!user) return <div className="form-page"><p>Please <Link to="/">log in</Link> first.</p></div>;

  return (
    <div className="form-page">
      <h1>Renewal Request</h1>
      <DataStatus loading={loading} error={loadError} />
      <form className="form-card" onSubmit={handleSubmit}>
        <FormField label="Book to renew" error={error}>
          <select value={loanId} onChange={(event) => { setLoanId(event.target.value); setError(''); }}>
            <option value="">Pick a book</option>
            {myLoans.map((loan) => (
              <option key={loan.id} value={loan.id}>
                {bookForLoan(loan, copies, books)?.title || loan.id} (due {loan.expectedReturnDate})
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Extra days (1 to 14)" error={days !== '' ? daysProblem : null}>
          <input type="number" min="1" max="14" value={days}
            onChange={(event) => setDays(event.target.value)} />
        </FormField>
        {selected && newDue && (
          <div className="form-summary">
            <p>Current due date: {selected.expectedReturnDate}</p>
            <p><strong>New due date, if approved: {newDue}</strong></p>
          </div>
        )}
        <p className="form-note">Renewal eligibility is checked again by the server when you submit.</p>
        <button className="btn btn-primary" type="submit"
          disabled={loading || submitting || !selected || Boolean(daysProblem)}>
          {submitting ? 'Submitting...' : 'Submit Request'}
        </button>
      </form>
    </div>
  );
}