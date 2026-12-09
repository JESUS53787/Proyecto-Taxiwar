import { Router } from 'express';
import * as c from './asignacion.controlador';
import { verificarToken, soloRoles } from '../../middlewares/auth.middleware';

const r = Router();
r.use(verificarToken);

r.post('/ejecutar', soloRoles('operador', 'directiva'), c.ejecutar);       // forzar una ventana ahora
r.post('/manual', soloRoles('operador'), c.manual);
r.get('/ventanas', soloRoles('operador', 'directiva'), c.ventanas);
r.get('/mis-ofertas', soloRoles('conductor'), c.misOfertas);
r.post('/:id/responder', soloRoles('conductor'), c.responder);

export default r;
