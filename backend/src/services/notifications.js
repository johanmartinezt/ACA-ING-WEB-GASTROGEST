async function notifyUser(connection, userId, reservationId, title, message) {
  if (!userId) return;
  await connection.execute(
    'INSERT INTO notifications (user_id, reservation_id, title, message) VALUES (?, ?, ?, ?)',
    [userId, reservationId, title, message],
  );
}

module.exports = { notifyUser };
