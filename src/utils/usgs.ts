import type {
  DepthFilterKey,
  EarthquakeItem,
  ParsedUsgsFeed,
  PeriodKey,
} from '../types/earthquake';

export interface PeriodOption {
  key: PeriodKey;
  label: string;
  url: string;
}

export const PERIOD_OPTIONS: readonly PeriodOption[] = [
  {
    key: 'day',
    label: '최근 24시간',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
  },
  {
    key: 'week',
    label: '최근 7일',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson',
  },
  {
    key: 'month',
    label: '최근 30일',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson',
  },
] as const;

export const MIN_MAGNITUDE_OPTIONS: readonly number[] = [
  2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0,
];

export interface DepthFilterOption {
  key: DepthFilterKey;
  label: string;
}

export const DEPTH_FILTER_OPTIONS: readonly DepthFilterOption[] = [
  { key: 'all', label: '전체' },
  { key: 'shallow', label: '70km 미만' },
  { key: 'intermediate', label: '70~300km 미만' },
  { key: 'deep', label: '300km 이상' },
  { key: 'unknown', label: '정보 없음' },
] as const;

export const DEFAULT_PERIOD: PeriodKey = 'week';
export const DEFAULT_MIN_MAGNITUDE = 2.5;
export const DEFAULT_DEPTH_FILTER: DepthFilterKey = 'all';

export function getPeriodOption(period: PeriodKey): PeriodOption {
  return (
    PERIOD_OPTIONS.find((option) => option.key === period) ?? PERIOD_OPTIONS[1]
  );
}

export function getDepthFilterLabel(depthFilter: DepthFilterKey): string {
  return (
    DEPTH_FILTER_OPTIONS.find((option) => option.key === depthFilter)?.label ??
    '전체'
  );
}

export function filterEarthquakes(
  earthquakes: EarthquakeItem[],
  minMagnitude: number,
  depthFilter: DepthFilterKey,
): EarthquakeItem[] {
  return earthquakes.filter((eq) => {
    if (eq.mag === null) {
      if (minMagnitude > DEFAULT_MIN_MAGNITUDE) {
        return false;
      }
    } else if (eq.mag < minMagnitude) {
      return false;
    }

    switch (depthFilter) {
      case 'all':
        return true;
      case 'shallow':
        return eq.depthKm !== null && eq.depthKm < 70;
      case 'intermediate':
        return eq.depthKm !== null && eq.depthKm >= 70 && eq.depthKm < 300;
      case 'deep':
        return eq.depthKm !== null && eq.depthKm >= 300;
      case 'unknown':
        return eq.depthKm === null;
    }
  });
}

const kstFormatter = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

export function formatKstDateTime(epochMs: number | null): string {
  if (epochMs === null || !Number.isFinite(epochMs)) {
    return '시각 정보 없음';
  }
  return `${kstFormatter.format(new Date(epochMs))} (한국시간 KST)`;
}

export function isValidUsgsHttpsUrl(raw: unknown): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    if (hostname === 'usgs.gov' || hostname.endsWith('.usgs.gov')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function toFiniteNumberOrNull(value: unknown): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  return null;
}

function toTrimmedStringOrNull(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function parseUsgsGeoJson(raw: unknown): ParsedUsgsFeed {
  if (!raw || typeof raw !== 'object') {
    throw new Error('올바르지 않은 GeoJSON 응답 형식입니다.');
  }

  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.features)) {
    throw new Error('GeoJSON features 배열을 찾을 수 없습니다.');
  }

  const metadata =
    record.metadata && typeof record.metadata === 'object'
      ? (record.metadata as Record<string, unknown>)
      : null;
  const generatedAtMs = metadata ? toFiniteNumberOrNull(metadata.generated) : null;

  const earthquakes: EarthquakeItem[] = [];
  let excludedInvalidCount = 0;

  for (let index = 0; index < record.features.length; index += 1) {
    const feature = record.features[index];
    if (!feature || typeof feature !== 'object') {
      continue;
    }

    const featureObj = feature as Record<string, unknown>;
    const props =
      featureObj.properties && typeof featureObj.properties === 'object'
        ? (featureObj.properties as Record<string, unknown>)
        : null;

    if (!props || props.type !== 'earthquake') {
      continue;
    }

    const geometry =
      featureObj.geometry && typeof featureObj.geometry === 'object'
        ? (featureObj.geometry as Record<string, unknown>)
        : null;

    const coords =
      geometry && geometry.type === 'Point' && Array.isArray(geometry.coordinates)
        ? geometry.coordinates
        : null;

    if (!coords || coords.length < 2) {
      excludedInvalidCount += 1;
      continue;
    }

    const lng = toFiniteNumberOrNull(coords[0]);
    const lat = toFiniteNumberOrNull(coords[1]);

    if (
      lng === null ||
      lat === null ||
      lng < -180 ||
      lng > 180 ||
      lat < -90 ||
      lat > 90
    ) {
      excludedInvalidCount += 1;
      continue;
    }

    const depthKm = coords.length >= 3 ? toFiniteNumberOrNull(coords[2]) : null;
    const rawId =
      typeof featureObj.id === 'string' && featureObj.id.trim().length > 0
        ? featureObj.id.trim()
        : `eq-${index}`;

    earthquakes.push({
      id: rawId,
      lat,
      lng,
      depthKm,
      mag: toFiniteNumberOrNull(props.mag),
      magType: toTrimmedStringOrNull(props.magType),
      place: toTrimmedStringOrNull(props.place),
      timeMs: toFiniteNumberOrNull(props.time),
      detailUrl: isValidUsgsHttpsUrl(props.url),
    });
  }

  return {
    earthquakes,
    excludedInvalidCount,
    generatedAtMs,
  };
}

export async function fetchUsgsEarthquakes(
  period: PeriodKey,
  signal?: AbortSignal,
): Promise<ParsedUsgsFeed> {
  const { url } = getPeriodOption(period);
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/geo+json, application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(`USGS 서버 응답 오류 (HTTP ${response.status})`);
  }

  const data: unknown = await response.json();
  return parseUsgsGeoJson(data);
}
