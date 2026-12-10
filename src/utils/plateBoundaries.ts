import type { LineString, MultiLineString, Position } from 'geojson';
import type {
  PlateBoundaryFeature,
  PlateBoundaryType,
  VisiblePlateTypes,
} from '../types/plateBoundary';

export const PLATE_BOUNDARY_SERVICE_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer';

const PLATE_BOUNDARY_QUERY_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query';

const PAGE_RECORD_COUNT = 1000;
const MAX_PAGES = 20;

export interface PlateBoundaryStyleConfig {
  type: PlateBoundaryType;
  label: string;
  lineDescription: string;
  color: string;
  weight: number;
  dashArray?: string;
  opacity: number;
}

export const PLATE_BOUNDARY_STYLES: readonly PlateBoundaryStyleConfig[] = [
  {
    type: 'convergent',
    label: '수렴 경계',
    lineDescription: '짙은 붉은 실선',
    color: '#991b1b',
    weight: 2.2,
    opacity: 0.9,
  },
  {
    type: 'divergent',
    label: '발산 경계',
    lineDescription: '짙은 청록색 긴 점선',
    color: '#0f766e',
    weight: 2.2,
    dashArray: '10 6',
    opacity: 0.9,
  },
  {
    type: 'transform',
    label: '보존 경계',
    lineDescription: '짙은 회색 짧은 점선',
    color: '#334155',
    weight: 2,
    dashArray: '3 5',
    opacity: 0.85,
  },
  {
    type: 'other',
    label: '기타·미분류 경계',
    lineDescription: '옅은 회색 점선',
    color: '#94a3b8',
    weight: 1.75,
    dashArray: '2 4',
    opacity: 0.85,
  },
] as const;

export const DEFAULT_VISIBLE_PLATE_TYPES: VisiblePlateTypes = {
  convergent: true,
  divergent: true,
  transform: true,
  other: true,
};

export function getPlateBoundaryStyle(
  boundaryType: PlateBoundaryType,
): PlateBoundaryStyleConfig {
  return (
    PLATE_BOUNDARY_STYLES.find((item) => item.type === boundaryType) ??
    PLATE_BOUNDARY_STYLES[3]
  );
}

export function classifyPlateLabel(rawLabel: unknown): PlateBoundaryType {
  if (typeof rawLabel !== 'string') {
    return 'other';
  }
  const normalized = rawLabel.trim();
  switch (normalized) {
    case 'Convergent Boundary':
      return 'convergent';
    case 'Divergent Boundary':
      return 'divergent';
    case 'Transform Boundary':
      return 'transform';
    default:
      return 'other';
  }
}

function isValidCoordinatePair(pos: unknown): pos is [number, number] {
  if (!Array.isArray(pos) || pos.length < 2) {
    return false;
  }
  const lng = pos[0];
  const lat = pos[1];
  return (
    typeof lng === 'number' &&
    typeof lat === 'number' &&
    Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    lng >= -180 &&
    lng <= 180 &&
    lat >= -90 &&
    lat <= 90
  );
}

function splitLineOnAntimeridian(coords: unknown[]): Position[][] {
  const validPoints: [number, number][] = [];
  for (const point of coords) {
    if (isValidCoordinatePair(point)) {
      validPoints.push([point[0], point[1]]);
    }
  }

  if (validPoints.length < 2) {
    return [];
  }

  const segments: Position[][] = [];
  let currentSegment: Position[] = [validPoints[0]];

  for (let i = 1; i < validPoints.length; i += 1) {
    const [lon1, lat1] = validPoints[i - 1];
    const [lon2, lat2] = validPoints[i];
    const diff = lon2 - lon1;

    if (Math.abs(diff) <= 180) {
      currentSegment.push([lon2, lat2]);
      continue;
    }

    if (diff > 180) {
      const wrappedLon2 = lon2 - 360;
      const denom = wrappedLon2 - lon1;
      const t = denom !== 0 ? (-180 - lon1) / denom : 0.5;
      const latCross = lat1 + t * (lat2 - lat1);
      currentSegment.push([-180, latCross]);
      if (currentSegment.length >= 2) {
        segments.push(currentSegment);
      }
      currentSegment = [
        [180, latCross],
        [lon2, lat2],
      ];
    } else {
      const wrappedLon2 = lon2 + 360;
      const denom = wrappedLon2 - lon1;
      const t = denom !== 0 ? (180 - lon1) / denom : 0.5;
      const latCross = lat1 + t * (lat2 - lat1);
      currentSegment.push([180, latCross]);
      if (currentSegment.length >= 2) {
        segments.push(currentSegment);
      }
      currentSegment = [
        [-180, latCross],
        [lon2, lat2],
      ];
    }
  }

  if (currentSegment.length >= 2) {
    segments.push(currentSegment);
  }

  return segments;
}

function normalizeBoundaryGeometry(
  rawGeometry: unknown,
): LineString | MultiLineString | null {
  if (!rawGeometry || typeof rawGeometry !== 'object') {
    return null;
  }

  const geom = rawGeometry as Record<string, unknown>;

  if (geom.type === 'LineString' && Array.isArray(geom.coordinates)) {
    const splitSegments = splitLineOnAntimeridian(geom.coordinates);
    if (splitSegments.length === 0) {
      return null;
    }
    if (splitSegments.length === 1) {
      return {
        type: 'LineString',
        coordinates: splitSegments[0],
      };
    }
    return {
      type: 'MultiLineString',
      coordinates: splitSegments,
    };
  }

  if (geom.type === 'MultiLineString' && Array.isArray(geom.coordinates)) {
    const allSegments: Position[][] = [];
    for (const line of geom.coordinates) {
      if (Array.isArray(line)) {
        const splitSegments = splitLineOnAntimeridian(line);
        allSegments.push(...splitSegments);
      }
    }
    if (allSegments.length === 0) {
      return null;
    }
    if (allSegments.length === 1) {
      return {
        type: 'LineString',
        coordinates: allSegments[0],
      };
    }
    return {
      type: 'MultiLineString',
      coordinates: allSegments,
    };
  }

  return null;
}

