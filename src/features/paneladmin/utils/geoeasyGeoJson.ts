export type GeoJsonPolygonGeometry =
  | { type: 'Polygon'; coordinates: number[][][] }
  | { type: 'MultiPolygon'; coordinates: number[][][][] };

export interface ParsedGeoJsonPolygon {
  name: string;
  department: string;
  city: string;
  geometry: GeoJsonPolygonGeometry;
  pointCount: number;
  ringCount: number;
  featureCount: number;
}

type Position = [number, number];
type Ring = Position[];
type PolygonCoordinates = Ring[];
type MultiPolygonCoordinates = PolygonCoordinates[];

const MAX_GEOJSON_BYTES = 10 * 1024 * 1024;
const NAME_KEYS = new Set(['name', 'nombre', 'title', 'titulo']);
const DEPARTMENT_KEYS = new Set(['department', 'departamento']);
const CITY_KEYS = new Set(['city', 'ciudad', 'municipio']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizePosition(value: unknown): Position {
  if (!Array.isArray(value) || value.length < 2) {
    throw new Error('Cada posición del polígono debe incluir longitud y latitud.');
  }
  const longitude = value[0];
  const latitude = value[1];
  if (
    typeof longitude !== 'number'
    || typeof latitude !== 'number'
    || !Number.isFinite(longitude)
    || !Number.isFinite(latitude)
  ) {
    throw new Error('Las coordenadas del polígono deben ser números válidos.');
  }
  if (longitude < -180 || longitude > 180) {
    throw new Error('La longitud del polígono debe estar entre -180 y 180.');
  }
  if (latitude < -90 || latitude > 90) {
    throw new Error('La latitud del polígono debe estar entre -90 y 90.');
  }
  return [longitude, latitude];
}

function normalizeRing(value: unknown): Ring {
  if (!Array.isArray(value) || value.length < 3) {
    throw new Error('Cada anillo del polígono debe tener al menos 3 posiciones.');
  }
  const positions = value.map(normalizePosition);
  const first = positions[0];
  const last = positions[positions.length - 1];
  if (first[0] !== last[0] || first[1] !== last[1]) {
    positions.push([first[0], first[1]]);
  }
  if (positions.length < 4) {
    throw new Error('Cada anillo del polígono debe tener al menos 3 posiciones distintas.');
  }
  return positions;
}

function normalizePolygon(value: unknown): PolygonCoordinates {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error('El polígono debe contener al menos un anillo de coordenadas.');
  }
  return value.map(normalizeRing);
}

function extractPolygons(payload: unknown): MultiPolygonCoordinates {
  if (!isRecord(payload)) {
    throw new Error('El archivo GeoJSON debe contener un objeto.');
  }
  const type = payload.type;
  if (type === 'FeatureCollection') {
    const features = payload.features;
    if (!Array.isArray(features) || features.length === 0) {
      throw new Error('El FeatureCollection debe contener al menos una característica.');
    }
    const polygons: MultiPolygonCoordinates = [];
    for (const feature of features) {
      if (!isRecord(feature)) {
        throw new Error('Cada característica del GeoJSON debe ser un objeto.');
      }
      if (feature.geometry === null || feature.geometry === undefined) continue;
      polygons.push(...extractPolygons(feature.geometry));
    }
    if (polygons.length === 0) throw new Error('El GeoJSON no contiene ningún polígono.');
    return polygons;
  }
  if (type === 'Feature') {
    if (payload.geometry === null || payload.geometry === undefined) {
      throw new Error('La característica del GeoJSON no tiene geometría.');
    }
    return extractPolygons(payload.geometry);
  }
  if (type === 'GeometryCollection') {
    const geometries = payload.geometries;
    if (!Array.isArray(geometries) || geometries.length === 0) {
      throw new Error('La colección de geometrías debe contener al menos una geometría.');
    }
    const polygons: MultiPolygonCoordinates = [];
    for (const geometry of geometries) polygons.push(...extractPolygons(geometry));
    if (polygons.length === 0) throw new Error('El GeoJSON no contiene ningún polígono.');
    return polygons;
  }
  if (type === 'Polygon') {
    return [normalizePolygon(payload.coordinates)];
  }
  if (type === 'MultiPolygon') {
    const coordinates = payload.coordinates;
    if (!Array.isArray(coordinates) || coordinates.length === 0) {
      throw new Error('El MultiPolygon debe contener al menos un polígono.');
    }
    return coordinates.map(normalizePolygon);
  }
  throw new Error(`Tipo de geometría GeoJSON no soportado: ${String(type ?? 'desconocido')}.`);
}

function propertyText(properties: unknown, keys: Set<string>): string {
  if (!isRecord(properties)) return '';
  for (const [key, value] of Object.entries(properties)) {
    if (keys.has(key.trim().toLowerCase()) && typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
}

function extractText(payload: unknown, keys: Set<string>): string {
  if (!isRecord(payload)) return '';
  if (payload.type === 'FeatureCollection' && Array.isArray(payload.features)) {
    for (const feature of payload.features) {
      if (isRecord(feature)) {
        const value = propertyText(feature.properties, keys);
        if (value) return value;
      }
    }
    return '';
  }
  if (payload.type === 'Feature') return propertyText(payload.properties, keys);
  return propertyText(payload.properties, keys);
}

function extractName(payload: unknown): string {
  return extractText(payload, NAME_KEYS);
}

function countPositions(polygons: MultiPolygonCoordinates): { points: number; rings: number } {
  let points = 0;
  let rings = 0;
  for (const polygon of polygons) {
    for (const ring of polygon) {
      rings += 1;
      points += ring.length;
    }
  }
  return { points, rings };
}

export function parseGeoJsonPayload(payload: unknown, fileName = ''): ParsedGeoJsonPolygon {
  const polygons = extractPolygons(payload);
  const geometry: GeoJsonPolygonGeometry = polygons.length === 1
    ? { type: 'Polygon', coordinates: polygons[0] }
    : { type: 'MultiPolygon', coordinates: polygons };
  const fallbackName = fileName
    .replace(/\.geojson$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
  const stats = countPositions(polygons);
  const featureCount = (() => {
    if (!isRecord(payload)) return polygons.length;
    if (payload.type === 'FeatureCollection' && Array.isArray(payload.features)) {
      return payload.features.filter(item => isRecord(item) && item.geometry != null).length;
    }
    return 1;
  })();
  return {
    name: (extractName(payload) || fallbackName || 'Zona sin nombre').slice(0, 160),
    department: extractText(payload, DEPARTMENT_KEYS),
    city: extractText(payload, CITY_KEYS),
    geometry,
    pointCount: stats.points,
    ringCount: stats.rings,
    featureCount,
  };
}

export async function parseGeoJsonFile(file: File): Promise<ParsedGeoJsonPolygon> {
  const fileName = (file.name || '').trim();
  if (!fileName.toLowerCase().endsWith('.geojson')) {
    throw new Error('Selecciona un archivo con extensión .geojson.');
  }
  if (file.size === 0) throw new Error('El archivo GeoJSON está vacío.');
  if (file.size > MAX_GEOJSON_BYTES) {
    throw new Error('El archivo GeoJSON supera el límite de 10 MB.');
  }
  const text = await file.text();
  let payload: unknown;
  try {
    payload = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('El archivo no contiene un JSON GeoJSON válido.');
  }
  return parseGeoJsonPayload(payload, fileName);
}
