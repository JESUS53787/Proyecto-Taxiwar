import { bd } from '../../config/bd';
import { ErrorHttp } from '../../utilidades/errores';
import { transaccion } from '../../utilidades/transaccion';
import { leerParametros } from '../../utilidades/parametros';
import { Sesion } from '../../utilidades/validar';

type Cliente = { query: (texto: string, params?: any[]) => Promise<any> };

const mismo = (a: unknown, b: unknown) => String(a) === String(b);

const historial = (c: Cliente, idSolicitud: unknown, estado: string, por: unknown) =>
  c.query(
    `INSERT INTO historial_estado_solicitud (id_solicitud, estado_nuevo, cambiado_por) VALUES ($1, $2, $3)`,
    [idSolicitud, estado, por ?? null]);

// Asignación con su pasajero, conductor y el rango de tarifa de la zona (se bloquea la fila).
const cargarAsignacion = async (c: Cliente, idAsignacion: unknown) => {
  const { rows } = await c.query(
    `SELECT a.id_asignacion, a.id_solicitud, a.id_turno, a.estado, s.id_pasajero, s.estado AS estado_solicitud,
            t.id_conductor, tf.rango_min, tf.rango_max
     FROM asignacion a
     JOIN solicitud s ON s.id_solicitud = a.id_solicitud
     JOIN turno t ON t.id_turno = a.id_turno
     LEFT JOIN v_solicitud_zona vz ON vz.id_solicitud = s.id_solicitud
     LEFT JOIN LATERAL (
       SELECT rango_min, rango_max FROM tarifa_zona
       WHERE id_zona = vz.id_zona AND vigente_desde <= now() ORDER BY vigente_desde DESC LIMIT 1) tf ON true
     WHERE a.id_asignacion = $1 FOR UPDATE OF a`, [idAsignacion]);
  if (!rows[0]) throw new ErrorHttp(404, 'Asignación no encontrada');
  return rows[0];
};

const validarRango = (a: any, monto: number) => {
  if (a.rango_min == null) throw new ErrorHttp(422, 'La zona no tiene una tarifa vigente');
  if (monto < Number(a.rango_min) || monto > Number(a.rango_max)) {
    throw new ErrorHttp(422, `El monto debe estar entre ${a.rango_min} y ${a.rango_max} Bs`);
  }
};

// ---------------- Negociación de tarifa ----------------
// Ronda 1: propone el pasajero. El conductor acepta, rechaza o contraoferta (ronda 2).
// En la ronda 2 el pasajero solo acepta o rechaza. Al aceptarse una propuesta nace el viaje.

export const proponer = (idAsignacion: number, idPasajero: string, monto: number) =>
  transaccion(async (c) => {
    const a = await cargarAsignacion(c, idAsignacion);
    if (!mismo(a.id_pasajero, idPasajero)) throw new ErrorHttp(403, 'Esta solicitud no es tuya');
    if (a.estado !== 'aceptada' || a.estado_solicitud !== 'asignada') {
      throw new ErrorHttp(409, 'La asignación no está en etapa de negociación');
    }
    const previas = await c.query('SELECT 1 FROM propuesta_tarifa WHERE id_asignacion = $1', [idAsignacion]);
    if (previas.rows.length) throw new ErrorHttp(409, 'La negociación ya fue iniciada');
    validarRango(a, monto);
    const p = await leerParametros();
    return (await c.query(
      `INSERT INTO propuesta_tarifa (id_asignacion, id_emisor, ronda, monto, vence_en)
       VALUES ($1, $2, 1, $3, now() + ($4::float8 * interval '1 second')) RETURNING *`,
      [idAsignacion, idPasajero, monto, p.duracion_ronda])).rows[0];
  });

