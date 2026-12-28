export const DECOR_OPTIONS = ['Globos', 'Flores', 'Luces', 'Mantel especial'];

export const reservationTimeOptions = (type) => {
  const lastMinute = type === 'Mesa' ? 18 * 60 : 20 * 60 + 45;
  const options = [];

  for (let minute = 10 * 60; minute <= lastMinute; minute += 15) {
    const hour = String(Math.floor(minute / 60)).padStart(2, '0');
    const rest = String(minute % 60).padStart(2, '0');
    options.push(`${hour}:${rest}`);
  }

  return options;
};

const BUSINESS_TIME_ZONE = 'America/Bogota';

export const todayBusinessDate = () => {
  const dateParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: BUSINESS_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());

  const parts = Object.fromEntries(
    dateParts.map(({ type, value }) => [type, value]),
  );

  return `${parts.year}-${parts.month}-${parts.day}`;
};

export const emptyReservation = (user) => ({
  name: user?.role === 'cliente' ? user.name : '',
  phone: user?.role === 'cliente' ? user.phone : '',
  date: '',
  time: '',
  guests: '',
  type: 'Mesa',
  resource: '',
  decorations: [],
  menuItems: [],
  notes: '',
  status: 'Pendiente',
});
