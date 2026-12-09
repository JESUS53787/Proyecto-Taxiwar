import { Request, Response } from 'express';
import * as s from './tarifas.servicio';
import { ErrorHttp } from '../../utilidades/errores';
import { idParam, requerido, sesionDe } from '../../utilidades/validar';

export const listarZonas = async (_req: Request, res: Response) => { res.json(await s.listarZonas()); };

export const crearZona = async (req: Request, res: Response) => {
  const { nombre, poligono } = req.body ?? {};
  requerido(nombre && poligono, 'nombre y poligono (texto WKT) son requeridos');
  res.status(201).json(await s.crearZona(nombre, poligono));
};

export const tarifaVigente = async (req: Request, res: Response) => {
  const t = await s.tarifaVigente(idParam(req));
  if (!t) throw new ErrorHttp(404, 'La zona no tiene una tarifa vigente');
  res.json(t);
};

export const historial = async (req: Request, res: Response) => { res.json(await s.historialTarifas(idParam(req))); };

export const programarTarifa = async (req: Request, res: Response) => {
  const [b, mn, mx] = [req.body?.tarifaBase, req.body?.rangoMin, req.body?.rangoMax].map(Number);
  if ([b, mn, mx].some(n => !Number.isFinite(n) || n <= 0) || !(mn <= b && b <= mx)) {
    throw new ErrorHttp(400, 'Se requiere rangoMin <= tarifaBase <= rangoMax, todos positivos');
  }
  res.status(201).json(await s.programarTarifa(idParam(req), b, mn, mx, sesionDe(req).id));
};

export const consulta = async (req: Request, res: Response) => {
  const lat = Number(req.query.lat), lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) throw new ErrorHttp(400, 'lat y lng son requeridos');
  const r = await s.consultaPorPunto(lat, lng);
  if (!r) throw new ErrorHttp(404, 'Ese punto está fuera de las zonas de servicio');
  res.json(r);
};
