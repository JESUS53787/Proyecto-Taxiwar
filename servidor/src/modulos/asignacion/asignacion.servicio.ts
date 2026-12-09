import { bd } from '../../config/bd';
import { ErrorHttp } from '../../utilidades/errores';
import { transaccion } from '../../utilidades/transaccion';
import { leerParametros } from '../../utilidades/parametros';
import { hungaro } from './hungaro';

// No hay motor de rutas: el tiempo de llegada se estima con la distancia en línea recta y esta velocidad.
const VELOCIDAD_KMH = 25;
const COSTO_INVALIDO = 1e6;
// Solo cuentan las unidades que reportaron ubicación en este plazo.
const UBICACION_MAX_ANTIGUEDAD = '2 minutes';

let ejecutando = false;

const SQL_CANDIDATOS = `
  WITH ult AS (
    SELECT DISTINCT ON (id_turno) id_turno, posicion
    FROM ubicacion_unidad
    WHERE recibida_en > now() - interval '${UBICACION_MAX_ANTIGUEDAD}'
    ORDER BY id_turno, registrada_en DESC
  ),
  unidades AS (
    SELECT t.id_turno, ult.posicion, v.tipo,
           EXTRACT(EPOCH FROM (now() - GREATEST(t.inicio_en, COALESCE(
             (SELECT max(vj.fin_en) FROM viaje vj JOIN asignacion a2 ON a2.id_asignacion = vj.id_asignacion
              WHERE a2.id_turno = t.id_turno), t.inicio_en)))) / 60 AS espera_min
    FROM turno t
    JOIN ult ON ult.id_turno = t.id_turno
    JOIN vehiculo v ON v.id_vehiculo = t.id_vehiculo AND v.habilitado
    JOIN conductor c ON c.id_usuario = t.id_conductor AND c.estado_afiliacion = 'habilitado'
    WHERE t.fin_en IS NULL AND t.disponibilidad = 'disponible'
      AND t.inicio_en + ($1::float8 * interval '1 hour') > now()
      AND NOT EXISTS (SELECT 1 FROM asignacion a WHERE a.id_turno = t.id_turno AND a.estado IN ('ofertada', 'aceptada'))
  )
  SELECT s.id_solicitud, u.id_turno, u.espera_min::float8 AS espera_min,
         ST_Distance(s.origen, u.posicion) / 1000 AS dist_km
  FROM solicitud s
  JOIN unidades u ON ST_DWithin(s.origen, u.posicion, $2::float8)
  WHERE s.estado = 'pendiente'
    AND NOT EXISTS (SELECT 1 FROM asignacion a WHERE a.id_solicitud = s.id_solicitud AND a.estado IN ('ofertada', 'aceptada'))
    AND NOT EXISTS (SELECT 1 FROM asignacion a WHERE a.id_solicitud = s.id_solicitud AND a.id_turno = u.id_turno)
    AND (s.tipo_movil_exigido IS NULL OR s.tipo_movil_exigido = u.tipo)
  ORDER BY s.creada_en`;

