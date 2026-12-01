import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { request } from '../api/http';
import { useAuth } from './AuthContext';
import { feeOwed } from '../utils/businessRules';
import { todayString } from '../utils/dates';

const DataContext = createContext(null);

export function DataProvider({ children }) {
  const { user } = useAuth();
  const [members, setMembers] = useState([]);
  const [books, setBooks] = useState([]);
  const [copies, setCopies] = useState([]);
  const [loans, setLoans] = useState([]);
  const [requests, setRequests] = useState([]);
  const [renewals, setRenewals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState(null);

  const clearData = useCallback(() => {
    setMembers([]);
    setBooks([]);
    setCopies([]);
    setLoans([]);
    setRequests([]);
    setRenewals([]);
  }, []);

  const refresh = useCallback(async () => {
    if (!user) {
      clearData();
      setLoadError(null);
      setLoading(false);
      return { ok: true };
    }

    setLoading(true);
    setLoadError(null);
    const tasks = [
      request('GET', '/books'),
      request('GET', '/copies'),
      request('GET', '/loans'),
      request('GET', '/requests'),
      request('GET', '/renewals'),
    ];
    if (user.role === 'librarian') tasks.push(request('GET', '/members'));

    const results = await Promise.all(tasks);
    const failed = results.find((result) => !result.ok);
    if (failed) {
      setLoadError(failed.reason);
      setLoading(false);
      return failed;
    }

    const [bookResult, copyResult, loanResult, requestResult, renewalResult, memberResult] = results;
    setBooks(bookResult.books || []);
    setCopies(copyResult.copies || []);
    setLoans(loanResult.loans || []);
    setRequests(requestResult.requests || []);
    setRenewals(renewalResult.renewals || []);
    setMembers(memberResult?.members || []);
    setLoading(false);
    return { ok: true };
  }, [user, clearData]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function availableCopies(bookId) {
    return copies.filter((copy) => copy.bookId === bookId && copy.status === 'Available');
  }

  function activeLoansForMember(memberId) {
    return loans.filter((loan) => loan.memberId === memberId && loan.status === 'Active');
  }

  function hasUnpaidFees(memberId) {
    return loans.some((loan) => loan.memberId === memberId && feeOwed(loan, todayString()) > 0);
  }

  function canBorrow(memberId) {
    const member = members.find((item) => item.id === memberId) || (user?.id === memberId ? user : null);
    return Boolean(member && member.status === 'Active'
      && activeLoansForMember(memberId).length < 5 && !hasUnpaidFees(memberId));
  }

  async function perform(method, path, body) {
    const result = await request(method, path, body);
    if (result.ok) await refresh();
    return result;
  }

  const value = {
    members, books, copies, loans, requests, renewals, loading, loadError, refresh,
    availableCopies, activeLoansForMember, hasUnpaidFees, canBorrow,
    borrowBook: (bookId) => perform('POST', '/requests', { bookId }),
    renewLoan: (loanId, extraDays) => perform('POST', '/renewals', { loanId, extraDays }),
    payFee: (loanId) => perform('POST', `/loans/${encodeURIComponent(loanId)}/payments`),
    addBook: (fields, copiesCount = 1) => perform('POST', '/books', { ...fields, copies: copiesCount }),
    updateBook: (bookId, fields) => perform('PUT', `/books/${encodeURIComponent(bookId)}`, fields),
    removeBook: (bookId) => perform('DELETE', `/books/${encodeURIComponent(bookId)}`),
    addCopy: (bookId) => perform('POST', `/books/${encodeURIComponent(bookId)}/copies`),
    setCopyStatus: (copyId, status) => perform('PUT', `/copies/${encodeURIComponent(copyId)}`, { status }),
    approveRequest: (requestId) => perform('PUT', `/requests/${encodeURIComponent(requestId)}`, { status: 'Approved' }),
    denyRequest: (requestId) => perform('PUT', `/requests/${encodeURIComponent(requestId)}`, { status: 'Denied' }),
    cancelRequest: (requestId) => perform('PUT', `/requests/${encodeURIComponent(requestId)}`, { status: 'Cancelled' }),
    returnLoan: (loanId) => perform('PUT', `/loans/${encodeURIComponent(loanId)}`, { status: 'Returned' }),
    approveRenewal: (renewalId) => perform('PUT', `/renewals/${encodeURIComponent(renewalId)}`, { status: 'Approved' }),
    denyRenewal: (renewalId) => perform('PUT', `/renewals/${encodeURIComponent(renewalId)}`, { status: 'Denied' }),
    suspendMember: (memberId) => perform('PUT', `/members/${encodeURIComponent(memberId)}`, { status: 'Suspended' }),
    unsuspendMember: (memberId) => perform('PUT', `/members/${encodeURIComponent(memberId)}`, { status: 'Active' }),
  };

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  return useContext(DataContext);
}