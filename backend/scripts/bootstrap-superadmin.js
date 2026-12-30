require('dotenv').config();
const bcrypt = require('bcryptjs');
const pool = require('../src/database/pool');

async function main() {
  const email = String(process.env.SUPERADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.SUPERADMIN_PASSWORD || '');
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 12) {
    throw new Error('Configura SUPERADMIN_EMAIL y SUPERADMIN_PASSWORD de al menos 12 caracteres en .env.');
  }

  const [existing] = await pool.query("SELECT COUNT(*) AS total FROM users WHERE role='superadmin'");
  if (existing[0].total) throw new Error('Ya existe un superadministrador. Usa esa cuenta para crear personal.');

  const hash = await bcrypt.hash(password, 12);
  await pool.execute(
    "INSERT INTO users (name, email, password_hash, role) VALUES ('Superadministrador', ?, ?, 'superadmin')",
    [email, hash],
  );
  console.log('Cuenta superadministradora creada. Retira la contraseña inicial de .env.');
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
}).finally(() => pool.end());