// Una ejecución del algoritmo: preselecciona candidatos, calcula costos y asigna con el método húngaro.
export const ejecutarVentana = async () => {
  if (ejecutando) return { omitido: true, solicitudes: 0, asignaciones: 0 };
  ejecutando = true;
  try {
    const p = await leerParametros();
    const inicio = new Date();
    const { rows } = await bd.query(SQL_CANDIDATOS, [p.duracion_turno_max, p.radio_preseleccion * 1000]);
    if (!rows.length) return { solicitudes: 0, asignaciones: 0 };

    // Preselección: las candidatos_max unidades más cercanas a cada solicitud.
    const porSolicitud = new Map<string, any[]>();
    for (const r of rows) {
      const k = String(r.id_solicitud);
      if (!porSolicitud.has(k)) porSolicitud.set(k, []);
      porSolicitud.get(k)!.push(r);
    }
    const columnas = new Map<string, number>();             // id_turno -> índice de columna
    const elegidos = new Map<string, any[]>();
    for (const [k, lista] of porSolicitud) {
      const top = lista.sort((a, b) => a.dist_km - b.dist_km).slice(0, p.candidatos_max);
      elegidos.set(k, top);
      for (const r of top) {
        const t = String(r.id_turno);
        if (!columnas.has(t)) columnas.set(t, columnas.size);
      }
    }

    // Costo = α·(tiempo/T_max) + β·(distancia/D_max) − γ·(espera/E_max), cada término acotado a 1.
    // La espera resta: la unidad que más lleva sin viaje tiene ventaja.
    const filas = [...elegidos.keys()];
    const turnos = [...columnas.keys()];
    const matriz = filas.map(() => Array(turnos.length).fill(COSTO_INVALIDO) as number[]);
    const detalle = new Map<string, { costo: number; eta: number; dist: number }>();
    filas.forEach((k, i) => {
      for (const r of elegidos.get(k)!) {
        const dist = Number(r.dist_km);
        const eta = (dist / VELOCIDAD_KMH) * 60;
        const espera = Number(r.espera_min);
        const costo = p.peso_alfa * Math.min(eta / p.tiempo_max, 1)
                    + p.peso_beta * Math.min(dist / p.distancia_max, 1)
                    - p.peso_gamma * Math.min(espera / p.espera_max, 1);
        matriz[i][columnas.get(String(r.id_turno))!] = costo;
        detalle.set(`${k}|${r.id_turno}`, { costo, eta, dist });
      }
    });

    const resultado = hungaro(matriz);
    const pares = resultado
      .map((j, i) => ({ i, j }))
      .filter(({ i, j }) => j >= 0 && matriz[i][j] < COSTO_INVALIDO);
    if (!pares.length) return { solicitudes: filas.length, asignaciones: 0 };

    const creadas = await transaccion(async (c) => {
      const idVentana = (await c.query(
        'INSERT INTO ventana_asignacion (inicio_en, fin_en) VALUES ($1, now()) RETURNING id_ventana', [inicio])).rows[0].id_ventana;
      let n = 0;
      for (const { i, j } of pares) {
        const idSolicitud = filas[i];
        const idTurno = turnos[j];
        const marcada = await c.query(
          `UPDATE solicitud SET estado = 'asignada', actualizada_en = now()
           WHERE id_solicitud = $1 AND estado = 'pendiente'`, [idSolicitud]);
        if (!marcada.rowCount) continue;                     // la cancelaron mientras se calculaba
        const d = detalle.get(`${idSolicitud}|${idTurno}`)!;
        await c.query(
          `INSERT INTO asignacion (id_solicitud, id_turno, id_ventana, costo, eta_min, distancia_vacio_km, vence_en)
           VALUES ($1, $2, $3, $4, $5, $6, now() + ($7::float8 * interval '1 second'))`,
          [idSolicitud, idTurno, idVentana, d.costo.toFixed(4), d.eta.toFixed(2), d.dist.toFixed(2), p.plazo_aceptacion]);
        await c.query(
          `INSERT INTO historial_estado_solicitud (id_solicitud, estado_nuevo, cambiado_por) VALUES ($1, 'asignada', NULL)`,
          [idSolicitud]);
        n++;
      }
      return n;
    });
    return { solicitudes: filas.length, asignaciones: creadas };
  } finally {
    ejecutando = false;
  }
};

// Cola de limpieza: ofertas sin respuesta, propuestas vencidas y negociaciones que nadie inició.
const DEVOLVER_A_PENDIENTE = `
  t AS (UPDATE turno SET disponibilidad = 'disponible'
        WHERE id_turno IN (SELECT id_turno FROM a) AND fin_en IS NULL AND disponibilidad = 'ocupado' RETURNING 1),
  s AS (UPDATE solicitud SET estado = 'pendiente', actualizada_en = now()
        WHERE id_solicitud IN (SELECT id_solicitud FROM a) AND estado = 'asignada' RETURNING id_solicitud)
  INSERT INTO historial_estado_solicitud (id_solicitud, estado_nuevo) SELECT id_solicitud, 'pendiente' FROM s`;

