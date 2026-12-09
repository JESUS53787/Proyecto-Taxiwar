import { bd } from '../../config/bd';
import { ErrorHttp } from '../../utilidades/errores';

export const registrarUbicacion = async (
  idConductor: string, lat: number, lng: number, precisionM: number | null, registradaEn: string | null) => {
  const { rows } = await bd.query(
    `INSERT INTO ubicacion_unidad (id_turno, posicion, disponibilidad, precision_m, registrada_en)
     SELECT t.id_turno, ST_SetSRID(ST_MakePoint($2, $3), 4326)::geography, t.disponibilidad,
            $4::real, COALESCE($5::timestamptz, now())
     FROM turno t WHERE t.id_conductor = $1 AND t.fin_en IS NULL
     RETURNING id_ubicacion`, [idConductor, lng, lat, precisionM, registradaEn]);
  if (!rows[0]) throw new ErrorHttp(409, 'No tienes un turno abierto');
  return rows[0];
};

export const unidades = async () =>
  (await bd.query(
    `SELECT t.id_turno, t.id_conductor, u.nombre AS conductor, v.nro_movil, v.placa, v.tipo, t.disponibilidad,
            ST_Y(l.posicion::geometry) AS lat, ST_X(l.posicion::geometry) AS lng, l.registrada_en
     FROM turno t
     JOIN usuario u ON u.id_usuario = t.id_conductor
     JOIN vehiculo v ON v.id_vehiculo = t.id_vehiculo
     LEFT JOIN LATERAL (
       SELECT posicion, registrada_en FROM ubicacion_unidad
       WHERE id_turno = t.id_turno ORDER BY registrada_en DESC LIMIT 1) l ON true
     WHERE t.fin_en IS NULL
     ORDER BY v.nro_movil`)).rows;

// El pasajero sigue a la unidad que aceptó su solicitud.
export const miConductor = async (idPasajero: string) =>
  (await bd.query(
    `SELECT s.id_solicitud, s.estado, u.nombre AS conductor, v.nro_movil, v.placa, v.tipo,
            ST_Y(l.posicion::geometry) AS lat, ST_X(l.posicion::geometry) AS lng, l.registrada_en
     FROM solicitud s
     JOIN asignacion a ON a.id_solicitud = s.id_solicitud AND a.estado = 'aceptada'
     JOIN turno t ON t.id_turno = a.id_turno
     JOIN usuario u ON u.id_usuario = t.id_conductor
     JOIN vehiculo v ON v.id_vehiculo = t.id_vehiculo
     LEFT JOIN LATERAL (
       SELECT posicion, registrada_en FROM ubicacion_unidad
       WHERE id_turno = t.id_turno ORDER BY registrada_en DESC LIMIT 1) l ON true
     WHERE s.id_pasajero = $1 AND s.estado IN ('asignada', 'aceptada', 'en_curso')`, [idPasajero])).rows[0] ?? null;