function validateGeoJsonCrs(crs: unknown): void {
  if (crs === undefined || crs === null) {
    return;
  }
  if (typeof crs !== 'object') {
    throw new Error('지원하지 않는 GeoJSON 좌표계 정보입니다.');
  }
  const crsObj = crs as Record<string, unknown>;
  const props =
    crsObj.properties && typeof crsObj.properties === 'object'
      ? (crsObj.properties as Record<string, unknown>)
      : null;
  const name = props && typeof props.name === 'string' ? props.name : '';
  const isWgs84 =
    name.includes('4326') || name.toUpperCase().includes('CRS84');
  if (!isWgs84) {
    throw new Error(`예상치 못한 좌표계(${name || '알 수 없음'})입니다.`);
  }
}

interface ArcGisPageResult {
  features: PlateBoundaryFeature[];
  rawCount: number;
  exceededTransferLimit: boolean;
}

function parseArcGisGeoJsonPage(raw: unknown): ArcGisPageResult {
  if (!raw || typeof raw !== 'object') {
    throw new Error('올바르지 않은 판 경계 응답 형식입니다.');
  }

  const record = raw as Record<string, unknown>;

  if (record.error && typeof record.error === 'object') {
    const errObj = record.error as Record<string, unknown>;
    const message =
      typeof errObj.message === 'string' && errObj.message.trim().length > 0
        ? errObj.message.trim()
        : 'USGS 판 경계 서비스가 오류를 반환했습니다.';
    throw new Error(message);
  }

  if (record.type !== 'FeatureCollection' || !Array.isArray(record.features)) {
    throw new Error('판 경계 GeoJSON FeatureCollection 형식이 아닙니다.');
  }

  validateGeoJsonCrs(record.crs);

  const propsMeta =
    record.properties && typeof record.properties === 'object'
      ? (record.properties as Record<string, unknown>)
      : null;

  const exceededTransferLimit = Boolean(
    record.exceededTransferLimit === true ||
      propsMeta?.exceededTransferLimit === true,
  );

  const parsedFeatures: PlateBoundaryFeature[] = [];

  for (let index = 0; index < record.features.length; index += 1) {
    const rawFeature = record.features[index];
    if (!rawFeature || typeof rawFeature !== 'object') {
      continue;
    }

    const featureObj = rawFeature as Record<string, unknown>;
    const geometry = normalizeBoundaryGeometry(featureObj.geometry);
    if (!geometry) {
      continue;
    }

    const rawProps =
      featureObj.properties && typeof featureObj.properties === 'object'
        ? (featureObj.properties as Record<string, unknown>)
        : {};

    const rawName =
      typeof rawProps.NAME === 'string' && rawProps.NAME.trim().length > 0
        ? rawProps.NAME.trim()
        : null;
    const rawLabel =
      typeof rawProps.LABEL === 'string' && rawProps.LABEL.trim().length > 0
        ? rawProps.LABEL.trim()
        : null;

    parsedFeatures.push({
      type: 'Feature',
      id:
        typeof featureObj.id === 'string' || typeof featureObj.id === 'number'
          ? featureObj.id
          : undefined,
      geometry,
      properties: {
        name: rawName,
        rawLabel,
        boundaryType: classifyPlateLabel(rawLabel),
      },
    });
  }

  return {
    features: parsedFeatures,
    rawCount: record.features.length,
    exceededTransferLimit,
  };
}

export async function fetchAllPlateBoundaries(
  signal?: AbortSignal,
): Promise<PlateBoundaryFeature[]> {
  const allFeatures: PlateBoundaryFeature[] = [];
  let offset = 0;

  for (let page = 0; page < MAX_PAGES; page += 1) {
    const params = new URLSearchParams({
      where: '1=1',
      outFields: 'NAME,LABEL',
      outSR: '4326',
      orderByFields: 'OBJECTID ASC',
      f: 'geojson',
    });

    if (offset > 0) {
      params.set('resultOffset', String(offset));
      params.set('resultRecordCount', String(PAGE_RECORD_COUNT));
    }

    const response = await fetch(
      `${PLATE_BOUNDARY_QUERY_URL}?${params.toString()}`,
      {
        method: 'GET',
        headers: {
          Accept: 'application/geo+json, application/json',
        },
        signal,
      },
    );

    if (!response.ok) {
      throw new Error(`판 경계 서버 응답 오류 (HTTP ${response.status})`);
    }

    const rawData: unknown = await response.json();
    const pageResult = parseArcGisGeoJsonPage(rawData);
    allFeatures.push(...pageResult.features);

    if (!pageResult.exceededTransferLimit || pageResult.rawCount === 0) {
      break;
    }

    offset += pageResult.rawCount;
  }

  if (allFeatures.length === 0) {
    throw new Error('표시 가능한 판 경계 선분 데이터를 찾지 못했습니다.');
  }

  return allFeatures;
}
