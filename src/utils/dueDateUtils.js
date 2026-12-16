/**
 * Pure date utilities for evaluating issued book due dates
 * without any backend dependency.
 */

export const DUE_SOON_DAYS = 3;

export function getOffsetDateISO(daysFromToday) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + daysFromToday);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayISO() {
  return getOffsetDateISO(0);
}

/**
 * Evaluates how close an issued book's due date is to today.
 */
export function getDueStatus(dueDateStr, nearDaysThreshold = DUE_SOON_DAYS) {
  if (!dueDateStr) return null;

  const parts = String(dueDateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return null;

  const [year, month, day] = parts;
  const due = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const diffMs = due.getTime() - today.getTime();
  const daysRemaining = Math.round(diffMs / (1000 * 60 * 60 * 24));

  const isOverdue = daysRemaining < 0;
  const isDueSoon = daysRemaining >= 0 && daysRemaining <= nearDaysThreshold;

  let label = '';
  if (isOverdue) {
    const overdueDays = Math.abs(daysRemaining);
    label = `Overdue by ${overdueDays} day${overdueDays === 1 ? '' : 's'}`;
  } else if (daysRemaining === 0) {
    label = 'Due Today';
  } else if (daysRemaining === 1) {
    label = 'Due Tomorrow';
  } else {
    label = `Due in ${daysRemaining} days`;
  }

  return {
    daysRemaining,
    isOverdue,
    isDueSoon,
    label,
    formattedDate: due.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }),
  };
}
