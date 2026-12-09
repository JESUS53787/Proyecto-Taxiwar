import { Request, Response } from 'express';
import * as s from './tiempo_real.servicio';
import { coordenada, sesionDe } from '../../utilidades/validar';

export const reportarUbicacion = async (req: Request, res: Response) => {
  const { lat, lng } = coordenada(req.body, 'La ubicación');
  const precision = typeof req.body.precisionM === 'number' ? req.body.precisionM : null;
  const registradaEn = typeof req.body.registradaEn === 'string' ? req.body.registradaEn : null;
  await s.registrarUbicacion(sesionDe(req).id, lat, lng, precision, registradaEn);
  res.status(201).json({ ok: true });
};

export const unidades = async (_req: Request, res: Response) => { res.json(await s.unidades()); };

export const miConductor = async (req: Request, res: Response) => { res.json(await s.miConductor(sesionDe(req).id)); };
