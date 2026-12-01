const { daysBetween, addDays } = require('./dates');

//  All numbers used by the library rules
const RULES = {
    MAX_ACTIVE_LOANS: 5,
    LOAN_DAYS: 21,
    NEW_RELEASE_LOAN_DAYS: 7,
    NEW_RELEASE_WINDOW_DAYS: 30,
    RENEW_MAX_DAYS: 14,
    SUSPEND_AFTER_DAYS: 30,
    FEE_FIRST_DAY: 10, // in whole dollars
    FEE_PER_EXTRA_DAY: 1,
};

//  A book is a "new release" for 30 days after its publish date
function isNewRelease(book, onDate) {
    const age = daysBetween(book.publishDate, onDate);
    return age >= 0 && age <= RULES.NEW_RELEASE_WINDOW_DAYS;
}

//  Loan length rule: 7 days for a new release, 21 days for the others
function loanDaysFor(book, onDate) {
    return isNewRelease(book, onDate) ? RULES.NEW_RELEASE_LOAN_DAYS : RULES.LOAN_DAYS;
}

//  Returns the number of days that the member has missed from the due date
function daysOverdue(loan, today) {
    const end = loan.actualReturnDate ?? today;
    return Math.max(0, daysBetween(loan.expectedReturnDate, end));
}

//  Day 1 = $10, then +$1 for each extra day
function lateFee(days) {
    if (days <= 0) return 0;
    return RULES.FEE_FIRST_DAY + (days - 1) * RULES.FEE_PER_EXTRA_DAY;
}

//  What the member owes now
function feeOwed(loan, today) {
    if (loan.feeStatus === 'Paid') return 0;
    return lateFee(daysOverdue(loan, today));
}

//  Returns an error message when the renewal days are not a whole number from 1 to 14
function renewalDaysError(extraDays) {
    if (!Number.isInteger(extraDays) || extraDays < 1 || extraDays > RULES.RENEW_MAX_DAYS) {
        return 'Enter a whole number from 1 to 14.';
    }
    return null;
}

//  Late fee from plain dates
function feeForDates(expectedReturnDate, actualReturnDate, feeStatus) {
    if (feeStatus === 'Paid') {
        return 0;
    }
    return lateFee(Math.max(0, daysBetween(expectedReturnDate, actualReturnDate)));
}
  
//  New due date after a renewal
function dueDateAfterRenewal(expectedReturnDate, extraDays) {
    return addDays(expectedReturnDate, extraDays);
}

//  For active loan that is more than 30 days late
function shouldSuspend(loan, today) {
    return loan.status === 'Active' && daysOverdue(loan, today) > RULES.SUSPEND_AFTER_DAYS;
}

module.exports = {
    RULES, isNewRelease, loanDaysFor, daysOverdue, lateFee, feeOwed,
    renewalDaysError, feeForDates, dueDateAfterRenewal, shouldSuspend,
};