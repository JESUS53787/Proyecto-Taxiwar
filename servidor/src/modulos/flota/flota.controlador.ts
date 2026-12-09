import { Request, Response } from 'express';
import * as s from './flota.servicio';
import { ErrorHttp } from '../../utilidades/errores';
import {
  enumerado, fechaIso, idParam, numeroPositivo, requerido, sesionDe, telefonoValido,
} from '../../utilidades/validar';

// ---------- Conductores ----------
export const crearConductor = async (req: Request, res: Response) => {
  const { nombre, telefono, claveTemporal, nroLicencia, afiliadoDesde } = req.body ?? {};
  requerido(nombre, 'El nombre es requerido');
  telefonoValido(telefono);
  requerido(typeof claveTemporal === 'string' && claveTemporal.length >= 6, 'La clave temporal debe tener al menos 6 caracteres');
  requerido(nroLicencia, 'El número de licencia es requerido');
  if (afiliadoDesde !== undefined) fechaIso(afiliadoDesde, 'afiliadoDesde');
  res.status(201).json(await s.crearConductor({ nombre, telefono, claveTemporal, nroLicencia, afiliadoDesde }, sesionDe(req).id));
};

export const listarConductores = async (req: Request, res: Response) => {
  const estado = req.query.estado as string | undefined;
  if (estado) enumerado(estado, ['habilitado', 'suspendido', 'inhabilitado'] as const, 'estado');
  res.json(await s.listarConductores(estado));
};

export const obtenerConductor = async (req: Request, res: Response) => {
  const c = await s.obtenerConductor(idParam(req));
  if (!c) throw new ErrorHttp(404, 'Conductor no encontrado');
  res.json(c);
};

export const cambiarEstadoConductor = async (req: Request, res: Response) => {
  const estado = enumerado(req.body?.estado, ['habilitado', 'suspendido', 'inhabilitado'] as const, 'estado');
  res.json(await s.cambiarEstadoConductor(idParam(req), estado));
};

// ---------- Vehículos ----------
export const crearVehiculo = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  numeroPositivo(b.nroMovil, 'nroMovil');
  requerido(b.placa, 'La placa es requerida');
  enumerado(b.tipo, ['auto', 'vagoneta'] as const, 'tipo');
  res.status(201).json(await s.crearVehiculo(b));
};

export const listarVehiculos = async (_req: Request, res: Response) => { res.json(await s.listarVehiculos()); };

export const actualizarVehiculo = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  if ('tipo' in b) enumerado(b.tipo, ['auto', 'vagoneta'] as const, 'tipo');
  res.json(await s.actualizarVehiculo(idParam(req), b));
};

// ---------- Turnos ----------
export const iniciarTurno = async (req: Request, res: Response) => {
  const idVehiculo = numeroPositivo(req.body?.idVehiculo, 'idVehiculo');
  res.status(201).json(await s.iniciarTurno(sesionDe(req).id, idVehiculo));
};

export const finalizarTurno = async (req: Request, res: Response) => {
  res.json(await s.finalizarTurno(sesionDe(req).id));
};

export const cambiarDisponibilidad = async (req: Request, res: Response) => {
  const d = enumerado(req.body?.disponibilidad, ['disponible', 'fuera_servicio'] as const, 'disponibilidad');
  res.json(await s.cambiarDisponibilidad(sesionDe(req).id, d));
};

export const turnoActivo = async (req: Request, res: Response) => { res.json(await s.turnoActivo(sesionDe(req).id)); };

export const turnosAbiertos = async (_req: Request, res: Response) => { res.json(await s.turnosAbiertos()); };