export const expirar = async () => {
  const p = await leerParametros();
  await transaccion(async (c) => {
    // 1) El conductor no respondió la oferta a tiempo.
    await c.query(
      `WITH a AS (UPDATE asignacion SET estado = 'sin_respuesta'
                  WHERE estado = 'ofertada' AND vence_en < now() RETURNING id_asignacion, id_solicitud, id_turno),
       ${DEVOLVER_A_PENDIENTE}`);
    // 2) Una propuesta de tarifa venció sin respuesta.
    await c.query(
      `WITH pv AS (UPDATE propuesta_tarifa SET resultado = 'vencida'
                   WHERE resultado = 'pendiente' AND vence_en < now() RETURNING id_asignacion),
            a AS (UPDATE asignacion SET estado = 'sin_respuesta'
                  WHERE id_asignacion IN (SELECT id_asignacion FROM pv) AND estado = 'aceptada'
                  RETURNING id_asignacion, id_solicitud, id_turno),
       ${DEVOLVER_A_PENDIENTE}`);
    // 3) El conductor aceptó pero el pasajero no inició la negociación dentro del plazo de una ronda.
    await c.query(
      `WITH a AS (UPDATE asignacion x SET estado = 'sin_respuesta' FROM solicitud s
                  WHERE s.id_solicitud = x.id_solicitud AND x.estado = 'aceptada' AND s.estado = 'asignada'
                    AND x.respondida_en < now() - ($1::float8 * interval '1 second')
                    AND NOT EXISTS (SELECT 1 FROM propuesta_tarifa pt WHERE pt.id_asignacion = x.id_asignacion)
                  RETURNING x.id_asignacion, x.id_solicitud, x.id_turno),
       ${DEVOLVER_A_PENDIENTE}`, [p.duracion_ronda]);
  });
};

// Asignación manual de la central: queda con operador y motivo (regla de la tabla asignacion).
export const asignarManual = (d: { idSolicitud: number; idTurno: number; motivo: string }, idOperador: string) =>
  transaccion(async (c) => {
    const p = await leerParametros();
    const sol = (await c.query(
      'SELECT estado FROM solicitud WHERE id_solicitud = $1 FOR UPDATE', [d.idSolicitud])).rows[0];
    if (!sol) throw new ErrorHttp(404, 'Solicitud no encontrada');
    if (sol.estado !== 'pendiente') throw new ErrorHttp(409, 'La solicitud ya no está pendiente');

    const turno = (await c.query(
      `SELECT t.disponibilidad FROM turno t
       WHERE t.id_turno = $1 AND t.fin_en IS NULL
         AND NOT EXISTS (SELECT 1 FROM asignacion a WHERE a.id_turno = t.id_turno AND a.estado IN ('ofertada', 'aceptada'))`,
      [d.idTurno])).rows[0];
    if (!turno) throw new ErrorHttp(409, 'El turno no existe, está cerrado o ya tiene una oferta en curso');
    if (turno.disponibilidad !== 'disponible') throw new ErrorHttp(409, 'La unidad no está disponible');

    const a = (await c.query(
      `INSERT INTO asignacion (id_solicitud, id_turno, id_operador, motivo, vence_en)
       VALUES ($1, $2, $3, $4, now() + ($5::float8 * interval '1 second'))
       RETURNING id_asignacion, vence_en`,
      [d.idSolicitud, d.idTurno, idOperador, d.motivo, p.plazo_aceptacion])).rows[0];
    await c.query(
      `UPDATE solicitud SET estado = 'asignada', actualizada_en = now() WHERE id_solicitud = $1`, [d.idSolicitud]);
    await c.query(
      `INSERT INTO historial_estado_solicitud (id_solicitud, estado_nuevo, cambiado_por) VALUES ($1, 'asignada', $2)`,
      [d.idSolicitud, idOperador]);
    return a;
  });

