export const DECOR_OPTIONS = ['Globos', 'Flores', 'Luces', 'Mantel especial'];
export const TABLES = ['Mesa 1', 'Mesa 2', 'Mesa 3', 'Mesa 4', 'Mesa 5', 'Mesa 6'];
export const emptyReservation = () => ({ name: '', phone: '', date: '', time: '', guests: '', type: 'Mesa', resource: TABLES[0], decorations: [], notes: '', status: 'Pendiente' });
