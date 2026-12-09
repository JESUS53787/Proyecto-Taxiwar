import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { bd } from '../../config/bd';
import { ErrorHttp } from '../../utilidades/errores';

type Ejecutor = { query: (texto: string, params?: any[]) => Promise<any> };

const firmar = (id: string, rol: string) =>
  jwt.sign({ id, rol }, process.env.JWT_SECRET as string,
    { expiresIn: (process.env.JWT_EXPIRA ?? '7d') as any });

export const iniciarSesion = async (telefono: string, clave: string) => {
  const { rows } = await bd.query(
    `SELECT u.id_usuario, u.nombre, u.hash_clave, u.clave_temporal, u.estado, r.nombre AS rol
     FROM usuario u JOIN rol r ON r.id_rol = u.id_rol
     WHERE u.telefono = $1`, [telefono]);
  const u = rows[0];
  // hash_clave es nulo si la central registró al pasajero: esa cuenta aún no puede entrar por la app.
  if (!u || !u.hash_clave || !(await bcrypt.compare(clave, u.hash_clave))) {
    throw new ErrorHttp(401, 'Credenciales incorrectas');
  }
  if (u.estado !== 'activo') {
    throw new ErrorHttp(403, 'Tu cuenta está bloqueada o inhabilitada. Comunícate con la central');
  }
  return {
    token: firmar(u.id_usuario, u.rol),
    usuario: { id: u.id_usuario, nombre: u.nombre, rol: u.rol, claveTemporal: u.clave_temporal },
  };
};

// Inserta un usuario con el rol indicado por nombre. Se reutiliza desde flota (conductores).
export const insertarUsuario = async (
  db: Ejecutor, rol: string, nombre: string, telefono: string, clave: string | null, temporal: boolean) => {
  const hash = clave ? await bcrypt.hash(clave, 10) : null;
  const { rows } = await db.query(
    `INSERT INTO usuario (id_rol, nombre, telefono, hash_clave, clave_temporal)
     VALUES ((SELECT id_rol FROM rol WHERE nombre = $1), $2, $3, $4, $5)
     RETURNING id_usuario, nombre, telefono`, [rol, nombre, telefono, hash, temporal]);
  return rows[0];
};

export const perfil = async (id: string) =>
  (await bd.query(
    `SELECT u.id_usuario, u.nombre, u.telefono, u.correo, u.estado, u.clave_temporal,
            r.nombre AS rol, v.telefono_verificado
     FROM usuario u
     JOIN rol r ON r.id_rol = u.id_rol
     JOIN v_telefono_verificado v ON v.id_usuario = u.id_usuario
     WHERE u.id_usuario = $1`, [id])).rows[0];

export const cambiarClave = async (id: string, actual: string, nueva: string): Promise<boolean> => {
  const { rows } = await bd.query('SELECT hash_clave FROM usuario WHERE id_usuario = $1', [id]);
  if (!rows[0]?.hash_clave || !(await bcrypt.compare(actual, rows[0].hash_clave))) return false;
  const hash = await bcrypt.hash(nueva, 10);
  await bd.query('UPDATE usuario SET hash_clave = $1, clave_temporal = false WHERE id_usuario = $2', [hash, id]);
  return true;
};

export const cambiarEstado = async (id: number, estado: string) =>
  (await bd.query(
    'UPDATE usuario SET estado = $2 WHERE id_usuario = $1 RETURNING id_usuario, nombre, estado', [id, estado])).rows[0];
