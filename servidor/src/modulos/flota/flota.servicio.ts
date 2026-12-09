import { bd } from '../../config/bd';
import { ErrorHttp } from '../../utilidades/errores';
import { transaccion } from '../../utilidades/transaccion';
import { insertarUsuario } from '../usuarios/usuarios.servicio';

// ---------- Conductores ----------
export const crearConductor = (
  d: { nombre: string; telefono: string; claveTemporal: string; nroLicencia: string; afiliadoDesde?: string },
  idPresidente: string) =>
  transaccion(async (c) => {
    const u = await insertarUsuario(c, 'conductor', d.nombre, d.telefono, d.claveTemporal, true);
    const { rows } = await c.query(
      `INSERT INTO conductor (id_usuario, nro_licencia, afiliado_desde, registrado_por)
       VALUES ($1, $2, COALESCE($3::date, current_date), $4)
       RETURNING nro_licencia, estado_afiliacion, afiliado_desde`,
      [u.id_usuario, d.nroLicencia, d.afiliadoDesde ?? null, idPresidente]);
    return { ...u, ...rows[0] };
  });

export const listarConductores = async (estado?: string) =>
  (await bd.query(
    `SELECT c.id_usuario, u.nombre, u.telefono, u.estado, c.nro_licencia, c.estado_afiliacion, c.afiliado_desde,
            q.calificacion_promedio, q.n_calificaciones,
            (SELECT json_agg(json_build_object('id_vehiculo', v.id_vehiculo, 'nro_movil', v.nro_movil, 'placa', v.placa))
               FROM vehiculo v WHERE v.id_conductor_titular = c.id_usuario) AS vehiculos
     FROM conductor c
     JOIN usuario u ON u.id_usuario = c.id_usuario
     LEFT JOIN v_conductor_calificacion q ON q.id_conductor = c.id_usuario
     WHERE ($1::text IS NULL OR c.estado_afiliacion = $1)
     ORDER BY u.nombre`, [estado ?? null])).rows;

export const obtenerConductor = async (id: number) =>
  (await bd.query(
    `SELECT c.id_usuario, u.nombre, u.telefono, u.estado, c.nro_licencia, c.estado_afiliacion, c.afiliado_desde,
            q.calificacion_promedio, q.n_calificaciones
     FROM conductor c JOIN usuario u ON u.id_usuario = c.id_usuario
     LEFT JOIN v_conductor_calificacion q ON q.id_conductor = c.id_usuario
     WHERE c.id_usuario = $1`, [id])).rows[0];

export const cambiarEstadoConductor = (id: number, estado: string) =>
  transaccion(async (c) => {
    const { rows } = await c.query(
      'UPDATE conductor SET estado_afiliacion = $2 WHERE id_usuario = $1 RETURNING id_usuario, estado_afiliacion', [id, estado]);
    if (!rows[0]) throw new ErrorHttp(404, 'Conductor no encontrado');
    if (estado !== 'habilitado') {
      // Si no está habilitado, deja de recibir ofertas (si va en un viaje, termina ese viaje primero).
      await c.query(
        `UPDATE turno SET disponibilidad = 'fuera_servicio'
         WHERE id_conductor = $1 AND fin_en IS NULL AND disponibilidad <> 'ocupado'`, [id]);
    }
    return rows[0];
  });

// ---------- Vehículos ----------
export const crearVehiculo = async (d: any) =>
  (await bd.query(
    `INSERT INTO vehiculo (id_conductor_titular, nro_movil, placa, tipo, marca_modelo, color)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING *`,
    [d.idConductorTitular ?? null, d.nroMovil, d.placa, d.tipo, d.marcaModelo ?? null, d.color ?? null])).rows[0];

export const listarVehiculos = async () =>
  (await bd.query(
    `SELECT v.*, u.nombre AS titular
     FROM vehiculo v LEFT JOIN usuario u ON u.id_usuario = v.id_conductor_titular
     ORDER BY v.nro_movil`)).rows;

const columnasEditables: Record<string, string> = {
  nroMovil: 'nro_movil', placa: 'placa', tipo: 'tipo', marcaModelo: 'marca_modelo',
  color: 'color', habilitado: 'habilitado', idConductorTitular: 'id_conductor_titular',
};

