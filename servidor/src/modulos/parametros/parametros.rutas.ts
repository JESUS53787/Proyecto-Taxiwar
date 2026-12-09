import { Router } from 'express';
import * as c from './parametros.controlador';
import { verificarToken, soloRoles } from '../../middlewares/auth.middleware';

const r = Router();
r.get('/', verificarToken, soloRoles('directiva', 'operador'), c.listar);
r.post('/', verificarToken, soloRoles('directiva'), c.cambiar);

export default r;
