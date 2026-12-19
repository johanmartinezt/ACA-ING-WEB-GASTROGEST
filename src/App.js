import React, { useState } from 'react';
import Sidebar from './components/layout/Sidebar';
import Topbar from './components/layout/Topbar';
import Dashboard from './features/dashboard/DashboardPage';
import ReservationsPage, { ReservationModal } from './features/reservations/ReservationsPage';
import { emptyReservation } from './features/reservations/options';
import TasksPage, { TaskModal } from './features/tasks/TasksPage';
import MenuPage from './features/menu/MenuPage';

function App() {
  // Estado temporal en memoria: la API local y la persistencia se incorporarán después.
  const [reservations, setReservations] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activePage, setActivePage] = useState('inicio');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [reservationModal, setReservationModal] = useState(null);
  const [taskModal, setTaskModal] = useState(null);
  const [toast, setToast] = useState('');

  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(''), 2600); };
  const goTo = (page) => { setActivePage(page); setMobileNavOpen(false); };
  const saveReservation = (value) => {
    const collision = reservations.some((item) => item.id !== value.id && item.status !== 'Cancelada' && item.type === value.type && item.resource === value.resource && item.date === value.date && item.time === value.time);
    if (collision) return 'Ya existe una reserva activa para este recurso en esa fecha y hora.';
    if (value.id) setReservations((items) => items.map((item) => item.id === value.id ? value : item));
    else setReservations((items) => [{ ...value, id: String(Date.now()) }, ...items]);
    setReservationModal(null);
    notify(value.id ? 'Reserva actualizada' : 'Reserva guardada');
    return '';
  };
  const cancelReservation = (id) => { setReservations((items) => items.map((item) => item.id === id ? { ...item, status: 'Cancelada' } : item)); notify('Reserva cancelada'); };
  const saveTask = (value) => {
    if (value.id) setTasks((items) => items.map((item) => item.id === value.id ? value : item));
    else setTasks((items) => [{ ...value, id: String(Date.now()), status: 'Pendiente' }, ...items]);
    setTaskModal(null);
    notify(value.id ? 'Tarea actualizada' : 'Tarea creada');
  };
  const updateTaskStatus = (id, status) => setTasks((items) => items.map((item) => item.id === id ? { ...item, status } : item));
  const deleteTask = (id) => { setTasks((items) => items.filter((item) => item.id !== id)); notify('Tarea eliminada'); };

  return <div className="app-shell">
    <Sidebar activePage={activePage} tasks={tasks} mobileNavOpen={mobileNavOpen} onNavigate={goTo} onClose={() => setMobileNavOpen(false)} />
    <div className="main-column">
      <Topbar activePage={activePage} onOpenNav={() => setMobileNavOpen(true)} />
      <main className="content-area">
        {activePage === 'inicio' && <Dashboard reservations={reservations} tasks={tasks} onNavigate={goTo} onNewReservation={() => setReservationModal(emptyReservation())} />}
        {activePage === 'reservas' && <ReservationsPage reservations={reservations} onNew={() => setReservationModal(emptyReservation())} onEdit={(item) => setReservationModal({ ...item })} onCancel={cancelReservation} />}
        {activePage === 'tareas' && <TasksPage tasks={tasks} reservations={reservations} onNew={() => setTaskModal({ title: '', responsible: '', reservationId: '' })} onEdit={(item) => setTaskModal({ ...item })} onStatus={updateTaskStatus} onDelete={deleteTask} />}
        {activePage === 'menu' && <MenuPage />}
      </main>
    </div>
    {reservationModal && <ReservationModal value={reservationModal} onClose={() => setReservationModal(null)} onSave={saveReservation} />}
    {taskModal && <TaskModal value={taskModal} reservations={reservations.filter((item) => item.status !== 'Cancelada')} onClose={() => setTaskModal(null)} onSave={saveTask} />}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}

export default App;