export const actualizarVehiculo = async (id: number, cuerpo: Record<string, unknown>) => {
  const sets: string[] = [];
  const valores: unknown[] = [];
  for (const [clave, columna] of Object.entries(columnasEditables)) {
    if (clave in cuerpo) { valores.push(cuerpo[clave]); sets.push(`${columna} = $${valores.length}`); }
  }
  if (!sets.length) throw new ErrorHttp(400, 'No enviaste ningún campo para actualizar');
  valores.push(id);
  const { rows } = await bd.query(
    `UPDATE vehiculo SET ${sets.join(', ')} WHERE id_vehiculo = $${valores.length} RETURNING *`, valores);
  if (!rows[0]) throw new ErrorHttp(404, 'Vehículo no encontrado');
  return rows[0];
};

// ---------- Turnos ----------
export const iniciarTurno = async (idConductor: string, idVehiculo: number) => {
  const chequeo = await bd.query(
    `SELECT c.estado_afiliacion, v.habilitado
     FROM conductor c, vehiculo v WHERE c.id_usuario = $1 AND v.id_vehiculo = $2`, [idConductor, idVehiculo]);
  const f = chequeo.rows[0];
  if (!f) throw new ErrorHttp(404, 'Vehículo no encontrado');
  if (f.estado_afiliacion !== 'habilitado') throw new ErrorHttp(403, 'Tu afiliación no está habilitada');
  if (!f.habilitado) throw new ErrorHttp(409, 'El vehículo no está habilitado');
  try {
    return (await bd.query(
      `INSERT INTO turno (id_conductor, id_vehiculo, inicio_en) VALUES ($1, $2, now()) RETURNING *`,
      [idConductor, idVehiculo])).rows[0];
  } catch (e: any) {
    if (e.code === '23505') throw new ErrorHttp(409, 'Ya tienes un turno abierto o ese vehículo está en uso');
    throw e;
  }
};

export const finalizarTurno = async (idConductor: string) => {
  const { rows } = await bd.query(
    `UPDATE turno SET fin_en = now()
     WHERE id_conductor = $1 AND fin_en IS NULL AND disponibilidad <> 'ocupado' RETURNING *`, [idConductor]);
  if (rows[0]) return rows[0];
  const abierto = await bd.query('SELECT 1 FROM turno WHERE id_conductor = $1 AND fin_en IS NULL', [idConductor]);
  if (abierto.rows.length) throw new ErrorHttp(409, 'Tienes un viaje en curso; termínalo antes de cerrar el turno');
  throw new ErrorHttp(404, 'No tienes un turno abierto');
};

export const cambiarDisponibilidad = async (idConductor: string, disponibilidad: string) => {
  const { rows } = await bd.query(
    `UPDATE turno SET disponibilidad = $2
     WHERE id_conductor = $1 AND fin_en IS NULL AND disponibilidad <> 'ocupado' RETURNING *`,
    [idConductor, disponibilidad]);
  if (rows[0]) return rows[0];
  const abierto = await bd.query('SELECT 1 FROM turno WHERE id_conductor = $1 AND fin_en IS NULL', [idConductor]);
  if (abierto.rows.length) throw new ErrorHttp(409, 'No puedes cambiar tu disponibilidad con un viaje en curso');
  throw new ErrorHttp(404, 'No tienes un turno abierto');
};

export const turnoActivo = async (idConductor: string) =>
  (await bd.query(
    `SELECT t.id_turno, t.inicio_en, t.disponibilidad, v.id_vehiculo, v.nro_movil, v.placa, v.tipo
     FROM turno t JOIN vehiculo v ON v.id_vehiculo = t.id_vehiculo
     WHERE t.id_conductor = $1 AND t.fin_en IS NULL`, [idConductor])).rows[0] ?? null;

export const turnosAbiertos = async () =>
  (await bd.query(
    `SELECT t.id_turno, t.id_conductor, u.nombre AS conductor, v.nro_movil, v.placa, v.tipo,
            t.inicio_en, t.disponibilidad
     FROM turno t
     JOIN usuario u ON u.id_usuario = t.id_conductor
     JOIN vehiculo v ON v.id_vehiculo = t.id_vehiculo
     WHERE t.fin_en IS NULL ORDER BY v.nro_movil`)).rows;