// Ofertas (y negociación en curso) de la unidad del conductor.
export const misOfertas = async (idConductor: string) =>
  (await bd.query(
    `SELECT a.id_asignacion, a.estado, a.vence_en, a.eta_min, a.distancia_vacio_km,
            pu.nombre AS pasajero,
            ST_Y(s.origen::geometry) AS origen_lat, ST_X(s.origen::geometry) AS origen_lng, s.origen_referencia,
            ST_Y(s.destino::geometry) AS destino_lat, ST_X(s.destino::geometry) AS destino_lng, s.destino_descripcion,
            s.lleva_equipaje, s.tipo_movil_exigido, tf.tarifa_base, tf.rango_min, tf.rango_max
     FROM asignacion a
     JOIN turno t ON t.id_turno = a.id_turno
     JOIN solicitud s ON s.id_solicitud = a.id_solicitud
     JOIN usuario pu ON pu.id_usuario = s.id_pasajero
     LEFT JOIN v_solicitud_zona vz ON vz.id_solicitud = s.id_solicitud
     LEFT JOIN LATERAL (
       SELECT tarifa_base, rango_min, rango_max FROM tarifa_zona
       WHERE id_zona = vz.id_zona AND vigente_desde <= now() ORDER BY vigente_desde DESC LIMIT 1) tf ON true
     WHERE t.id_conductor = $1 AND s.estado = 'asignada'
       AND (a.estado = 'aceptada' OR (a.estado = 'ofertada' AND a.vence_en > now()))
     ORDER BY a.ofertada_en`, [idConductor])).rows;

export const responderOferta = (idAsignacion: number, idConductor: string, accion: 'aceptar' | 'rechazar') =>
  transaccion(async (c) => {
    const a = (await c.query(
      `SELECT a.id_asignacion, a.id_solicitud, a.id_turno, a.estado, a.vence_en, t.id_conductor
       FROM asignacion a JOIN turno t ON t.id_turno = a.id_turno
       WHERE a.id_asignacion = $1 FOR UPDATE OF a`, [idAsignacion])).rows[0];
    if (!a) throw new ErrorHttp(404, 'Oferta no encontrada');
    if (String(a.id_conductor) !== String(idConductor)) throw new ErrorHttp(403, 'Esta oferta no es para ti');
    if (a.estado !== 'ofertada') throw new ErrorHttp(409, 'La oferta ya fue respondida o venció');
    if (new Date(a.vence_en) <= new Date()) throw new ErrorHttp(409, 'El plazo para responder terminó');

    const sol = (await c.query('SELECT estado FROM solicitud WHERE id_solicitud = $1 FOR UPDATE', [a.id_solicitud])).rows[0];
    if (sol.estado !== 'asignada') throw new ErrorHttp(409, 'La solicitud ya no está disponible');

    if (accion === 'aceptar') {
      const reservado = await c.query(
        `UPDATE turno SET disponibilidad = 'ocupado'
         WHERE id_turno = $1 AND fin_en IS NULL AND disponibilidad = 'disponible'`, [a.id_turno]);
      if (!reservado.rowCount) throw new ErrorHttp(409, 'Tu unidad ya no está disponible');
      await c.query(`UPDATE asignacion SET estado = 'aceptada', respondida_en = now() WHERE id_asignacion = $1`, [idAsignacion]);
      return { estado: 'aceptada', mensaje: 'Oferta aceptada: ahora se negocia la tarifa con el pasajero' };
    }

    await c.query(`UPDATE asignacion SET estado = 'rechazada', respondida_en = now() WHERE id_asignacion = $1`, [idAsignacion]);
    await c.query(`UPDATE solicitud SET estado = 'pendiente', actualizada_en = now() WHERE id_solicitud = $1`, [a.id_solicitud]);
    await c.query(
      `INSERT INTO historial_estado_solicitud (id_solicitud, estado_nuevo, cambiado_por) VALUES ($1, 'pendiente', $2)`,
      [a.id_solicitud, idConductor]);
    return { estado: 'rechazada', mensaje: 'Oferta rechazada' };
  });

export const ventanas = async () =>
  (await bd.query('SELECT * FROM v_ventana_resumen ORDER BY id_ventana DESC LIMIT 50')).rows;
