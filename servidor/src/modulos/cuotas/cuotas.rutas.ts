import { Router } from 'express';
import * as c from './cuotas.controlador';
import { verificarToken, soloRoles, soloPresidente } from '../../middlewares/auth.middleware';

const r = Router();
r.use(verificarToken);

// Sanciones (van antes de las rutas con :id)
r.get('/sanciones', soloRoles('directiva'), c.listarSanciones);
r.get('/sanciones/mias', soloRoles('conductor'), c.misSanciones);
r.post('/sanciones', soloRoles('directiva'), soloPresidente, c.sancionar);

// Cuotas semanales
r.get('/mias', soloRoles('conductor'), c.mias);
r.get('/', soloRoles('directiva'), c.listar);
r.post('/', soloRoles('directiva'), c.generar);
r.post('/:id/pagar', soloRoles('directiva'), c.pagar);

export default r;
