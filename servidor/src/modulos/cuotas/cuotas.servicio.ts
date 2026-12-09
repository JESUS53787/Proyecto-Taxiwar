import { bd } from '../../config/bd';
import { ErrorHttp } from '../../utilidades/errores';
import { transaccion } from '../../utilidades/transaccion';

export const generar = async (semanaDesde: string, monto: number, idConductor?: number) =>
  (await bd.query(
    `INSERT INTO cuota_semanal (id_conductor, semana_desde, monto)
     SELECT c.id_usuario, $1::date, $2 FROM conductor c
     WHERE c.estado_afiliacion = 'habilitado' AND ($3::bigint IS NULL OR c.id_usuario = $3)
     ON CONFLICT (id_conductor, semana_desde) DO NOTHING
     RETURNING id_cuota, id_conductor`, [semanaDesde, monto, idConductor ?? null])).rows;

export const listar = async (f: { estado?: string; semana?: string; idConductor?: number }) =>
  (await bd.query(
    `SELECT q.id_cuota, q.id_conductor, u.nombre AS conductor, q.semana_desde, q.monto, q.pagada_en, q.estado
     FROM v_cuota_estado q JOIN usuario u ON u.id_usuario = q.id_conductor
     WHERE ($1::text IS NULL OR q.estado = $1)
       AND ($2::date IS NULL OR q.semana_desde = $2)
       AND ($3::bigint IS NULL OR q.id_conductor = $3)
     ORDER BY q.semana_desde DESC, u.nombre LIMIT 300`,
    [f.estado ?? null, f.semana ?? null, f.idConductor ?? null])).rows;

export const delConductor = async (idConductor: string) =>
  (await bd.query(
    `SELECT id_cuota, semana_desde, monto, pagada_en, estado
     FROM v_cuota_estado WHERE id_conductor = $1 ORDER BY semana_desde DESC LIMIT 52`, [idConductor])).rows;

export const pagar = async (idCuota: number, idDirectivo: string) => {
  const { rows } = await bd.query(
    `UPDATE cuota_semanal SET pagada_en = now(), registrado_por = $2
     WHERE id_cuota = $1 AND pagada_en IS NULL RETURNING id_cuota, pagada_en`, [idCuota, idDirectivo]);
  if (rows[0]) return rows[0];
  const existe = await bd.query('SELECT 1 FROM cuota_semanal WHERE id_cuota = $1', [idCuota]);
  throw existe.rows.length ? new ErrorHttp(409, 'La cuota ya estaba pagada') : new ErrorHttp(404, 'Cuota no encontrada');
};

// ---------------- Sanciones (las decide el presidente) ----------------
export const sancionar = (
  d: { idConductor: number; tipo: string; motivo: string; desde: string | null; hasta: string | null; idCuota: number | null },
  idPresidente: string) =>
  transaccion(async (c) => {
    const existe = await c.query('SELECT 1 FROM conductor WHERE id_usuario = $1', [d.idConductor]);
    if (!existe.rows.length) throw new ErrorHttp(404, 'Conductor no encontrado');
    const s = (await c.query(
      `INSERT INTO sancion (id_conductor, id_presidente, id_cuota, tipo, motivo, desde, hasta)
       VALUES ($1, $2, $3, $4, $5, COALESCE($6::date, current_date), $7::date) RETURNING *`,
      [d.idConductor, idPresidente, d.idCuota, d.tipo, d.motivo, d.desde, d.hasta])).rows[0];

    const nuevoEstado = d.tipo === 'suspension' ? 'suspendido' : d.tipo === 'inhabilitacion' ? 'inhabilitado' : null;
    if (nuevoEstado) {
      await c.query('UPDATE conductor SET estado_afiliacion = $2 WHERE id_usuario = $1', [d.idConductor, nuevoEstado]);
      await c.query(
        `UPDATE turno SET disponibilidad = 'fuera_servicio'
         WHERE id_conductor = $1 AND fin_en IS NULL AND disponibilidad <> 'ocupado'`, [d.idConductor]);
    }
    return s;
  });

export const listarSanciones = async (idConductor?: number | string) =>
  (await bd.query(
    `SELECT s.*, u.nombre AS conductor FROM sancion s JOIN usuario u ON u.id_usuario = s.id_conductor
     WHERE ($1::bigint IS NULL OR s.id_conductor = $1) ORDER BY s.creada_en DESC LIMIT 200`, [idConductor ?? null])).rows;
