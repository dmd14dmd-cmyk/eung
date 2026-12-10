import type { EarthquakeItem } from '../types/earthquake';

export interface DepthCategoryStyle {
  key: 'shallow' | 'intermediate' | 'deep' | 'unknown';
  label: string;
  colorName: string;
  fillColor: string;
  strokeColor: string;
  swatchClassName: string;
}

export const DEPTH_CATEGORIES: readonly DepthCategoryStyle[] = [
  {
    key: 'shallow',
    label: '70km 미만',
    colorName: '주황색',
    fillColor: '#f97316',
    strokeColor: '#c2410c',
    swatchClassName: 'bg-orange-500 border-orange-700',
  },
  {
    key: 'intermediate',
    label: '70km 이상 300km 미만',
    colorName: '파란색',
    fillColor: '#2563eb',
    strokeColor: '#1d4ed8',
    swatchClassName: 'bg-blue-600 border-blue-700',
  },
  {
    key: 'deep',
    label: '300km 이상',
    colorName: '보라색',
    fillColor: '#7c3aed',
    strokeColor: '#6d28d9',
    swatchClassName: 'bg-violet-600 border-violet-700',
  },
  {
    key: 'unknown',
    label: '깊이 정보 없음',
    colorName: '회색',
    fillColor: '#64748b',
    strokeColor: '#475569',
    swatchClassName: 'bg-slate-500 border-slate-600',
  },
] as const;

export function getDepthStyle(depthKm: number | null): DepthCategoryStyle {
  if (depthKm === null || !Number.isFinite(depthKm)) {
    return DEPTH_CATEGORIES[3];
  }
  if (depthKm < 70) {
    return DEPTH_CATEGORIES[0];
  }
  if (depthKm < 300) {
    return DEPTH_CATEGORIES[1];
  }
  return DEPTH_CATEGORIES[2];
}

export function getMagnitudeRadius(mag: number | null): number {
  if (mag === null || !Number.isFinite(mag)) {
    return 4;
  }
  return Math.max(4, Math.min(22, 4 + (mag - 2.5) * 3));
}

export function getMaxValidMagnitude(earthquakes: EarthquakeItem[]): number | null {
  let maxMag: number | null = null;
  for (const eq of earthquakes) {
    if (eq.mag !== null && Number.isFinite(eq.mag)) {
      if (maxMag === null || eq.mag > maxMag) {
        maxMag = eq.mag;
      }
    }
  }
  return maxMag;
}
