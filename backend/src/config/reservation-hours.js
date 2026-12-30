const OPENING_MINUTES = 10 * 60;
const CLOSING_MINUTES = 21 * 60;
const TABLE_DURATION_MINUTES = 3 * 60;

function isWithinReservationHours(time, type) {
  const [hours, minutes] = String(time).split(':').map(Number);
  const start = hours * 60 + minutes;

  return Number.isInteger(hours) && Number.isInteger(minutes) &&
    minutes >= 0 && minutes < 60 &&
    start >= OPENING_MINUTES &&
    (type === 'Mesa'
      ? start + TABLE_DURATION_MINUTES <= CLOSING_MINUTES
      : start < CLOSING_MINUTES);
}

module.exports = { isWithinReservationHours };
