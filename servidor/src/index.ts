import 'dotenv/config';
import { app } from './app';
import { iniciarPlanificador } from './modulos/asignacion/planificador';

const puerto = Number(process.env.PUERTO ?? 3000);
app.listen(puerto, () => {
  console.log(`Servidor Taxiwar en http://localhost:${puerto}`);
  if (process.env.SIN_PLANIFICADOR !== '1') iniciarPlanificador();
});