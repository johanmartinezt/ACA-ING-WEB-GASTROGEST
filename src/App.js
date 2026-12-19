import React, { useEffect, useState } from 'react';
import { api } from './api';
import Sidebar from './components/layout/Sidebar';
import Topbar from './components/layout/Topbar';
import Dashboard from './features/dashboard/DashboardPage';
import ReservationsPage, { ReservationModal } from './features/reservations/ReservationsPage';
import { emptyReservation } from './features/reservations/options';
import TasksPage, { TaskModal } from './features/tasks/TasksPage';
import MenuPage from './features/menu/MenuPage';

function App() {
  const [reservations, setReservations] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activePage, setActivePage] = useState('inicio');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [reservationModal, setReservationModal] = useState(null);
  const [taskModal, setTaskModal] = useState(null);
  const [toast, setToast] = useState('');

  const notify = (message) => { setToast(message); window.setTimeout(() => setToast(''), 2600); };
  const goTo = (page) => { setActivePage(page); setMobileNavOpen(false); };
  const refresh = async () => {
    const [nextReservations, nextTasks] = await Promise.all([api.reservations(), api.tasks()]);
    setReservations(nextReservations);
    setTasks(nextTasks);
  };
  useEffect(() => { refresh().catch((error) => notify(error.message)); }, []);
  const saveReservation = async (value) => {
    try {
      await api.saveReservation(value);
      await refresh();
      setReservationModal(null);
      notify(value.id ? 'Reserva actualizada' : 'Reserva guardada');
      return '';
    } catch (error) { return error.message; }
  };
  const cancelReservation = async (id) => {
    try { await api.cancelReservation(id); await refresh(); notify('Reserva cancelada'); }
    catch (error) { notify(error.message); }
  };
  const saveTask = async (value) => {
    try { await api.saveTask(value); await refresh(); setTaskModal(null); notify(value.id ? 'Tarea actualizada' : 'Tarea creada'); return ''; }
    catch (error) { return error.message; }
  };
  const updateTaskStatus = async (id, status) => {
    const task = tasks.find((item) => item.id === id);
    if (task) {
      try { await api.saveTask({ ...task, status }); await refresh(); }
      catch (error) { notify(error.message); }
    }
  };
  const deleteTask = async (id) => {
    try { await api.deleteTask(id); await refresh(); notify('Tarea eliminada'); }
    catch (error) { notify(error.message); }
  };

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
    {taskModal && <TaskModal value={taskModal} reservations={reservations.filter((item) => item.status !== 'Cancelada' || item.id === taskModal.reservationId)} onClose={() => setTaskModal(null)} onSave={saveTask} />}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}

export default App;
