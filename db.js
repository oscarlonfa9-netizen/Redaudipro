// ══════════════════════════════════════════
// db.js — Conexión a MySQL
// ══════════════════════════════════════════

const mysql = require('mysql2/promise');

const pool = mysql.createPool({
  host:     process.env.DB_HOST     || 'localhost',
  port:     Number(process.env.DB_PORT) || 3306,
  database: process.env.DB_NAME     || 'auditpro',
  user:     process.env.DB_USER     || 'root',
  password: process.env.DB_PASSWORD || '123456',
  waitForConnections: true,
  connectionLimit:    10,
  queueLimit:         0,
});

// Verificar conexión al iniciar
pool.getConnection()
  .then(conn => {
    console.log('  🟢 MySQL conectado → auditpro');
    conn.release();
  })
  .catch(err => {
    console.error('  ❌ Error conectando a MySQL:', err.message);
    console.error('     Verifica que MySQL esté corriendo y que la contraseña sea correcta en db.js');
    process.exit(1);
  });

// Ejecuta una query y devuelve las filas
async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params);
  return rows;
}

// Ejecuta varias queries dentro de una transacción
async function transaction(fn) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = { query, transaction, pool };
