import mysql from 'mysql2/promise';
import { config } from './config.js';

export const pool = mysql.createPool({ ...config.db, charset: 'utf8mb4', timezone: 'Z', connectionLimit: 10 });
// Dates are stored in UTC and shown in the time zone chosen in Settings.
pool.on('connection', (connection) => connection.query("SET time_zone = '+00:00'"));

export const query = async (sql, values) => (await pool.query(sql, values))[0];
export const one = async (sql, values) => (await query(sql, values))[0] || null;

/** Runs several statements so that either all of them are saved or none. */
export async function transaction(work) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await work(async (sql, values) => (await connection.query(sql, values))[0]);
    await connection.commit();
    return result;
  } catch (err) {
    await connection.rollback();
    throw err;
  } finally {
    connection.release();
  }
}

export class Invalid extends Error {
  constructor(errors, status = 422) {
    super(typeof errors === 'string' ? errors : Object.values(errors)[0]);
    this.errors = typeof errors === 'string' ? {} : errors;
    this.status = status;
    this.expose = true;
  }
}
