import { Router } from 'express';
import * as c from './tiempo_real.controlador';
import { verificarToken, soloRoles } from '../../middlewares/auth.middleware';

const r = Router();
r.use(verificarToken);

r.post('/ubicacion', soloRoles('conductor'), c.reportarUbicacion);          // cada 5 a 10 s
r.get('/unidades', soloRoles('operador', 'directiva'), c.unidades);          // mapa de la central
r.get('/mi-conductor', soloRoles('pasajero'), c.miConductor);                // el pasajero sigue su móvil

export default r;
