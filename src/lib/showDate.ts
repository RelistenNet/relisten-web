import { endOfMonth, format, isValid, parseISO } from 'date-fns';

export function completeShowDate(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = parseISO(date);
  return isValid(parsed) ? parsed : null;
}

// A partial date represents every day in the known month or year.
export function showDateRange(date: string) {
  const parts = date.split('-');
  if (parts.length > 3) return null;

  while (parts.length > 1 && ['XX', 'xx', '00'].includes(parts[parts.length - 1])) {
    parts.pop();
  }

  const [year, month = '01', day = '01'] = parts;
  const first = `${year}-${month}-${day}`;
  const parsed = completeShowDate(first);
  if (!parsed) return null;

  if (parts.length === 1) return { first, last: `${year}-12-31` };
  if (parts.length === 2) return { first, last: format(endOfMonth(parsed), 'yyyy-MM-dd') };
  return { first, last: first };
}
