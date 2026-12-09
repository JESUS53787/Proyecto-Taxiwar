import express from 'express';
import cors from 'cors';
import usuariosRutas from './modulos/usuarios/usuarios.rutas';
import flotaRutas from './modulos/flota/flota.rutas';
import tarifasRutas from './modulos/tarifas/tarifas.rutas';
import parametrosRutas from './modulos/parametros/parametros.rutas';
import solicitudesRutas from './modulos/solicitudes/solicitudes.rutas';
import asignacionRutas from './modulos/asignacion/asignacion.rutas';
import viajesRutas from './modulos/viajes/viajes.rutas';
import cuotasRutas from './modulos/cuotas/cuotas.rutas';
import tiempoRealRutas from './modulos/tiempo_real/tiempo_real.rutas';
import rutasRutas from './modulos/rutas/rutas.rutas';
import { bd } from './config/bd';
import { manejarErrores } from './middlewares/errores.middleware';

export const app = express();
app.use(cors());
app.use(express.json());

app.use('/api/usuarios', usuariosRutas);
app.use('/api/flota', flotaRutas);
app.use('/api/tarifas', tarifasRutas);
app.use('/api/parametros', parametrosRutas);
app.use('/api/solicitudes', solicitudesRutas);
app.use('/api/asignacion', asignacionRutas);
app.use('/api/viajes', viajesRutas);
app.use('/api/cuotas', cuotasRutas);
app.use('/api/tiempo-real', tiempoRealRutas);
app.use('/api/rutas', rutasRutas);

app.get('/salud', async (_req, res) => {
  try {
    const r = await bd.query('SELECT now() AS hora');
    res.json({ estado: 'ok', conexion: 'ok', hora: r.rows[0].hora });
  } catch (e) {
    console.error(e);
    res.status(500).json({ estado: 'error', mensaje: 'No hay conexión con la base de datos' });
  }
});

app.use(manejarErrores);