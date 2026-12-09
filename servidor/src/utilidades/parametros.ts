import { bd } from '../config/bd';

const porDefecto: Record<string, number> = {
  plazo_aceptacion: 60, rondas_negociacion: 2, duracion_ronda: 60, ventana_asignacion: 30,
  peso_alfa: 0.6, peso_beta: 0.4, peso_gamma: 0.5,
  tiempo_max: 30, distancia_max: 10, espera_max: 10,
  radio_preseleccion: 5, candidatos_max: 5, limite_cancelaciones: 5,
  duracion_turno_max: 12, vigencia_tarifa_dias: 5,
};

// Lee los valores vigentes de parametro_sistema; si falta alguno usa el valor por defecto.
export const leerParametros = async (): Promise<Record<string, number>> => {
  const { rows } = await bd.query('SELECT clave, valor FROM v_parametro_vigente');
  const p = { ...porDefecto };
  for (const r of rows) {
    const n = Number(r.valor);
    if (Number.isFinite(n)) p[r.clave] = n;
  }
  return p;
};
