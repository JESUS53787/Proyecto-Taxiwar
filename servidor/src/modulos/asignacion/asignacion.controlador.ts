import { Request, Response } from 'express';
import * as s from './asignacion.servicio';
import { enumerado, idParam, numeroPositivo, requerido, sesionDe } from '../../utilidades/validar';

export const ejecutar = async (_req: Request, res: Response) => {
  await s.expirar();
  res.json(await s.ejecutarVentana());
};

export const manual = async (req: Request, res: Response) => {
  const idSolicitud = numeroPositivo(req.body?.idSolicitud, 'idSolicitud');
  const idTurno = numeroPositivo(req.body?.idTurno, 'idTurno');
  const motivo = String(req.body?.motivo ?? '').trim();
  requerido(motivo.length > 0 && motivo.length <= 200, 'El motivo es requerido (máximo 200 caracteres)');
  res.status(201).json(await s.asignarManual({ idSolicitud, idTurno, motivo }, sesionDe(req).id));
};

export const misOfertas = async (req: Request, res: Response) => { res.json(await s.misOfertas(sesionDe(req).id)); };

export const responder = async (req: Request, res: Response) => {
  const accion = enumerado(req.body?.accion, ['aceptar', 'rechazar'] as const, 'accion');
  res.json(await s.responderOferta(idParam(req), sesionDe(req).id, accion));
};

export const ventanas = async (_req: Request, res: Response) => { res.json(await s.ventanas()); };