export const responder = (
  idPropuesta: number, quien: string, accion: 'aceptar' | 'rechazar' | 'contraoferta', monto?: number) =>
  transaccion(async (c) => {
    const prop = (await c.query('SELECT * FROM propuesta_tarifa WHERE id_propuesta = $1 FOR UPDATE', [idPropuesta])).rows[0];
    if (!prop) throw new ErrorHttp(404, 'Propuesta no encontrada');
    const a = await cargarAsignacion(c, prop.id_asignacion);

    if (prop.resultado !== 'pendiente' || new Date(prop.vence_en) <= new Date()) {
      throw new ErrorHttp(409, 'La propuesta ya no está vigente');
    }
    // Responde la otra parte, no quien la emitió.
    const contraparte = mismo(prop.id_emisor, a.id_pasajero) ? a.id_conductor : a.id_pasajero;
    if (!mismo(quien, contraparte)) throw new ErrorHttp(403, 'No te corresponde responder esta propuesta');

    if (accion === 'aceptar') {
      await c.query(`UPDATE propuesta_tarifa SET resultado = 'aceptada' WHERE id_propuesta = $1`, [idPropuesta]);
      const viaje = (await c.query(
        'INSERT INTO viaje (id_asignacion) VALUES ($1) RETURNING id_viaje', [prop.id_asignacion])).rows[0];
      await c.query(`UPDATE solicitud SET estado = 'aceptada', actualizada_en = now() WHERE id_solicitud = $1`, [a.id_solicitud]);
      await historial(c, a.id_solicitud, 'aceptada', quien);
      return { resultado: 'aceptada', idViaje: viaje.id_viaje, tarifaPactada: prop.monto };
    }

    if (accion === 'rechazar') {
      await c.query(`UPDATE propuesta_tarifa SET resultado = 'rechazada' WHERE id_propuesta = $1`, [idPropuesta]);
      await c.query(`UPDATE asignacion SET estado = 'rechazada', respondida_en = COALESCE(respondida_en, now()) WHERE id_asignacion = $1`, [prop.id_asignacion]);
      await c.query(
        `UPDATE turno SET disponibilidad = 'disponible' WHERE id_turno = $1 AND fin_en IS NULL AND disponibilidad = 'ocupado'`,
        [a.id_turno]);
      await c.query(`UPDATE solicitud SET estado = 'pendiente', actualizada_en = now() WHERE id_solicitud = $1`, [a.id_solicitud]);
      await historial(c, a.id_solicitud, 'pendiente', quien);
      return { resultado: 'rechazada', mensaje: 'No hubo acuerdo; la solicitud vuelve a la cola' };
    }

    // contraoferta
    const rondas = Math.min((await leerParametros()).rondas_negociacion, 2);
    if (prop.ronda >= rondas) throw new ErrorHttp(409, 'No hay más rondas: solo puedes aceptar o rechazar');
    if (monto === undefined) throw new ErrorHttp(400, 'La contraoferta requiere un monto');
    validarRango(a, monto);
    await c.query(`UPDATE propuesta_tarifa SET resultado = 'contraoferta' WHERE id_propuesta = $1`, [idPropuesta]);
    const p = await leerParametros();
    const nueva = (await c.query(
      `INSERT INTO propuesta_tarifa (id_asignacion, id_emisor, ronda, monto, vence_en)
       VALUES ($1, $2, $3, $4, now() + ($5::float8 * interval '1 second')) RETURNING *`,
      [prop.id_asignacion, quien, prop.ronda + 1, monto, p.duracion_ronda])).rows[0];
    return { resultado: 'contraoferta', propuesta: nueva };
  });

export const verNegociacion = async (idAsignacion: number, quien: Sesion) => {
  const a = (await bd.query(
    `SELECT s.id_pasajero, t.id_conductor FROM asignacion a
     JOIN solicitud s ON s.id_solicitud = a.id_solicitud JOIN turno t ON t.id_turno = a.id_turno
     WHERE a.id_asignacion = $1`, [idAsignacion])).rows[0];
  if (!a) throw new ErrorHttp(404, 'Asignación no encontrada');
  const staff = quien.rol === 'operador' || quien.rol === 'directiva';
  if (!staff && !mismo(quien.id, a.id_pasajero) && !mismo(quien.id, a.id_conductor)) {
    throw new ErrorHttp(403, 'No participas en esta negociación');
  }
  return (await bd.query(
    `SELECT id_propuesta, id_emisor, ronda, monto, resultado, creada_en, vence_en
     FROM propuesta_tarifa WHERE id_asignacion = $1 ORDER BY ronda`, [idAsignacion])).rows;
};

