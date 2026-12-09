import { Request } from 'express';
import { ErrorHttp } from './errores';

export interface Sesion { id: string; rol: string }

export const sesionDe = (req: Request): Sesion => (req as any).sesion as Sesion;

export const idParam = (req: Request, nombre = 'id'): number => {
  const n = Number(req.params[nombre]);
  if (!Number.isInteger(n) || n <= 0) throw new ErrorHttp(400, `Parámetro ${nombre} inválido`);
  return n;
};

export const requerido = (cond: unknown, mensaje: string): void => {
  if (!cond) throw new ErrorHttp(400, mensaje);
};

export const numeroPositivo = (v: unknown, nombre: string): number => {
  const n = Number(v);
  if (v === undefined || v === null || v === '' || !Number.isFinite(n) || n <= 0) {
    throw new ErrorHttp(400, `${nombre} debe ser un número positivo`);
  }
  return n;
};

export const telefonoValido = (v: unknown): string => {
  if (typeof v !== 'string' || !/^\+?\d{7,15}$/.test(v)) {
    throw new ErrorHttp(400, 'El teléfono debe tener entre 7 y 15 dígitos');
  }
  return v;
};

export const fechaIso = (v: unknown, nombre: string): string => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    throw new ErrorHttp(400, `${nombre} debe tener formato AAAA-MM-DD`);
  }
  return v;
};

export const coordenada = (p: any, nombre: string): { lat: number; lng: number } => {
  if (!p || typeof p.lat !== 'number' || typeof p.lng !== 'number'
      || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) {
    throw new ErrorHttp(400, `${nombre} requiere lat y lng numéricos válidos`);
  }
  return { lat: p.lat, lng: p.lng };
};

export const enumerado = <T extends string>(v: unknown, validos: readonly T[], nombre: string): T => {
  if (!validos.includes(v as T)) {
    throw new ErrorHttp(400, `${nombre} debe ser uno de: ${validos.join(', ')}`);
  }
  return v as T;
};
