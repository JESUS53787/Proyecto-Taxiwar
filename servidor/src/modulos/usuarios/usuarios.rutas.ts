import { Router } from 'express';
import * as c from './usuarios.controlador';
import { verificarToken, soloRoles, soloPresidente } from '../../middlewares/auth.middleware';

const r = Router();

r.post('/login', c.login);
r.post('/registro', c.registrar);                                              // pasajeros
r.get('/yo', verificarToken, c.yo);
r.post('/cambiar-clave', verificarToken, c.cambiarClave);
r.post('/operadores', verificarToken, soloRoles('directiva'), soloPresidente, c.crearOperador);
r.post('/pasajeros', verificarToken, soloRoles('operador', 'directiva'), c.crearPasajeroCentral);
r.patch('/:id/estado', verificarToken, soloRoles('directiva'), soloPresidente, c.cambiarEstado);

export default r;
