import { ejecutarVentana, expirar } from './asignacion.servicio';
import { leerParametros } from '../../utilidades/parametros';

// Ejecuta el algoritmo cada ventana_asignacion segundos (parámetro del sistema).
// Se arranca una sola vez desde index.ts.
export const iniciarPlanificador = (): void => {
  const ciclo = async () => {
    let esperaMs = 30_000;
    try {
      esperaMs = (await leerParametros()).ventana_asignacion * 1000;
      await expirar();
      const r = await ejecutarVentana();
      if (r.asignaciones) console.log(`[asignación] ${r.asignaciones} oferta(s) generadas`);
    } catch (e) {
      console.error('[asignación] error en el ciclo:', e);
    } finally {
      setTimeout(ciclo, Math.max(esperaMs, 5_000));
    }
  };
  setTimeout(ciclo, 5_000);
};
