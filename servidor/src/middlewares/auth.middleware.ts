import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { bd } from '../config/bd';
import { Sesion } from '../utilidades/validar';

export const verificarToken = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const token = req.headers.authorization?.split(' ')[1];
  if (!token) { res.status(401).json({ mensaje: 'Token requerido' }); return; }

  let datos: Sesion;
  try {
    datos = jwt.verify(token, process.env.JWT_SECRET as string) as unknown as Sesion;
  } catch {
    res.status(401).json({ mensaje: 'Token inválido o vencido' });
    return;
  }

  // Se consulta el estado en cada petición para que un bloqueo surta efecto de inmediato.
  const { rows } = await bd.query('SELECT estado FROM usuario WHERE id_usuario = $1', [datos.id]);
  if (!rows[0]) { res.status(401).json({ mensaje: 'Usuario inexistente' }); return; }
  if (rows[0].estado !== 'activo') {
    res.status(403).json({ mensaje: 'Cuenta bloqueada o inhabilitada' });
    return;
  }
  (req as any).sesion = datos;
  next();
};

export const soloRoles = (...roles: string[]) =>
  (req: Request, res: Response, next: NextFunction): void => {
    const sesion = (req as any).sesion as Sesion | undefined;
    if (!sesion || !roles.includes(sesion.rol)) {
      res.status(403).json({ mensaje: 'No tienes permiso' });
      return;
    }
    next();
  };

// Solo el presidente registra conductores, sanciona y cambia estados (P40).
export const soloPresidente = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  const sesion = (req as any).sesion as Sesion | undefined;
  const { rows } = await bd.query(
    'SELECT 1 FROM miembro_directiva WHERE id_usuario = $1 AND es_presidente', [sesion?.id ?? null]);
  if (!rows.length) { res.status(403).json({ mensaje: 'Solo el presidente puede hacer esto' }); return; }
  next();
};
