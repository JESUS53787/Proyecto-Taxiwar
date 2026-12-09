import { Router } from 'express';
import * as c from './flota.controlador';
import { verificarToken, soloRoles, soloPresidente } from '../../middlewares/auth.middleware';

const r = Router();
r.use(verificarToken);

// Conductores
r.get('/conductores', soloRoles('directiva', 'operador'), c.listarConductores);
r.post('/conductores', soloRoles('directiva'), soloPresidente, c.crearConductor);
r.get('/conductores/:id', soloRoles('directiva', 'operador'), c.obtenerConductor);
r.patch('/conductores/:id/estado', soloRoles('directiva'), soloPresidente, c.cambiarEstadoConductor);

// Vehículos
r.get('/vehiculos', soloRoles('directiva', 'operador', 'conductor'), c.listarVehiculos);
r.post('/vehiculos', soloRoles('directiva'), soloPresidente, c.crearVehiculo);
r.patch('/vehiculos/:id', soloRoles('directiva'), soloPresidente, c.actualizarVehiculo);

// Turnos
r.get('/turnos', soloRoles('directiva', 'operador'), c.turnosAbiertos);
r.get('/turnos/activo', soloRoles('conductor'), c.turnoActivo);
r.post('/turnos/iniciar', soloRoles('conductor'), c.iniciarTurno);
r.post('/turnos/finalizar', soloRoles('conductor'), c.finalizarTurno);
r.patch('/turnos/disponibilidad', soloRoles('conductor'), c.cambiarDisponibilidad);

export default r;
