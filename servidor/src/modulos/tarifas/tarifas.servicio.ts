import { bd } from '../../config/bd';
import { leerParametros } from '../../utilidades/parametros';

export const listarZonas = async () =>
  (await bd.query(
    `SELECT id_zona, nombre, activa, ST_AsGeoJSON(poligono)::json AS poligono FROM zona ORDER BY nombre`)).rows;

export const crearZona = async (nombre: string, poligonoWkt: string) =>
  (await bd.query(
    `INSERT INTO zona (nombre, poligono) VALUES ($1, $2) RETURNING id_zona, nombre, activa`,
    [nombre, poligonoWkt])).rows[0];

export const tarifaVigente = async (idZona: number) =>
  (await bd.query(
    `SELECT * FROM tarifa_zona
     WHERE id_zona = $1 AND vigente_desde <= now()
     ORDER BY vigente_desde DESC LIMIT 1`, [idZona])).rows[0];

export const historialTarifas = async (idZona: number) =>
  (await bd.query(
    `SELECT * FROM tarifa_zona WHERE id_zona = $1 ORDER BY vigente_desde DESC`, [idZona])).rows;

// La tarifa nueva rige después de vigencia_tarifa_dias (mínimo 5, que exige la restricción de la tabla).
export const programarTarifa = async (
  idZona: number, base: number, min: number, max: number, idUsuario: string) => {
  const dias = Math.max(5, Math.ceil((await leerParametros()).vigencia_tarifa_dias));
  return (await bd.query(
    `INSERT INTO tarifa_zona (id_zona, tarifa_base, rango_min, rango_max, registrada_en, vigente_desde, registrado_por)
     VALUES ($1, $2, $3, $4, now(), now() + ($5::int * interval '1 day'), $6)
     RETURNING *`,
    [idZona, base, min, max, dias, idUsuario])).rows[0];
};

// Zona y tarifa vigente que corresponden a un punto (lo usa la app del pasajero antes de pedir).
export const consultaPorPunto = async (lat: number, lng: number) =>
  (await bd.query(
    `SELECT z.id_zona, z.nombre AS zona, t.tarifa_base, t.rango_min, t.rango_max
     FROM zona z
     LEFT JOIN LATERAL (
       SELECT tarifa_base, rango_min, rango_max FROM tarifa_zona
       WHERE id_zona = z.id_zona AND vigente_desde <= now()
       ORDER BY vigente_desde DESC LIMIT 1) t ON true
     WHERE z.activa AND ST_Covers(z.poligono, ST_SetSRID(ST_MakePoint($1, $2), 4326)::geography)
     LIMIT 1`, [lng, lat])).rows[0];
