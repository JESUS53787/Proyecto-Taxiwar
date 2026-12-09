import { bd } from '../../config/bd';
import { ErrorHttp } from '../../utilidades/errores';
import { transaccion } from '../../utilidades/transaccion';
import { leerParametros } from '../../utilidades/parametros';
import { insertarUsuario } from '../usuarios/usuarios.servicio';
import { Sesion } from '../../utilidades/validar';

interface Punto { lat: number; lng: number }
export interface DatosSolicitud {
  idPasajero: string | number;
  idOperador?: string | null;
  canal: 'app' | 'whatsapp' | 'llamada';
  origen: Punto;
  origenReferencia?: string | null;
  destino: Punto;
  destinoDescripcion?: string | null;
  tipoMovilExigido?: 'auto' | 'vagoneta' | null;
  llevaEquipaje?: boolean;
}

export const crearSolicitud = (d: DatosSolicitud) =>
  transaccion(async (c) => {
    const pas = await c.query('SELECT estado FROM usuario WHERE id_usuario = $1', [d.idPasajero]);
    if (!pas.rows[0]) throw new ErrorHttp(404, 'Pasajero no encontrado');
    if (pas.rows[0].estado !== 'activo') throw new ErrorHttp(403, 'El pasajero está bloqueado o inhabilitado');

    // La tarifa depende de la zona: el origen debe estar dentro de una zona activa.
    const zona = await c.query(
      `SELECT z.id_zona, z.nombre FROM zona z
       WHERE z.activa AND ST_Covers(z.poligono, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography) LIMIT 1`,
      [d.origen.lng, d.origen.lat]);
    if (!zona.rows[0]) throw new ErrorHttp(422, 'El punto de origen está fuera de las zonas de servicio');

    let nueva;
    try {
      nueva = (await c.query(
        `INSERT INTO solicitud (id_pasajero, id_operador, canal, origen, origen_referencia,
                                destino, destino_descripcion, tipo_movil_exigido, lleva_equipaje)
         VALUES ($1, $2, $3, ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography, $6,
                 ST_SetSRID(ST_MakePoint($7, $8), 4326)::geography, $9, $10, $11)
         RETURNING id_solicitud, estado, creada_en`,
        [d.idPasajero, d.idOperador ?? null, d.canal, d.origen.lng, d.origen.lat, d.origenReferencia ?? null,
         d.destino.lng, d.destino.lat, d.destinoDescripcion ?? null, d.tipoMovilExigido ?? null,
         d.llevaEquipaje ?? false])).rows[0];
    } catch (e: any) {
      if (e.code === '23505') throw new ErrorHttp(409, 'El pasajero ya tiene una solicitud activa');
      throw e;
    }
    await c.query(
      `INSERT INTO historial_estado_solicitud (id_solicitud, estado_nuevo, cambiado_por) VALUES ($1, 'pendiente', $2)`,
      [nueva.id_solicitud, d.idOperador ?? d.idPasajero]);

    const tarifa = (await c.query(
      `SELECT tarifa_base, rango_min, rango_max FROM tarifa_zona
       WHERE id_zona = $1 AND vigente_desde <= now() ORDER BY vigente_desde DESC LIMIT 1`,
      [zona.rows[0].id_zona])).rows[0] ?? null;
    return { ...nueva, zona: zona.rows[0].nombre, tarifa };
  });

// Busca al pasajero por teléfono; si no existe lo crea sin clave (lo registra la central).
export const obtenerOCrearPasajero = async (nombre: string, telefono: string): Promise<string> => {
  const { rows } = await bd.query(
    `SELECT u.id_usuario, r.nombre AS rol FROM usuario u JOIN rol r ON r.id_rol = u.id_rol WHERE u.telefono = $1`,
    [telefono]);
  if (rows[0]) {
    if (rows[0].rol !== 'pasajero') throw new ErrorHttp(409, 'Ese teléfono pertenece a un usuario que no es pasajero');
    return rows[0].id_usuario;
  }
  return (await insertarUsuario(bd, 'pasajero', nombre, telefono, null, false)).id_usuario;
};

const COLUMNAS_SOLICITUD = `
  s.id_solicitud, s.estado, s.canal, s.creada_en,
  ST_Y(s.origen::geometry) AS origen_lat, ST_X(s.origen::geometry) AS origen_lng, s.origen_referencia,
  ST_Y(s.destino::geometry) AS destino_lat, ST_X(s.destino::geometry) AS destino_lng, s.destino_descripcion,
  s.tipo_movil_exigido, s.lleva_equipaje`;

