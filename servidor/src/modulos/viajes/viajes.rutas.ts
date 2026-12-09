import { Router } from 'express';
import * as c from './viajes.controlador';
import { verificarToken, soloRoles } from '../../middlewares/auth.middleware';

const r = Router();
r.use(verificarToken);

// Negociación de tarifa
r.post('/negociacion/:idAsignacion/propuestas', soloRoles('pasajero'), c.proponer);
r.get('/negociacion/:idAsignacion', c.verNegociacion);
r.post('/negociacion/propuestas/:idPropuesta/responder', soloRoles('pasajero', 'conductor'), c.responder);

// Consultas (rutas fijas antes que /:id)
r.get('/activo', soloRoles('pasajero', 'conductor'), c.activo);
r.get('/mios', soloRoles('pasajero', 'conductor'), c.mios);
r.get('/', soloRoles('operador', 'directiva'), c.listar);
r.get('/:id', c.obtener);

// Ciclo del viaje
r.post('/:id/aviso-cercania', soloRoles('conductor'), c.avisarCercania);
r.post('/:id/iniciar', soloRoles('conductor'), c.iniciar);
r.post('/:id/ausencia', soloRoles('conductor'), c.ausencia);
r.post('/:id/finalizar', soloRoles('conductor'), c.finalizar);
r.post('/:id/calificar', soloRoles('pasajero'), c.calificar);

export default r;
