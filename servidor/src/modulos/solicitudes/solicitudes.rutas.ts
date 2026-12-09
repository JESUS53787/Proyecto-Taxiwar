import { Router } from 'express';
import * as c from './solicitudes.controlador';
import { verificarToken, soloRoles } from '../../middlewares/auth.middleware';

const r = Router();
r.use(verificarToken);

// Pasajero (las rutas fijas van antes que /:id)
r.post('/', soloRoles('pasajero'), c.crear);
r.get('/mia/activa', soloRoles('pasajero'), c.activa);
r.get('/mias', soloRoles('pasajero'), c.mias);

// Central
r.post('/central', soloRoles('operador'), c.crearDesdeCentral);
r.get('/', soloRoles('operador', 'directiva'), c.listar);
r.get('/:id/historial', soloRoles('operador', 'directiva'), c.historial);

// Cancelar: el pasajero dueño o la central
r.post('/:id/cancelar', soloRoles('pasajero', 'operador'), c.cancelar);

export default r;
