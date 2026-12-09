import { Router } from 'express';
import * as c from './tarifas.controlador';
import { verificarToken, soloRoles } from '../../middlewares/auth.middleware';

const r = Router();
r.use(verificarToken);

r.get('/consulta', c.consulta);                                            // ?lat=&lng=
r.get('/zonas', c.listarZonas);
r.post('/zonas', soloRoles('directiva'), c.crearZona);
r.get('/zonas/:id/tarifa-vigente', c.tarifaVigente);
r.get('/zonas/:id/tarifas', soloRoles('directiva', 'operador'), c.historial);
r.post('/zonas/:id/tarifas', soloRoles('directiva'), c.programarTarifa);

export default r;
