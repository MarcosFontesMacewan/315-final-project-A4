// Dates are plain 'YYYY-MM-DD' strings.
// Math is done in UTC so time zones and daylight saving cannot move a day.
const MS_PER_DAY = 24*60*60*1000 // this is in milliseconds, since 1 day = 24h, 1h = 60min, 1min = 60 sec, 1 sec = 1000 millisec
//  Copy from client/src/utils/dates.js, will remove the one in client after finishing

//  Use to add days
export function addDays(dateString, days) {
    const [year, month, day] = dateString.split('-').map(Number);
    return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

//  Returns positive value if "toString" is later than "fromString"
export function daysBetween(fromString, toString) {
    const [fy, fm, fd] = fromDate.split('-').map(Number);
    const [ty, tm, td] = toDate.split('-').map(Number);
    return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / MS_PER_DAY);
}

// Returns today's date in the user's own time zone
export function todayString() {
    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

// used by mock data so there is always an overdue loan
export function daysFromToday(n) {
    return addDays(todayString(), n)
}