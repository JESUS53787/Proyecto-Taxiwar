import { bd } from '../../config/bd';

export const vigentes = async () =>
  (await bd.query(
    `SELECT p.clave, p.valor, p.unidad, d.descripcion, p.vigente_desde
     FROM v_parametro_vigente p JOIN parametro_definicion d ON d.clave = p.clave
     ORDER BY p.clave`)).rows;

// Un cambio inserta una fila nueva (no modifica la anterior): queda el historial de qué regía en cada momento.
export const registrar = async (clave: string, valor: string, idUsuario: string) =>
  (await bd.query(
    `INSERT INTO parametro_sistema (clave, vigente_desde, valor, registrado_por)
     VALUES ($1, now(), $2, $3) RETURNING clave, valor, vigente_desde`,
    [clave, valor, idUsuario])).rows[0];