// ---------------- Ciclo del viaje ----------------
const cargarViaje = async (c: Cliente, idViaje: number) => {
  const { rows } = await c.query(
    `SELECT v.id_viaje, v.id_asignacion, v.inicio_en, v.fin_en, v.ausencia_pasajero,
            a.id_solicitud, a.id_turno, s.id_pasajero, s.estado AS estado_solicitud, t.id_conductor
     FROM viaje v
     JOIN asignacion a ON a.id_asignacion = v.id_asignacion
     JOIN solicitud s ON s.id_solicitud = a.id_solicitud
     JOIN turno t ON t.id_turno = a.id_turno
     WHERE v.id_viaje = $1 FOR UPDATE OF v`, [idViaje]);
  if (!rows[0]) throw new ErrorHttp(404, 'Viaje no encontrado');
  return rows[0];
};

const liberarUnidad = (c: Cliente, idTurno: unknown) =>
  c.query(
    `UPDATE turno SET disponibilidad = 'disponible' WHERE id_turno = $1 AND fin_en IS NULL AND disponibilidad = 'ocupado'`,
    [idTurno]);

const exigirConductor = (v: any, idConductor: string) => {
  if (!mismo(v.id_conductor, idConductor)) throw new ErrorHttp(403, 'Este viaje no es tuyo');
};

export const avisarCercania = (idViaje: number, idConductor: string) =>
  transaccion(async (c) => {
    const v = await cargarViaje(c, idViaje);
    exigirConductor(v, idConductor);
    if (v.estado_solicitud !== 'aceptada') throw new ErrorHttp(409, 'El viaje no está esperando al pasajero');
    return (await c.query(
      `UPDATE viaje SET aviso_cercania_en = COALESCE(aviso_cercania_en, now()) WHERE id_viaje = $1
       RETURNING id_viaje, aviso_cercania_en`, [idViaje])).rows[0];
  });

export const iniciar = (idViaje: number, idConductor: string) =>
  transaccion(async (c) => {
    const v = await cargarViaje(c, idViaje);
    exigirConductor(v, idConductor);
    if (v.estado_solicitud !== 'aceptada' || v.inicio_en) throw new ErrorHttp(409, 'El viaje no se puede iniciar');
    const r = (await c.query('UPDATE viaje SET inicio_en = now() WHERE id_viaje = $1 RETURNING id_viaje, inicio_en', [idViaje])).rows[0];
    await c.query(`UPDATE solicitud SET estado = 'en_curso', actualizada_en = now() WHERE id_solicitud = $1`, [v.id_solicitud]);
    await historial(c, v.id_solicitud, 'en_curso', idConductor);
    return r;
  });

// El pasajero no apareció: el viaje se cierra como cancelado y la unidad queda libre.
export const reportarAusencia = (idViaje: number, idConductor: string) =>
  transaccion(async (c) => {
    const v = await cargarViaje(c, idViaje);
    exigirConductor(v, idConductor);
    if (v.estado_solicitud !== 'aceptada' || v.inicio_en) throw new ErrorHttp(409, 'No se puede reportar ausencia en este estado');
    await c.query('UPDATE viaje SET ausencia_pasajero = true, fin_en = now() WHERE id_viaje = $1', [idViaje]);
    await c.query(
      `UPDATE solicitud SET estado = 'cancelada', motivo_cancelacion = 'Ausencia del pasajero', actualizada_en = now()
       WHERE id_solicitud = $1`, [v.id_solicitud]);
    await historial(c, v.id_solicitud, 'cancelada', idConductor);
    await liberarUnidad(c, v.id_turno);
    return { idViaje, ausenciaPasajero: true };
  });

