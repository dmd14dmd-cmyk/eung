export type FetchStatus = 'loading' | 'success' | 'empty' | 'error';

export type PeriodKey = 'day' | 'week' | 'month';

export type DepthFilterKey =
  | 'all'
  | 'shallow'
  | 'intermediate'
  | 'deep'
  | 'unknown';

export interface EarthquakeItem {
  id: string;
  lat: number;
  lng: number;
  depthKm: number | null;
  mag: number | null;
  magType: string | null;
  place: string | null;
  timeMs: number | null;
  detailUrl: string | null;
}

export interface ParsedUsgsFeed {
  earthquakes: EarthquakeItem[];
  excludedInvalidCount: number;
  generatedAtMs: number | null;
}
