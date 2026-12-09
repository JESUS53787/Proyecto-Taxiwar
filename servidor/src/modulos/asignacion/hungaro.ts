// Algoritmo húngaro (Kuhn-Munkres) para asignación de costo mínimo, O(n²·m).
// Recibe una matriz de costos (filas = solicitudes, columnas = unidades) y devuelve,
// para cada fila, el índice de la columna asignada (o -1 si no hubo columna para ella).
export function hungaro(costo: number[][]): number[] {
  const n = costo.length;
  if (n === 0) return [];
  const m = costo[0].length;
  if (m === 0) return Array(n).fill(-1);

  // El método exige filas <= columnas: si hay más solicitudes que unidades se transpone.
  if (n > m) {
    const t = Array.from({ length: m }, (_, j) => Array.from({ length: n }, (_, i) => costo[i][j]));
    const deColumna = hungaro(t);               // deColumna[j] = fila asignada a la columna j
    const res: number[] = Array(n).fill(-1);
    deColumna.forEach((fila, j) => { if (fila >= 0) res[fila] = j; });
    return res;
  }

  const INF = 1e18;
  const u: number[] = Array(n + 1).fill(0);
  const v: number[] = Array(m + 1).fill(0);
  const p: number[] = Array(m + 1).fill(0);
  const camino: number[] = Array(m + 1).fill(0);

  for (let i = 1; i <= n; i++) {
    p[0] = i;
    let j0 = 0;
    const minv: number[] = Array(m + 1).fill(INF);
    const usada: boolean[] = Array(m + 1).fill(false);
    do {
      usada[j0] = true;
      const i0 = p[j0];
      let delta = INF;
      let j1 = 0;
      for (let j = 1; j <= m; j++) {
        if (usada[j]) continue;
        const actual = costo[i0 - 1][j - 1] - u[i0] - v[j];
        if (actual < minv[j]) { minv[j] = actual; camino[j] = j0; }
        if (minv[j] < delta) { delta = minv[j]; j1 = j; }
      }
      for (let j = 0; j <= m; j++) {
        if (usada[j]) { u[p[j]] += delta; v[j] -= delta; } else { minv[j] -= delta; }
      }
      j0 = j1;
    } while (p[j0] !== 0);
    do {
      const j1 = camino[j0];
      p[j0] = p[j1];
      j0 = j1;
    } while (j0 !== 0);
  }

  const res: number[] = Array(n).fill(-1);
  for (let j = 1; j <= m; j++) if (p[j] !== 0) res[p[j] - 1] = j - 1;
  return res;
}