export const finalizar = (
  idViaje: number, idConductor: string, pago: { medio: string; montoCobrado?: number; comprobanteRef?: string | null }) =>
  transaccion(async (c) => {
    const v = await cargarViaje(c, idViaje);
    exigirConductor(v, idConductor);
    if (v.estado_solicitud !== 'en_curso' || v.fin_en) throw new ErrorHttp(409, 'El viaje no está en curso');

    const pactada = (await c.query(
      `SELECT monto FROM propuesta_tarifa WHERE id_asignacion = $1 AND resultado = 'aceptada'`, [v.id_asignacion])).rows[0].monto;
    const cobrado = pago.montoCobrado ?? Number(pactada);

    await c.query('UPDATE viaje SET fin_en = now() WHERE id_viaje = $1', [idViaje]);
    await c.query(`UPDATE solicitud SET estado = 'finalizada', actualizada_en = now() WHERE id_solicitud = $1`, [v.id_solicitud]);
    await historial(c, v.id_solicitud, 'finalizada', idConductor);
    await liberarUnidad(c, v.id_turno);
    // El sistema no procesa el pago: solo registra lo que el conductor declara haber cobrado.
    await c.query(
      `INSERT INTO pago (id_viaje, medio, monto_cobrado, comprobante_ref) VALUES ($1, $2, $3, $4)`,
      [idViaje, pago.medio, cobrado, pago.comprobanteRef ?? null]);
    return { idViaje, tarifaPactada: Number(pactada), montoCobrado: cobrado, hayDiferencia: cobrado !== Number(pactada) };
  });

export const calificar = (idViaje: number, idPasajero: string, puntaje: number, comentario: string | null) =>
  transaccion(async (c) => {
    const v = await cargarViaje(c, idViaje);
    if (!mismo(v.id_pasajero, idPasajero)) throw new ErrorHttp(403, 'Este viaje no es tuyo');
    if (v.estado_solicitud !== 'finalizada') throw new ErrorHttp(409, 'Solo se califican viajes finalizados');
    try {
      return (await c.query(
        `INSERT INTO calificacion (id_viaje, puntaje, comentario) VALUES ($1, $2, $3) RETURNING *`,
        [idViaje, puntaje, comentario])).rows[0];
    } catch (e: any) {
      if (e.code === '23505') throw new ErrorHttp(409, 'Este viaje ya fue calificado');
      throw e;
    }
  });

// ---------------- Consultas ----------------
export const activoDe = async (idUsuario: string) =>
  (await bd.query(
    `SELECT d.*, pu.nombre AS pasajero, cu.nombre AS conductor, ve.nro_movil, ve.placa
     FROM v_viaje_detalle d
     JOIN usuario pu ON pu.id_usuario = d.id_pasajero
     JOIN usuario cu ON cu.id_usuario = d.id_conductor
     JOIN vehiculo ve ON ve.id_vehiculo = d.id_vehiculo
     WHERE d.estado = 'en_curso' AND (d.id_pasajero = $1 OR d.id_conductor = $1)`, [idUsuario])).rows[0] ?? null;

export const misViajes = async (idUsuario: string) =>
  (await bd.query(
    `SELECT d.*, cal.puntaje
     FROM v_viaje_detalle d LEFT JOIN calificacion cal ON cal.id_viaje = d.id_viaje
     WHERE d.id_pasajero = $1 OR d.id_conductor = $1
     ORDER BY d.id_viaje DESC LIMIT 50`, [idUsuario])).rows;

export const listar = async (estado?: string) =>
  (await bd.query(
    `SELECT d.*, pu.nombre AS pasajero, cu.nombre AS conductor, ve.nro_movil
     FROM v_viaje_detalle d
     JOIN usuario pu ON pu.id_usuario = d.id_pasajero
     JOIN usuario cu ON cu.id_usuario = d.id_conductor
     JOIN vehiculo ve ON ve.id_vehiculo = d.id_vehiculo
     WHERE ($1::text IS NULL OR d.estado = $1)
     ORDER BY d.id_viaje DESC LIMIT 100`, [estado ?? null])).rows;

export const obtener = async (idViaje: number, quien: Sesion) => {
  const v = (await bd.query(
    `SELECT d.*, pg.medio, pg.monto_cobrado, pg.comprobante_ref, cal.puntaje, cal.comentario
     FROM v_viaje_detalle d
     LEFT JOIN pago pg ON pg.id_viaje = d.id_viaje
     LEFT JOIN calificacion cal ON cal.id_viaje = d.id_viaje
     WHERE d.id_viaje = $1`, [idViaje])).rows[0];
  if (!v) throw new ErrorHttp(404, 'Viaje no encontrado');
  const staff = quien.rol === 'operador' || quien.rol === 'directiva';
  if (!staff && !mismo(quien.id, v.id_pasajero) && !mismo(quien.id, v.id_conductor)) {
    throw new ErrorHttp(403, 'Este viaje no es tuyo');
  }
  return v;
};
