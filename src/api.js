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
  catalog: (date) => request(`/catalog${date ? `?date=${encodeURIComponent(date)}` : ''}`),
  saveDailyLimit: (id, date, limit) => request(`/catalog/${id}/daily-limit`, {
    method: 'PUT', body: JSON.stringify({ date, limit }),
  }),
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
  setUserArea: (id, area) => request(`/users/${id}/area`, { method: 'PATCH', body: JSON.stringify({ area }) }),
  reassignTask: (id, userId) => request(`/tasks/${id}/assignee`, { method: 'PATCH', body: JSON.stringify({ userId }) }),
  requestTaskCompletion: (id) => request(`/tasks/${id}/request-completion`, { method: 'PATCH' }),
  reviewTaskCompletion: (id, approved) => request(`/tasks/${id}/review-completion`, { method: 'PATCH', body: JSON.stringify({ approved }) }),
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
  cancellationRequests: () => request('/cancellation-requests'),
  requestCancellation: (id) => request(`/reservations/${id}/cancellation-request`, { method: 'POST' }),
  approveCancellation: (id, value) => request(`/cancellation-requests/${id}/approve`, {
    method: 'POST', body: JSON.stringify(value),
  }),
  saveTask: (value) => {
    const path = value.id ? `/tasks/${value.id}` : '/tasks';

    return request(path, {
      method: value.id ? 'PUT' : 'POST',
      body: JSON.stringify(value),
    });
  },
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),
};
