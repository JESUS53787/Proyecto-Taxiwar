import { Request, Response } from 'express';
import * as s from './cuotas.servicio';
import { enumerado, fechaIso, idParam, numeroPositivo, requerido, sesionDe } from '../../utilidades/validar';

export const generar = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  const semana = fechaIso(b.semanaDesde, 'semanaDesde');
  const monto = numeroPositivo(b.monto, 'monto');
  const idConductor = b.idConductor === undefined ? undefined : numeroPositivo(b.idConductor, 'idConductor');
  const creadas = await s.generar(semana, monto, idConductor);
  res.status(201).json({ creadas: creadas.length, cuotas: creadas });
};

export const listar = async (req: Request, res: Response) => {
  const q = req.query;
  if (q.estado) enumerado(q.estado, ['pendiente', 'pagada', 'vencida'] as const, 'estado');
  if (q.semana) fechaIso(q.semana, 'semana');
  res.json(await s.listar({
    estado: q.estado as string | undefined,
    semana: q.semana as string | undefined,
    idConductor: q.conductor ? numeroPositivo(q.conductor, 'conductor') : undefined,
  }));
};

export const mias = async (req: Request, res: Response) => { res.json(await s.delConductor(sesionDe(req).id)); };

export const pagar = async (req: Request, res: Response) => { res.json(await s.pagar(idParam(req), sesionDe(req).id)); };

export const sancionar = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  const idConductor = numeroPositivo(b.idConductor, 'idConductor');
  const tipo = enumerado(b.tipo, ['advertencia', 'suspension', 'inhabilitacion'] as const, 'tipo');
  const motivo = String(b.motivo ?? '').trim();
  requerido(motivo.length > 0 && motivo.length <= 300, 'El motivo es requerido (máximo 300 caracteres)');
  const desde = b.desde === undefined ? null : fechaIso(b.desde, 'desde');
  const hasta = b.hasta === undefined ? null : fechaIso(b.hasta, 'hasta');
  const idCuota = b.idCuota === undefined ? null : numeroPositivo(b.idCuota, 'idCuota');
  res.status(201).json(await s.sancionar({ idConductor, tipo, motivo, desde, hasta, idCuota }, sesionDe(req).id));
};

export const listarSanciones = async (_req: Request, res: Response) => { res.json(await s.listarSanciones()); };

export const misSanciones = async (req: Request, res: Response) => { res.json(await s.listarSanciones(sesionDe(req).id)); };
