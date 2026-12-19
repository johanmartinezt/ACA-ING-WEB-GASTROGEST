async function request(path, options) {
  const response = await fetch(`/api${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options?.headers },
  });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || 'No se pudo conectar con el servidor.');
  }
  return response.status === 204 ? null : response.json();
}

export const api = {
  reservations: () => request('/reservations'),
  tasks: () => request('/tasks'),
  saveReservation: (value) => request(`/reservations${value.id ? `/${value.id}` : ''}`, {
    method: value.id ? 'PUT' : 'POST', body: JSON.stringify(value),
  }),
  cancelReservation: (id) => request(`/reservations/${id}`, { method: 'DELETE' }),
  saveTask: (value) => request(`/tasks${value.id ? `/${value.id}` : ''}`, {
    method: value.id ? 'PUT' : 'POST', body: JSON.stringify(value),
  }),
  deleteTask: (id) => request(`/tasks/${id}`, { method: 'DELETE' }),
};
