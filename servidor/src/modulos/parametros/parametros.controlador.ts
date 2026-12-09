import { Request, Response } from 'express';
import * as s from './parametros.servicio';
import { requerido, sesionDe } from '../../utilidades/validar';

export const listar = async (_req: Request, res: Response) => { res.json(await s.vigentes()); };

export const cambiar = async (req: Request, res: Response) => {
  const { clave, valor } = req.body ?? {};
  requerido(clave, 'La clave del parámetro es requerida');
  requerido(valor !== undefined && valor !== '' && Number.isFinite(Number(valor)), 'El valor debe ser numérico');
  res.status(201).json(await s.registrar(clave, String(valor), sesionDe(req).id));
};
