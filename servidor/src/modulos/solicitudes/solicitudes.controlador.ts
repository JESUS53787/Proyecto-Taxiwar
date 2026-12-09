import { Request, Response } from 'express';
import * as s from './solicitudes.servicio';
import {
  coordenada, enumerado, idParam, requerido, sesionDe, telefonoValido,
} from '../../utilidades/validar';

const leerDatos = (b: any) => {
  const tipo = b.tipoMovilExigido == null ? null : enumerado(b.tipoMovilExigido, ['auto', 'vagoneta'] as const, 'tipoMovilExigido');
  return {
    origen: coordenada(b.origen, 'origen'),
    destino: coordenada(b.destino, 'destino'),
    origenReferencia: b.origenReferencia ?? null,
    destinoDescripcion: b.destinoDescripcion ?? null,
    tipoMovilExigido: tipo,
    llevaEquipaje: b.llevaEquipaje === true,
  };
};

// El pasajero pide desde la app.
export const crear = async (req: Request, res: Response) => {
  const d = leerDatos(req.body ?? {});
  res.status(201).json(await s.crearSolicitud({ ...d, idPasajero: sesionDe(req).id, canal: 'app' }));
};

// La central registra una solicitud recibida por WhatsApp o llamada.
export const crearDesdeCentral = async (req: Request, res: Response) => {
  const b = req.body ?? {};
  const canal = enumerado(b.canal, ['whatsapp', 'llamada'] as const, 'canal');
  requerido(b.pasajero?.nombre, 'pasajero.nombre es requerido');
  telefonoValido(b.pasajero?.telefono);
  const idPasajero = await s.obtenerOCrearPasajero(b.pasajero.nombre, b.pasajero.telefono);
  const d = leerDatos(b);
  res.status(201).json(await s.crearSolicitud({ ...d, idPasajero, idOperador: sesionDe(req).id, canal }));
};

export const activa = async (req: Request, res: Response) => { res.json(await s.activaDelPasajero(sesionDe(req).id)); };

export const mias = async (req: Request, res: Response) => { res.json(await s.historialDelPasajero(sesionDe(req).id)); };

export const listar = async (req: Request, res: Response) => {
  const estado = req.query.estado as string | undefined;
  if (estado) enumerado(estado, ['pendiente', 'asignada', 'aceptada', 'en_curso', 'finalizada', 'cancelada'] as const, 'estado');
  res.json(await s.listarParaCentral(estado));
};

export const historial = async (req: Request, res: Response) => { res.json(await s.historialDeEstados(idParam(req))); };

export const cancelar = async (req: Request, res: Response) => {
  const motivo = String(req.body?.motivo ?? '').trim();
  requerido(motivo.length > 0 && motivo.length <= 200, 'El motivo es requerido (máximo 200 caracteres)');
  res.json(await s.cancelar(idParam(req), sesionDe(req), motivo));
};
