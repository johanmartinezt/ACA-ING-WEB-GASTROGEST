import React from 'react';
import Icon from '../../components/ui/Icon';
import { PageHeading, EmptyState } from '../../components/ui/Shared';

function MenuPage() { return <><PageHeading eyebrow="CATÁLOGO" title="Menú" description="Consulta de platos y cócteles del gastrobar." /><section className="panel menu-placeholder"><EmptyState icon="menu" title="El catálogo se configurará más adelante" description="Esta sección queda lista para incorporar las categorías y productos cuando el equipo defina el contenido del menú." /></section></>; }

export default MenuPage;
