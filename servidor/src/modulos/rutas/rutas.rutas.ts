import { Router, Request, Response } from 'express';
import { verificarToken } from '../../middlewares/auth.middleware';
import { requerido } from '../../utilidades/validar';
import { rutaMasCorta } from './rutas.servicio';

const leerPunto = (lat: unknown, lng: unknown, nombre: string) => {
  const p = { lat: Number(lat), lng: Number(lng) };
  requerido(lat && lng && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180,
    `${nombre} requiere lat y lng válidos`);
  return p;
};

const r = Router();
r.use(verificarToken);

// GET /api/rutas?origenLat=&origenLng=&destinoLat=&destinoLng=
r.get('/', async (req: Request, res: Response) => {
  const q = req.query;
  res.json(await rutaMasCorta(
    leerPunto(q.origenLat, q.origenLng, 'origen'),
    leerPunto(q.destinoLat, q.destinoLng, 'destino')));
});

export default r;