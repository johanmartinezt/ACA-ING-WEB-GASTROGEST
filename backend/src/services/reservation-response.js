function reservationResponse(id, payload, data, selectedMenu, previousMenu) {
  const menuSource = selectedMenu || previousMenu || [];

  const menuItems = menuSource.map((item) => ({
    itemId: String(item.itemId),
    ...(item.category ? { category: item.category } : {}),
    quantity: Number(item.quantity),
    name: item.name,
    price: item.price == null ? null : Number(item.price),
  }));

  return {
    id: String(id),
    status: payload.status,
    name: data.name,
    phone: data.phone,
    date: payload.date,
    time: payload.time,
    guests: data.guests,
    type: payload.type,
    resource: payload.resource,
    notes: data.notes,
    decorations: [...new Set(payload.decorations || [])],
    menuItems,
  };
}

module.exports = { reservationResponse };