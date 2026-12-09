import { Request, Response, NextFunction } from 'express';
import { ErrorHttp } from '../utilidades/errores';

const mapaPg: Record<string, [number, string]> = {
  '23505': [409, 'Ya existe un registro con esos datos'],
  '23503': [400, 'Referencia a un registro que no existe'],
  '23514': [400, 'Los datos no cumplen una regla del sistema'],
  '23502': [400, 'Falta un dato obligatorio'],
  '22P02': [400, 'Un dato tiene un formato inválido'],
  '22007': [400, 'Una fecha tiene un formato inválido'],
  '22003': [400, 'Un número está fuera de rango'],
};

export const manejarErrores = (err: any, _req: Request, res: Response, _next: NextFunction): void => {
  if (err instanceof ErrorHttp) { res.status(err.estado).json({ mensaje: err.message }); return; }
  if (err?.type === 'entity.parse.failed') { res.status(400).json({ mensaje: 'El cuerpo no es un JSON válido' }); return; }
  const conocido = mapaPg[err?.code];
  if (conocido) { res.status(conocido[0]).json({ mensaje: conocido[1] }); return; }
  console.error(err);
  res.status(500).json({ mensaje: 'Error interno del servidor' });
};