// Solicitud activa del pasajero. Los datos de la unidad solo aparecen cuando el conductor ya aceptó.
export const activaDelPasajero = async (idPasajero: string) =>
  (await bd.query(
    `SELECT ${COLUMNAS_SOLICITUD},
            a.id_asignacion, a.eta_min, a.distancia_vacio_km,
            cu.nombre AS conductor, ve.nro_movil, ve.placa, ve.tipo AS tipo_movil, ve.color, ve.marca_modelo,
            cal.calificacion_promedio, vj.id_viaje, pt.monto AS tarifa_pactada
     FROM solicitud s
     LEFT JOIN asignacion a ON a.id_solicitud = s.id_solicitud AND a.estado = 'aceptada'
     LEFT JOIN turno t ON t.id_turno = a.id_turno
     LEFT JOIN usuario cu ON cu.id_usuario = t.id_conductor
     LEFT JOIN vehiculo ve ON ve.id_vehiculo = t.id_vehiculo
     LEFT JOIN v_conductor_calificacion cal ON cal.id_conductor = t.id_conductor
     LEFT JOIN viaje vj ON vj.id_asignacion = a.id_asignacion
     LEFT JOIN propuesta_tarifa pt ON pt.id_asignacion = a.id_asignacion AND pt.resultado = 'aceptada'
     WHERE s.id_pasajero = $1 AND s.estado IN ('pendiente', 'asignada', 'aceptada', 'en_curso')`,
    [idPasajero])).rows[0] ?? null;

export const historialDelPasajero = async (idPasajero: string) =>
  (await bd.query(
    `SELECT ${COLUMNAS_SOLICITUD}, s.motivo_cancelacion
     FROM solicitud s WHERE s.id_pasajero = $1 ORDER BY s.creada_en DESC LIMIT 50`, [idPasajero])).rows;

export const listarParaCentral = async (estado?: string) =>
  (await bd.query(
    `SELECT ${COLUMNAS_SOLICITUD}, u.nombre AS pasajero, u.telefono, z.nombre AS zona
     FROM solicitud s
     JOIN usuario u ON u.id_usuario = s.id_pasajero
     LEFT JOIN v_solicitud_zona vz ON vz.id_solicitud = s.id_solicitud
     LEFT JOIN zona z ON z.id_zona = vz.id_zona
     WHERE ($1::text IS NULL OR s.estado = $1)
     ORDER BY s.creada_en DESC LIMIT 100`, [estado ?? null])).rows;

export const historialDeEstados = async (idSolicitud: number) =>
  (await bd.query(
    `SELECT h.estado_nuevo, h.cambiado_en, u.nombre AS cambiado_por
     FROM historial_estado_solicitud h LEFT JOIN usuario u ON u.id_usuario = h.cambiado_por
     WHERE h.id_solicitud = $1 ORDER BY h.cambiado_en, h.id_historial`, [idSolicitud])).rows;

export const cancelar = (idSolicitud: number, quien: Sesion, motivo: string) =>
  transaccion(async (c) => {
    const { rows } = await c.query(
      'SELECT id_pasajero, estado FROM solicitud WHERE id_solicitud = $1 FOR UPDATE', [idSolicitud]);
    const s = rows[0];
    if (!s) throw new ErrorHttp(404, 'Solicitud no encontrada');
    const esPasajero = quien.rol === 'pasajero';
    if (esPasajero && String(s.id_pasajero) !== String(quien.id)) throw new ErrorHttp(403, 'Esta solicitud no es tuya');
    if (!['pendiente', 'asignada', 'aceptada'].includes(s.estado)) {
      throw new ErrorHttp(409, 'La solicitud ya no se puede cancelar');
    }

    await c.query(
      `UPDATE solicitud SET estado = 'cancelada', motivo_cancelacion = $2, actualizada_en = now() WHERE id_solicitud = $1`,
      [idSolicitud, motivo]);
    await c.query(
      `INSERT INTO historial_estado_solicitud (id_solicitud, estado_nuevo, cambiado_por) VALUES ($1, 'cancelada', $2)`,
      [idSolicitud, quien.id]);
    // Cierra la negociación pendiente y libera la unidad que ya había aceptado.
    await c.query(
      `UPDATE propuesta_tarifa SET resultado = 'vencida'
       WHERE resultado = 'pendiente' AND id_asignacion IN (SELECT id_asignacion FROM asignacion WHERE id_solicitud = $1)`,
      [idSolicitud]);
    await c.query(
      `UPDATE turno SET disponibilidad = 'disponible'
       WHERE fin_en IS NULL AND disponibilidad = 'ocupado'
         AND id_turno IN (SELECT id_turno FROM asignacion WHERE id_solicitud = $1 AND estado = 'aceptada')`,
      [idSolicitud]);

    // Demasiadas cancelaciones del propio pasajero bloquean su cuenta (limite_cancelaciones).
    let bloqueado = false;
    if (esPasajero) {
      const limite = (await leerParametros()).limite_cancelaciones;
      const n = await c.query('SELECT cancelaciones FROM v_cancelaciones_pasajero WHERE id_usuario = $1', [quien.id]);
      if (Number(n.rows[0]?.cancelaciones ?? 0) >= limite) {
        await c.query(`UPDATE usuario SET estado = 'bloqueado' WHERE id_usuario = $1`, [quien.id]);
        bloqueado = true;
      }
    }
    return { cancelada: true, cuentaBloqueada: bloqueado };
  });
