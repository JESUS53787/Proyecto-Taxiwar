import { Request, Response } from 'express';
import * as s from './viajes.servicio';
import { enumerado, idParam, numeroPositivo, requerido, sesionDe } from '../../utilidades/validar';

export const proponer = async (req: Request, res: Response) => {
  const monto = numeroPositivo(req.body?.monto, 'monto');
  res.status(201).json(await s.proponer(idParam(req, 'idAsignacion'), sesionDe(req).id, monto));
};

export const responder = async (req: Request, res: Response) => {
  const accion = enumerado(req.body?.accion, ['aceptar', 'rechazar', 'contraoferta'] as const, 'accion');
  const monto = accion === 'contraoferta' ? numeroPositivo(req.body?.monto, 'monto') : undefined;
  res.json(await s.responder(idParam(req, 'idPropuesta'), sesionDe(req).id, accion, monto));
};

export const verNegociacion = async (req: Request, res: Response) => {
  res.json(await s.verNegociacion(idParam(req, 'idAsignacion'), sesionDe(req)));
};

export const avisarCercania = async (req: Request, res: Response) => { res.json(await s.avisarCercania(idParam(req), sesionDe(req).id)); };
export const iniciar = async (req: Request, res: Response) => { res.json(await s.iniciar(idParam(req), sesionDe(req).id)); };
export const ausencia = async (req: Request, res: Response) => { res.json(await s.reportarAusencia(idParam(req), sesionDe(req).id)); };

export const finalizar = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  const medio = enumerado(b.medio, ['qr', 'efectivo'] as const, 'medio');
  const montoCobrado = b.montoCobrado === undefined ? undefined : Number(b.montoCobrado);
  requerido(montoCobrado === undefined || (Number.isFinite(montoCobrado) && montoCobrado >= 0), 'montoCobrado inválido');
  res.json(await s.finalizar(idParam(req), sesionDe(req).id, { medio, montoCobrado, comprobanteRef: b.comprobanteRef ?? null }));
};

export const calificar = async (req: Request, res: Response) => {
  const puntaje = Number(req.body?.puntaje);
  requerido(Number.isInteger(puntaje) && puntaje >= 1 && puntaje <= 5, 'El puntaje debe ser un entero de 1 a 5');
  const comentario = req.body?.comentario ? String(req.body.comentario).slice(0, 300) : null;
  res.status(201).json(await s.calificar(idParam(req), sesionDe(req).id, puntaje, comentario));
};

export const activo = async (req: Request, res: Response) => { res.json(await s.activoDe(sesionDe(req).id)); };
export const mios = async (req: Request, res: Response) => { res.json(await s.misViajes(sesionDe(req).id)); };

export const listar = async (req: Request, res: Response) => {
  const estado = req.query.estado as string | undefined;
  if (estado) enumerado(estado, ['en_curso', 'finalizado', 'cancelado'] as const, 'estado');
  res.json(await s.listar(estado));
};

export const obtener = async (req: Request, res: Response) => { res.json(await s.obtener(idParam(req), sesionDe(req))); };
