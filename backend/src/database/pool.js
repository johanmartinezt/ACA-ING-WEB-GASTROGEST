const mysql = require('mysql2/promise');
const host = process.env.DB_HOST || '127.0.0.1';
const isLocal = ['127.0.0.1', 'localhost', '::1'].includes(host);

const pool = mysql.createPool({
  host,
  port: Number(process.env.DB_PORT || 3306),
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'gastrogest',
  allowPublicKeyRetrieval: isLocal,
  dateStrings: true,
  waitForConnections: true,
  connectionLimit: 5,
});

module.exports = pool;
