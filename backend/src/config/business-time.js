const BUSINESS_TIME_ZONE = 'America/Bogota';

const businessClock = new Intl.DateTimeFormat('en-US', {
  timeZone: BUSINESS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23',
});

function currentBusinessDateTime(now = new Date()) {
  const parts = Object.fromEntries(
    businessClock.formatToParts(now)
      .filter((part) => part.type !== 'literal')
      .map(({ type, value }) => [type, value]),
  );

  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    time: `${parts.hour}:${parts.minute}:${parts.second}`,
  };
}

function dayNumber(dateValue) {
  const [year, month, day] = String(dateValue).slice(0, 10).split('-').map(Number);
  return Date.UTC(year, month - 1, day) / 86_400_000;
}

function calendarDaysBetween(startDate, endDate) {
  return dayNumber(endDate) - dayNumber(startDate);
}

function addCalendarDays(dateValue, amount) {
  const [year, month, day] = String(dateValue).slice(0, 10).split('-').map(Number);
  const result = new Date(Date.UTC(year, month - 1, day + amount));
  return result.toISOString().slice(0, 10);
}

function isPastBusinessSchedule(dateValue, timeValue, now = currentBusinessDateTime()) {
  const date = String(dateValue).slice(0, 10);
  const time = String(timeValue).length === 5
    ? `${timeValue}:00`
    : String(timeValue);

  return date < now.date || (date === now.date && time < now.time);
}

function clientEditWindow(reservationDate, status, today = currentBusinessDateTime().date) {
  const date = String(reservationDate).slice(0, 10);
  const active = ['Pendiente', 'Confirmada'].includes(status);

  return {
    clientCanEdit: active && calendarDaysBetween(today, date) > 5,
    clientEditUntil: active ? addCalendarDays(date, -6) : null,
  };
}

module.exports = {
  currentBusinessDateTime,
  isPastBusinessSchedule,
  clientEditWindow,
};