import { AlertTriangle, Loader2, RotateCcw } from 'lucide-react';
import type { DepthFilterKey, PeriodKey } from '../types/earthquake';
import type {
  PlateBoundaryStatus,
  PlateBoundaryType,
  VisiblePlateTypes,
} from '../types/plateBoundary';
import { PLATE_BOUNDARY_STYLES } from '../utils/plateBoundaries';
import {
  DEFAULT_DEPTH_FILTER,
  DEFAULT_MIN_MAGNITUDE,
  DEFAULT_PERIOD,
  DEPTH_FILTER_OPTIONS,
  MIN_MAGNITUDE_OPTIONS,
  PERIOD_OPTIONS,
} from '../utils/usgs';

interface FilterBarProps {
  period: PeriodKey;
  minMagnitude: number;
  depthFilter: DepthFilterKey;
  onPeriodChange: (period: PeriodKey) => void;
  onMinMagnitudeChange: (minMag: number) => void;
  onDepthFilterChange: (depth: DepthFilterKey) => void;
  onResetFilters: () => void;
  showPlateBoundaries: boolean;
  visiblePlateTypes: VisiblePlateTypes;
  plateStatus: PlateBoundaryStatus;
  plateTotalCount: number;
  plateVisibleCount: number;
  plateErrorMessage: string | null;
  onTogglePlateBoundaries: () => void;
  onTogglePlateType: (type: PlateBoundaryType) => void;
  onRetryPlateBoundaries: () => void;
}

export function FilterBar({
  period,
  minMagnitude,
  depthFilter,
  onPeriodChange,
  onMinMagnitudeChange,
  onDepthFilterChange,
  onResetFilters,
  showPlateBoundaries,
  visiblePlateTypes,
  plateStatus,
  plateTotalCount,
  plateVisibleCount,
  plateErrorMessage,
  onTogglePlateBoundaries,
  onTogglePlateType,
  onRetryPlateBoundaries,
}: FilterBarProps) {
  const isDefaultFilters =
    period === DEFAULT_PERIOD &&
    minMagnitude === DEFAULT_MIN_MAGNITUDE &&
    depthFilter === DEFAULT_DEPTH_FILTER;

  return (
    <section
      aria-label="지진 탐색 조건 및 판 경계 설정"
      className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
    >
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:gap-4">
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-2.5">
            <span className="text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0">
              기간
            </span>
            <div
              role="group"
              aria-label="기간 선택"
              className="inline-flex rounded-lg bg-slate-100 p-1"
            >
              {PERIOD_OPTIONS.map((option) => {
                const isActive = period === option.key;
                return (
                  <button
                    key={option.key}
                    type="button"
                    aria-pressed={isActive}
                    onClick={() => onPeriodChange(option.key)}
                    className={`min-h-[34px] rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                      isActive
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="min-magnitude-select"
              className="text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
            >
              최소 규모
            </label>
            <select
              id="min-magnitude-select"
              value={minMagnitude}
              onChange={(event) => onMinMagnitudeChange(Number(event.target.value))}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 font-mono-tabular focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 cursor-pointer"
            >
              {MIN_MAGNITUDE_OPTIONS.map((mag) => (
                <option key={mag} value={mag}>
                  {mag.toFixed(1)} 이상
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label
              htmlFor="depth-filter-select"
              className="text-xs font-semibold text-slate-700 whitespace-nowrap shrink-0"
            >
              깊이
            </label>
            <select
              id="depth-filter-select"
              value={depthFilter}
              onChange={(event) =>
                onDepthFilterChange(event.target.value as DepthFilterKey)
              }
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 cursor-pointer"
            >
              {DEPTH_FILTER_OPTIONS.map((option) => (
                <option key={option.key} value={option.key}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={onResetFilters}
          disabled={isDefaultFilters}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer lg:self-auto"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>조건 초기화</span>
        </button>
      </div>

      <div className="flex flex-col gap-3 border-t border-slate-200 pt-3">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              role="switch"
              aria-checked={showPlateBoundaries}
              onClick={onTogglePlateBoundaries}
              className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                showPlateBoundaries
                  ? 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
              }`}
            >
              <span>판 경계 표시</span>
              <span aria-hidden="true" className="opacity-80">
                {showPlateBoundaries ? '켜짐' : '꺼짐'}
              </span>
            </button>

            <div
              aria-live="polite"
              className="flex flex-wrap items-center gap-2 text-xs text-slate-600"
            >
              {plateStatus === 'idle' && (
                <span>켜면 USGS 판 경계 자료를 불러옵니다.</span>
              )}

              {plateStatus === 'loading' && (
                <span className="inline-flex items-center gap-1.5 text-sky-800 font-medium">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  <span>판 경계 자료를 불러오는 중입니다...</span>
                </span>
              )}

              {plateStatus === 'success' && (
                <span className="font-mono-tabular">
                  {showPlateBoundaries
                    ? `판 경계 ${plateTotalCount}개 구간 중 ${plateVisibleCount}개 표시 중`
                    : `판 경계 ${plateTotalCount}개 구간 보관 중 (켜면 바로 표시됩니다)`}
                </span>
              )}

              {plateStatus === 'error' && (
                <div className="flex flex-wrap items-center gap-2 text-red-800">
                  <span className="inline-flex items-center gap-1.5 font-medium">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      판 경계 자료를 불러오지 못했습니다.
                      {plateErrorMessage ? ` (${plateErrorMessage})` : ''}{' '}
                      기존 지진 지도와 필터는 계속 사용할 수 있습니다.
                    </span>
                  </span>
                  <button
                    type="button"
                    onClick={onRetryPlateBoundaries}
                    className="rounded border border-red-300 bg-white px-2.5 py-1 text-xs font-medium text-red-800 hover:bg-red-50 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    판 경계 다시 시도
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {showPlateBoundaries && (
          <div
            role="group"
            aria-label="판 경계 종류별 표시 선택"
            className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg bg-slate-50 px-3 py-2.5"
          >
            <span className="text-xs font-medium text-slate-600 whitespace-nowrap shrink-0">
              경계 종류:
            </span>
            {PLATE_BOUNDARY_STYLES.map((style) => {
              const checked = visiblePlateTypes[style.type];
              return (
                <label
                  key={style.type}
                  className="inline-flex min-h-[32px] items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer select-none whitespace-nowrap shrink-0"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onTogglePlateType(style.type)}
                    className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600 cursor-pointer"
                  />
                  <svg
                    width="24"
                    height="10"
                    viewBox="0 0 24 10"
                    aria-hidden="true"
                    className="shrink-0"
                  >
                    <line
                      x1="1"
                      y1="5"
                      x2="23"
                      y2="5"
                      stroke={style.color}
                      strokeWidth={style.weight}
                      strokeDasharray={style.dashArray}
                      strokeLinecap="butt"
                    />
                  </svg>
                  <span>{style.label}</span>
                </label>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
