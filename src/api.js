async function request(path, options) {
  const response = await fetch(`/api${path}`, {
    ...options,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    const error = new Error(body.error || 'No se pudo conectar con el servidor.');
    error.status = response.status;
    throw error;
  }
  return response.status === 204 ? null : response.json();
}

export const api = {
  me: () => request('/auth/me'),
  register: (value) => request('/auth/register', { method: 'POST', body: JSON.stringify(value) }),
  login: (value) => request('/auth/login', { method: 'POST', body: JSON.stringify(value) }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  changePassword: (value) => request('/auth/password', { method: 'PATCH', body: JSON.stringify(value) }),
  catalog: () => request('/catalog'),
  saveCatalogItem: (value) => {
    const path = value.id ? `/catalog/${value.id}` : '/catalog';

    return request(path, {
      method: value.id ? 'PUT' : 'POST',
      body: JSON.stringify(value),
    });
  },
  deleteCatalogItem: (id) => request(`/catalog/${id}`, { method: 'DELETE' }),
  users: () => request('/users'),
  createUser: (value) => request('/users', { method: 'POST', body: JSON.stringify(value) }),
  setUserActive: (id, active) => request(`/users/${id}/active`, { method: 'PATCH', body: JSON.stringify({ active }) }),
  reservations: () => request('/reservations'),

  reservationAvailability: (date, time, reservationId) => {
    const params = new URLSearchParams({ date, time });

    if (reservationId) {
      params.set('reservationId', reservationId);
    }

    return request(`/reservations/availability?${params.toString()}`);
  },

  reservation: (id) => request(`/reservations/${id}`),
  tasks: () => request('/tasks'),
  saveReservation: (value) => {
    const path = value.id ? `/reservations/${value.id}` : '/reservations';

    return request(path, {
      method: value.id ? 'PUT' : 'POST',
      body: JSON.stringify(value),
    });
  },
  cancelReservation: (id) => request(`/reservations/${id}`, { method: 'DELETE' }),
  saveTask: (value) => {
    const path = value.id ? `/tasks/${value.id}` : '/tasks';

    return request(path, {
      method: value.id ? 'PUT' : 'POST',
      body: JSON.stringify(value),
    });
  },
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),
};
