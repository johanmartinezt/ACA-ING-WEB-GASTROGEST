export const DECOR_OPTIONS = ['Globos', 'Flores', 'Luces', 'Mantel especial'];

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
