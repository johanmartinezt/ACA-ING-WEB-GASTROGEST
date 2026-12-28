import React, { useEffect, useState } from 'react';
import { api } from './api';
import Sidebar, { navigationFor } from './components/layout/Sidebar';
import Topbar from './components/layout/Topbar';
import Dashboard from './features/dashboard/DashboardPage';
import ReservationsPage, { ReservationModal } from './features/reservations/ReservationsPage';
import ReservationDetail from './features/reservations/ReservationDetail';
import { emptyReservation } from './features/reservations/options';
import TasksPage, { TaskModal } from './features/tasks/TasksPage';
import MenuPage from './features/menu/MenuPage';
import UsersPage from './features/users/UsersPage';
import AuthPage from './features/auth/AuthPage';
import AccountPage from './features/auth/AccountPage';

function App() {
  const [user, setUser] = useState(undefined);
  const [reservations, setReservations] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [users, setUsers] = useState([]);
  const [cancellationRequests, setCancellationRequests] = useState([]);
  const [activePage, setActivePage] = useState('inicio');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [reservationModal, setReservationModal] = useState(null);
  const [reservationDetailId, setReservationDetailId] = useState(null);
  const [taskModal, setTaskModal] = useState(null);
  const [toast, setToast] = useState('');

  const notify = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 2600);
  };

  const refresh = async (currentUser = user) => {
    const staff = currentUser.role !== 'cliente';
    const manager = ['administrador', 'superadmin'].includes(currentUser.role);
    const [nextReservations, nextTasks, nextUsers, nextCancellations] = await Promise.all([
      api.reservations(),
      staff ? api.tasks() : Promise.resolve([]),
      manager ? api.users() : Promise.resolve([]),
      api.cancellationRequests(),
    ]);
    setReservations(nextReservations);
    setTasks(nextTasks);
    setUsers(nextUsers);
    setCancellationRequests(nextCancellations);
  };

  useEffect(() => {
    api.me().then((currentUser) => {
      setUser(currentUser);
      setActivePage(currentUser.role === 'cliente' ? 'reservas' : 'inicio');
      refresh(currentUser).catch((error) => notify(error.message));
    }).catch((error) => {
      if (error.status !== 401) notify(error.message);
      setUser(null);
    });
  }, []);

  const authenticated = (currentUser) => {
    setUser(currentUser);
    setActivePage(currentUser.role === 'cliente' ? 'reservas' : 'inicio');
    refresh(currentUser).catch((error) => notify(error.message));
  };

  const logout = async () => {
    try {
      await api.logout();
      setUser(null);
      setReservations([]);
      setTasks([]);
      setUsers([]);
      setCancellationRequests([]);
      setMobileNavOpen(false);
    } catch (error) {
      notify(error.message);
    }
  };

  const goTo = (page) => {
    if (!navigationFor(user.role).some((item) => item.id === page)) return;
    setActivePage(page);
    setMobileNavOpen(false);
  };

  const saveReservation = async (value) => {
    try {
      await api.saveReservation(value);
      await refresh();
      setReservationModal(null);
      notify(value.id ? 'Reserva actualizada' : 'Reserva guardada');
      return '';
    } catch (error) {
      return error.message;
    }
  };

  const cancelReservation = async (id) => {
    if (!['cliente', 'superadmin'].includes(user.role)) {
      notify('No tienes permiso para solicitar la cancelación.');
      return;
    }

    try {
      await api.requestCancellation(id);
      await refresh();
      notify('Solicitud de cancelación enviada');
    } catch (error) {
      notify(error.message);
    }
  };

  const approveCancellation = async (id, value) => {
    try {
      await api.approveCancellation(id, value);
      await refresh();
      notify('Cancelación aprobada');
      return '';
    } catch (error) {
      return error.message;
    }
  };

  const saveTask = async (value) => {
    try {
      await api.saveTask(value);
      await refresh();
      setTaskModal(null);
      notify(value.id ? 'Tarea actualizada' : 'Tarea creada');
      return '';
    } catch (error) {
      return error.message;
    }
  };

  const updateTaskStatus = async (id, status) => {
    const task = tasks.find((item) => item.id === id);
    if (!task) return;
    try {
      await api.saveTask({ ...task, status });
      await refresh();
    } catch (error) {
      notify(error.message);
    }
  };

  const requestTaskCompletion = async (id) => {
    try {
      await api.requestTaskCompletion(id);
      await refresh();
      notify('Finalización enviada para revisión');
    } catch (error) {
      notify(error.message);
    }
  };

  const reviewTaskCompletion = async (id, approved) => {
    try {
      await api.reviewTaskCompletion(id, approved);
      await refresh();
      notify(approved ? 'Tarea confirmada' : 'Tarea devuelta al empleado');
    } catch (error) {
      notify(error.message);
    }
  };

  const completeReservation = async (id) => {
    try {
      const reservation = await api.reservation(id);
      await api.saveReservation({ ...reservation, status: 'Completada' });
      await refresh();
      setReservationDetailId(null);
      notify('Reserva completada');
      return '';
    } catch (error) {
      return error.message;
    }
  };

  const deleteTask = async (id) => {
    try {
      await api.deleteTask(id);
      await refresh();
      notify('Tarea eliminada');
    } catch (error) {
      notify(error.message);
    }
  };

  const reassignTask = async (id, userId) => {
    try {
      await api.reassignTask(id, userId);
      await refresh();
      notify('Tarea reasignada');
      return '';
    } catch (error) {
      return error.message;
    }
  };

  if (user === undefined) return <div className="loading-page">Cargando GastroGest...</div>;
  if (!user) return <AuthPage onAuthenticated={authenticated} />;

  return <div className="app-shell">
    <Sidebar activePage={activePage} tasks={tasks} user={user} mobileNavOpen={mobileNavOpen} onNavigate={goTo} onClose={() => setMobileNavOpen(false)} onLogout={logout} />
    <div className="main-column">
      <Topbar activePage={activePage} user={user} onOpenNav={() => setMobileNavOpen(true)} />
      <main className="content-area">
        {activePage === 'inicio' && user.role !== 'cliente' && <Dashboard reservations={reservations} tasks={tasks} users={users} user={user} onNavigate={goTo} onRefresh={() => refresh()} onReservationDetail={setReservationDetailId} onNewReservation={() => setReservationModal(emptyReservation(user))} />}
        {activePage === 'reservas' && <ReservationsPage reservations={reservations} cancellationRequests={cancellationRequests} user={user} onRefresh={() => refresh()} onNew={() => setReservationModal(emptyReservation(user))} onDetail={setReservationDetailId} onEdit={(item) => setReservationModal({ ...item })} onCancel={cancelReservation} onApproveCancellation={approveCancellation} />}
        {activePage === 'tareas' && user.role !== 'cliente' && <TasksPage tasks={tasks} reservations={reservations} user={user} users={users} onRefresh={() => refresh()} onNew={() => setTaskModal({ title: '', assignedUserId: '', reservationId: '' })} onEdit={(item) => setTaskModal({ ...item })} onStatus={updateTaskStatus} onDelete={deleteTask} onReassign={reassignTask} onRequestCompletion={requestTaskCompletion} onReviewCompletion={reviewTaskCompletion} onReservationDetail={setReservationDetailId} />}
        {activePage === 'menu' && <MenuPage user={user} reservations={reservations} onNavigate={goTo} onCatalogChanged={() => refresh()} />}
        {activePage === 'cuenta' && <AccountPage user={user} onUpdated={(updated) => { setUser(updated); refresh(updated).catch((issue) => notify(issue.message)); }} />}
        {activePage === 'usuarios' && ['administrador', 'superadmin'].includes(user.role) && <UsersPage user={user} users={users} tasks={tasks} onRefresh={() => refresh(user)} />}
      </main>
    </div>
    {reservationModal && <ReservationModal value={reservationModal} user={user} onClose={() => setReservationModal(null)} onSave={saveReservation} />}
    {reservationDetailId && <ReservationDetail id={reservationDetailId} user={user} onComplete={completeReservation} onClose={() => setReservationDetailId(null)} />}
    {taskModal && <TaskModal value={taskModal} users={users} reservations={reservations.filter((item) => item.status !== 'Cancelada' && item.status !== 'No asistió' || item.id === taskModal.reservationId)} onClose={() => setTaskModal(null)} onSave={saveTask} />}
    {toast && <div className="toast" role="status">{toast}</div>}
  </div>;
}

export default App;
