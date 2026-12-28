import React from 'react';
import Icon from '../../components/ui/Icon';
import { PageHeading } from '../../components/ui/Shared';

const roleNames = {
  cliente: 'Cliente', empleado: 'Empleado',
  administrador: 'Administrador', superadmin: 'Superadministrador',
};

function AccountPage({ user }) {
  const options = [
    { icon: 'edit', title: 'Datos personales', description: 'Actualizar nombre, teléfono y correo de contacto desde la cuenta.' },
    { icon: 'check', title: 'Seguridad de la cuenta', description: 'Cambiar o recuperar la contraseña mediante verificación por correo.' },
    ...(user.role === 'cliente' ? [{
      icon: 'menu', title: 'Métodos de pago',
      description: 'Administrar opciones de pago para futuras reservas y consumos.',
    }] : []),
  ];

  return <>
    <PageHeading eyebrow="PERFIL" title="Mi cuenta" description="Consulta tu información y conoce las gestiones previstas para tu cuenta." />
    <div className="account-layout">
      <section className="panel account-panel" aria-labelledby="account-profile-title">
        <div className="account-panel-heading">
          <span className="account-avatar" aria-hidden="true">{user.name.charAt(0).toUpperCase()}</span>
          <div><span className="account-eyebrow">PERFIL ACTUAL</span><h2 id="account-profile-title">{user.name}</h2><p>{roleNames[user.role]}</p></div>
        </div>
        <dl className="detail-grid">
          <div><dt>Nombre</dt><dd>{user.name}</dd></div>
          <div><dt>Correo de acceso</dt><dd>{user.email}</dd></div>
          <div><dt>Rol</dt><dd>{roleNames[user.role]}</dd></div>
          <div><dt>Teléfono</dt><dd>{user.phone || 'No registrado'}</dd></div>
        </dl>
        <p className="account-help">Estos son los datos registrados en tu cuenta. La edición del perfil aún no está disponible.</p>
      </section>

      <section className="account-services" aria-labelledby="account-services-title">
        <div className="account-services-heading"><span className="account-eyebrow">PRÓXIMAS FUNCIONES</span><h2 id="account-services-title">Gestión de la cuenta</h2><p>Estas opciones están previstas para una versión posterior y todavía no realizan cambios.</p></div>
        <div className="account-services-grid">
          {options.map((option) => <article className="panel account-service" key={option.title}>
            <span className="account-service-icon"><Icon name={option.icon} size={20} /></span>
            <div><h3>{option.title}</h3><p>{option.description}</p></div>
            <span className="account-service-status">No disponible</span>
          </article>)}
        </div>
        <p className="account-scope-note">Por el alcance académico de esta versión, no se envían correos de verificación, no se modifican contraseñas ni datos personales desde este módulo y no se guardan métodos de pago.</p>
      </section>
    </div>
  </>;
}

export default AccountPage;
