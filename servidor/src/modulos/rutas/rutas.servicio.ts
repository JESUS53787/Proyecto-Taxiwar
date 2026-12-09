import { bd } from '../../config/bd';
import { ErrorHttp } from '../../utilidades/errores';

interface Punto { lat: number; lng: number }

// Un punto más lejos que esto de cualquier calle importada se rechaza.
const MAX_METROS_A_CALLE = 500;

// Calle más cercana y en qué fracción de ella (0 a 1) cae el punto.
interface Enganche {
  id: string; source: string; target: string; f: number;
  largo: number; ida: boolean; vuelta: boolean;
}

// Tramo de una calle que va del nodo "de" (fracción a) al nodo "hasta" (fracción b).
interface Tramo { id: number; de: string; hasta: string; via: Enganche; a: number; b: number }

const engancharACalle = async (p: Punto): Promise<Enganche> => {
  const { rows } = await bd.query(
    `WITH p AS (SELECT ST_SetSRID(ST_MakePoint($1, $2), 4326) AS g)
     SELECT w.id, w.source, w.target, w.length_m AS largo,
            w.cost >= 0 AS ida, w.reverse_cost >= 0 AS vuelta,
            ST_LineLocatePoint(w.geom, p.g) AS f,
            ST_Distance(w.geom::geography, p.g::geography) AS metros
     FROM ways w, p
     ORDER BY w.geom <-> p.g
     LIMIT 1`, [p.lng, p.lat]);
  const r = rows[0];
  if (!r || r.metros > MAX_METROS_A_CALLE) {
    throw new ErrorHttp(422, 'No hay calles cargadas cerca de ese punto');
  }
  return { ...r, id: String(r.id), source: String(r.source), target: String(r.target),
           f: Number(r.f), largo: Number(r.largo) };
};

// Ruta más corta en metros con Dijkstra, desde el punto exacto de la calle.
export const rutaMasCorta = async (origen: Punto, destino: Punto) => {
  const o = await engancharACalle(origen);
  const d = await engancharACalle(destino);

  // Se parten las calles del origen (nodo -1) y del destino (nodo -2).
  const tramos: Tramo[] = [
    { id: -11, de: o.source, hasta: '-1', via: o, a: 0, b: o.f },
    { id: -12, de: '-1', hasta: o.target, via: o, a: o.f, b: 1 },
    { id: -13, de: d.source, hasta: '-2', via: d, a: 0, b: d.f },
    { id: -14, de: '-2', hasta: d.target, via: d, a: d.f, b: 1 },
  ];
  // Ambos puntos en la misma calle: también se puede ir directo.
  if (o.id === d.id) {
    tramos.push(o.f <= d.f
      ? { id: -15, de: '-1', hasta: '-2', via: o, a: o.f, b: d.f }
      : { id: -15, de: '-2', hasta: '-1', via: o, a: d.f, b: o.f });
  }

  // Todos los valores son números leídos de la base, no texto del usuario.
  const virtuales = tramos.map((t) => {
    const metros = t.via.largo * (t.b - t.a);
    return `SELECT ${t.id}::bigint, ${Number(t.de)}::bigint, ${Number(t.hasta)}::bigint,
      ${t.via.ida ? metros : -1}::float8, ${t.via.vuelta ? metros : -1}::float8`;
  }).join(' UNION ALL ');

  const aristas = `
    SELECT id::bigint, source::bigint, target::bigint,
           (CASE WHEN cost < 0 THEN -1 ELSE length_m END)::float8 AS cost,
           (CASE WHEN reverse_cost < 0 THEN -1 ELSE length_m END)::float8 AS reverse_cost
    FROM ways
    UNION ALL ${virtuales}`;

  const pasos = (await bd.query(
    `SELECT node, edge FROM pgr_dijkstra($1::text, -1::bigint, -2::bigint, directed := true)
     ORDER BY seq`, [aristas])).rows.filter((r) => String(r.edge) !== '-1');
  if (!pasos.length) throw new ErrorHttp(404, 'No se encontró una ruta entre esos puntos');

  // Para cada paso: qué calle se recorre y desde qué fracción hasta cuál.
  const ids: string[] = [], desde: number[] = [], hasta: number[] = [];
  const completas = pasos.filter((p) => Number(p.edge) >= 0).map((p) => String(p.edge));
  const origenDe = new Map<string, string>(
    (await bd.query('SELECT id, source FROM ways WHERE id = ANY($1::bigint[])', [completas])).rows
      .map((r) => [String(r.id), String(r.source)]));
  for (const p of pasos) {
    const t = tramos.find((x) => String(x.id) === String(p.edge));
    const id = t ? t.via.id : String(p.edge);
    const [a, b] = t ? [t.a, t.b] : [0, 1];
    const derecho = String(p.node) === (t ? t.de : origenDe.get(id));
    ids.push(id);
    desde.push(derecho ? a : b);
    hasta.push(derecho ? b : a);
  }

  const { rows } = await bd.query(
    `SELECT w.length_m * ABS(x.b - x.a) AS metros,
            ABS(CASE WHEN x.a <= x.b THEN w.cost_s ELSE w.reverse_cost_s END) * ABS(x.b - x.a) AS segundos,
            ST_AsGeoJSON(CASE WHEN x.a <= x.b THEN ST_LineSubstring(w.geom, x.a, x.b)
                              ELSE ST_Reverse(ST_LineSubstring(w.geom, x.b, x.a)) END)::json AS linea
     FROM unnest($1::bigint[], $2::float8[], $3::float8[]) WITH ORDINALITY AS x(id, a, b, n)
     JOIN ways w ON w.id = x.id
     ORDER BY x.n`, [ids, desde, hasta]);

  let metros = 0;
  let segundos = 0;
  const puntos: Punto[] = [origen]; // la línea sale del marcador
  for (const r of rows) {
    metros += Number(r.metros);
    segundos += Number(r.segundos);
    // Un tramo de largo cero llega como un solo punto
    const c = r.linea.type === 'Point' ? [r.linea.coordinates] : r.linea.coordinates;
    for (const [lng, lat] of c) puntos.push({ lat, lng });
  }
  puntos.push(destino); // y termina en el marcador
  return {
    distanciaKm: Number((metros / 1000).toFixed(2)),
    minutos: Math.ceil(segundos / 60),
    puntos,
  };
};