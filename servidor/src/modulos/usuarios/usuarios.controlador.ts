import { Request, Response } from 'express';
import { parsePhoneNumberFromString } from 'libphonenumber-js/max';
import { bd } from '../../config/bd';
import * as s from './usuarios.servicio';
import { ErrorHttp } from '../../utilidades/errores';
import { enumerado, idParam, requerido, sesionDe, telefonoValido } from '../../utilidades/validar';

// Además de tu telefonoValido: debe ser un celular boliviano real (8 dígitos que empiezan con 6 o 7)
function celularBoliviano(telefono: unknown) {
  telefonoValido(telefono);
  const n = parsePhoneNumberFromString(String(telefono), 'BO');
  requerido(!!n && n.isValid() && n.getType() === 'MOBILE', 'El teléfono no es un celular válido de Bolivia');
}

export const login = async (req: Request, res: Response) => {
  const { telefono, clave } = req.body ?? {};
  requerido(telefono && clave, 'Teléfono y clave requeridos');
  res.json(await s.iniciarSesion(String(telefono), String(clave)));
};

// Registro público: SIEMPRE crea pasajeros.
export const registrar = async (req: Request, res: Response) => {
  const { nombre, telefono, clave } = req.body ?? {};
  requerido(nombre, 'El nombre es requerido');
  celularBoliviano(telefono);
  requerido(typeof clave === 'string' && clave.length >= 6, 'La clave debe tener al menos 6 caracteres');
  res.status(201).json(await s.insertarUsuario(bd, 'pasajero', nombre, telefono, clave, false));
};

export const yo = async (req: Request, res: Response) => {
  res.json(await s.perfil(sesionDe(req).id));
};

export const cambiarClave = async (req: Request, res: Response) => {
  const { actual, nueva } = req.body ?? {};
  requerido(actual && typeof nueva === 'string' && nueva.length >= 6, 'La nueva clave debe tener al menos 6 caracteres');
  if (!(await s.cambiarClave(sesionDe(req).id, actual, nueva))) {
    throw new ErrorHttp(401, 'La clave actual es incorrecta');
  }
  res.json({ mensaje: 'Clave actualizada' });
};

// El presidente da de alta operadores de la central con clave temporal.
export const crearOperador = async (req: Request, res: Response) => {
  const { nombre, telefono, claveTemporal } = req.body ?? {};
  requerido(nombre, 'El nombre es requerido');
  celularBoliviano(telefono);
  requerido(typeof claveTemporal === 'string' && claveTemporal.length >= 6, 'La clave temporal debe tener al menos 6 caracteres');
  res.status(201).json(await s.insertarUsuario(bd, 'operador', nombre, telefono, claveTemporal, true));
};

// La central registra a un pasajero que pidió por WhatsApp o llamada: sin clave todavía.
export const crearPasajeroCentral = async (req: Request, res: Response) => {
  const { nombre, telefono } = req.body ?? {};
  requerido(nombre, 'El nombre es requerido');
  celularBoliviano(telefono);
  res.status(201).json(await s.insertarUsuario(bd, 'pasajero', nombre, telefono, null, false));
};

export const cambiarEstado = async (req: Request, res: Response) => {
  const id = idParam(req);
  const estado = enumerado(req.body?.estado, ['activo', 'bloqueado', 'inhabilitado'] as const, 'estado');
  if (String(id) === sesionDe(req).id) throw new ErrorHttp(409, 'No puedes cambiar el estado de tu propia cuenta');
  const u = await s.cambiarEstado(id, estado);
  if (!u) throw new ErrorHttp(404, 'Usuario no encontrado');
  res.json(u);
};