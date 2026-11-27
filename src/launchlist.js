// 1.9.3.1: the launch list count for the Command center. Counts only; the emails never leave the database.
import { LAUNCH_AT } from '../site/public/launch/countdown.js';

const DAY = 86400000, PKT = 5 * 3600000;

// The start of the Pakistan day that holds `now`, minus `daysBack` days, as an ISO string (the form created_at uses).
export function pktDayStart(now, daysBack = 0) {
  const local = now + PKT;
  return new Date(local - (local % DAY) - PKT - daysBack * DAY).toISOString();
}

const n = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0);

export function launchSummary(row, now) {
  const r = row || {}, left = LAUNCH_AT - now;
  return {
    total: n(r.total), today: n(r.today), week: n(r.week),
    latest: typeof r.latest === 'string' ? r.latest : null,
    days_left: left > 0 ? Math.ceil(left / DAY) : 0,
    launched: !(left > 0)
  };
}
