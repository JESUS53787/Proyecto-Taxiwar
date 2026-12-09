import { PoolClient } from 'pg';
import { bd } from '../config/bd';

// Ejecuta varias consultas como una sola unidad: o se guardan todas o ninguna.
export async function transaccion<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
  const c = await bd.connect();
  try {
    await c.query('BEGIN');
    const r = await fn(c);
    await c.query('COMMIT');
    return r;
  } catch (e) {
    await c.query('ROLLBACK');
    throw e;
  } finally {
    c.release();
  }
}
