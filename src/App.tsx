import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Compass,
  Info,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { FilterBar } from './components/FilterBar';
import { MapLegend } from './components/MapLegend';
import {
  INITIAL_CENTER,
  INITIAL_ZOOM,
  type MapViewState,
  WorldMap,
} from './components/WorldMap';
import type {
  DepthFilterKey,
  FetchStatus,
  ParsedUsgsFeed,
  PeriodKey,
} from './types/earthquake';
import type {
  PlateBoundaryFeature,
  PlateBoundaryStatus,
  PlateBoundaryType,
  VisiblePlateTypes,
} from './types/plateBoundary';
import { getMaxValidMagnitude } from './utils/earthquakeStyle';
import {
  DEFAULT_VISIBLE_PLATE_TYPES,
  fetchAllPlateBoundaries,
  PLATE_BOUNDARY_SERVICE_URL,
} from './utils/plateBoundaries';
import {
  DEFAULT_DEPTH_FILTER,
  DEFAULT_MIN_MAGNITUDE,
  DEFAULT_PERIOD,
  fetchUsgsEarthquakes,
  filterEarthquakes,
  formatKstDateTime,
  getDepthFilterLabel,
  getPeriodOption,
} from './utils/usgs';

interface CachedPeriodFeed extends ParsedUsgsFeed {
  fetchedAtMs: number;
}

const CACHE_TTL_MS = 5 * 60 * 1000;

const EMPTY_FEED: ParsedUsgsFeed = {
  earthquakes: [],
  excludedInvalidCount: 0,
  generatedAtMs: null,
};

function formatLatitude(lat: number): string {
  const direction = lat >= 0 ? 'N' : 'S';
  return `${Math.abs(lat).toFixed(1)}° ${direction}`;
}

function formatLongitude(lng: number): string {
  const normalized = ((((lng + 180) % 360) + 360) % 360) - 180;
  const direction = normalized >= 0 ? 'E' : 'W';
  return `${Math.abs(normalized).toFixed(1)}° ${direction}`;
}

export default function App() {
  const [viewState, setViewState] = useState<MapViewState>({
    lat: INITIAL_CENTER[0],
    lng: INITIAL_CENTER[1],
    zoom: INITIAL_ZOOM,
  });
  const [resetTrigger, setResetTrigger] = useState(0);

  const [period, setPeriod] = useState<PeriodKey>(DEFAULT_PERIOD);
  const [minMagnitude, setMinMagnitude] = useState<number>(DEFAULT_MIN_MAGNITUDE);
  const [depthFilter, setDepthFilter] = useState<DepthFilterKey>(DEFAULT_DEPTH_FILTER);

  const [status, setStatus] = useState<FetchStatus>('loading');
  const [feedData, setFeedData] = useState<ParsedUsgsFeed>(EMPTY_FEED);
  const [lastFetchedAtMs, setLastFetchedAtMs] = useState<number | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [servedFromCache, setServedFromCache] = useState(false);

  const [showPlateBoundaries, setShowPlateBoundaries] = useState(false);
  const [visiblePlateTypes, setVisiblePlateTypes] = useState<VisiblePlateTypes>(
    DEFAULT_VISIBLE_PLATE_TYPES,
  );
  const [plateBoundaries, setPlateBoundaries] = useState<PlateBoundaryFeature[]>([]);
  const [plateStatus, setPlateStatus] = useState<PlateBoundaryStatus>('idle');
  const [plateErrorMessage, setPlateErrorMessage] = useState<string | null>(null);

  const cacheRef = useRef<Map<PeriodKey, CachedPeriodFeed>>(new Map());
  const activePeriodRef = useRef<PeriodKey>(DEFAULT_PERIOD);
  const inFlightPeriodRef = useRef<PeriodKey | null>(null);
  const requestSeqRef = useRef(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const plateInFlightRef = useRef(false);
  const plateAbortRef = useRef<AbortController | null>(null);

  const loadPeriodFeed = useCallback(
    async (targetPeriod: PeriodKey, options?: { forceRefresh?: boolean }) => {
      const forceRefresh = options?.forceRefresh ?? false;

      if (!forceRefresh) {
        const cached = cacheRef.current.get(targetPeriod);
        if (cached && Date.now() - cached.fetchedAtMs < CACHE_TTL_MS) {
          abortControllerRef.current?.abort();
          abortControllerRef.current = null;
          inFlightPeriodRef.current = null;
          requestSeqRef.current += 1;

          setFeedData({
            earthquakes: cached.earthquakes,
            excludedInvalidCount: cached.excludedInvalidCount,
            generatedAtMs: cached.generatedAtMs,
          });
          setLastFetchedAtMs(cached.fetchedAtMs);
          setErrorMessage(null);
          setServedFromCache(true);
          setStatus(cached.earthquakes.length > 0 ? 'success' : 'empty');
          return;
        }
      }

      if (inFlightPeriodRef.current === targetPeriod) {
        return;
      }

      abortControllerRef.current?.abort();
      const controller = new AbortController();
      abortControllerRef.current = controller;

      const requestId = requestSeqRef.current + 1;
      requestSeqRef.current = requestId;
      inFlightPeriodRef.current = targetPeriod;

      setStatus('loading');
      setErrorMessage(null);
      setServedFromCache(false);

      try {
        const result = await fetchUsgsEarthquakes(targetPeriod, controller.signal);
        if (
          controller.signal.aborted ||
          requestSeqRef.current !== requestId ||
          activePeriodRef.current !== targetPeriod
        ) {
          return;
        }

        const fetchedAtMs = Date.now();
        cacheRef.current.set(targetPeriod, {
          ...result,
          fetchedAtMs,
        });

        setFeedData(result);
        setLastFetchedAtMs(fetchedAtMs);
        setServedFromCache(false);
        setStatus(result.earthquakes.length > 0 ? 'success' : 'empty');
      } catch (error) {
        if (
          controller.signal.aborted ||
          requestSeqRef.current !== requestId ||
          activePeriodRef.current !== targetPeriod
        ) {
          return;
        }

        setFeedData(EMPTY_FEED);
        setErrorMessage(
          error instanceof Error
            ? error.message
            : '네트워크 연결 상태를 확인해 주세요.',
        );
        setStatus('error');
      } finally {
        if (requestSeqRef.current === requestId) {
          abortControllerRef.current = null;
          inFlightPeriodRef.current = null;
        }
      }
    },
    [],
  );

  const loadPlateBoundaries = useCallback(async () => {
    if (plateInFlightRef.current) {
      return;
    }

    plateInFlightRef.current = true;
    const controller = new AbortController();
    plateAbortRef.current = controller;

    setPlateStatus('loading');
    setPlateErrorMessage(null);

    try {
      const features = await fetchAllPlateBoundaries(controller.signal);
      if (controller.signal.aborted || plateAbortRef.current !== controller) {
        return;
      }
      setPlateBoundaries(features);
      setPlateStatus('success');
    } catch (error) {
      if (controller.signal.aborted || plateAbortRef.current !== controller) {
        return;
      }
      setPlateBoundaries([]);
      setPlateErrorMessage(
        error instanceof Error
          ? error.message
          : '네트워크 연결 상태를 확인해 주세요.',
      );
      setPlateStatus('error');
    } finally {
      if (plateAbortRef.current === controller) {
        plateAbortRef.current = null;
        plateInFlightRef.current = false;
      }
    }
  }, []);

  useEffect(() => {
    activePeriodRef.current = period;
    void loadPeriodFeed(period);
  }, [period, loadPeriodFeed]);

  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = null;
      inFlightPeriodRef.current = null;
      requestSeqRef.current += 1;

      plateAbortRef.current?.abort();
      plateAbortRef.current = null;
      plateInFlightRef.current = false;
    };
  }, []);

  const handlePeriodChange = (nextPeriod: PeriodKey) => {
    activePeriodRef.current = nextPeriod;
    setPeriod(nextPeriod);
  };

  const handleResetFilters = () => {
    activePeriodRef.current = DEFAULT_PERIOD;
    setPeriod(DEFAULT_PERIOD);
    setMinMagnitude(DEFAULT_MIN_MAGNITUDE);
    setDepthFilter(DEFAULT_DEPTH_FILTER);
  };

  const handleRefresh = () => {
    void loadPeriodFeed(period, { forceRefresh: true });
  };

  const handleTogglePlateBoundaries = () => {
    setShowPlateBoundaries((prev) => {
      const next = !prev;
      if (
        next &&
        plateBoundaries.length === 0 &&
        (plateStatus === 'idle' || plateStatus === 'error')
      ) {
        void loadPlateBoundaries();
      }
      return next;
    });
  };

  const handleTogglePlateType = (type: PlateBoundaryType) => {
    setVisiblePlateTypes((prev) => ({
      ...prev,
      [type]: !prev[type],
    }));
  };

  const handleRetryPlateBoundaries = () => {
    void loadPlateBoundaries();
  };

  const handleViewChange = useCallback((nextView: MapViewState) => {
    setViewState(nextView);
  }, []);

  const handleResetMapView = () => {
    setResetTrigger((prev) => prev + 1);
  };

  const filteredEarthquakes = useMemo(
    () => filterEarthquakes(feedData.earthquakes, minMagnitude, depthFilter),
    [feedData.earthquakes, minMagnitude, depthFilter],
  );

  const maxValidMagnitude = useMemo(
    () => getMaxValidMagnitude(filteredEarthquakes),
    [filteredEarthquakes],
  );

  const missingMagnitudeCount = useMemo(
    () => filteredEarthquakes.filter((eq) => eq.mag === null).length,
    [filteredEarthquakes],
  );

  const hasNegativeDepth = useMemo(
    () => filteredEarthquakes.some((eq) => eq.depthKm !== null && eq.depthKm < 0),
    [filteredEarthquakes],
  );

  const plateVisibleCount = useMemo(() => {
    if (!showPlateBoundaries) {
      return 0;
    }
    return plateBoundaries.filter(
      (feature) => visiblePlateTypes[feature.properties.boundaryType],
    ).length;
  }, [plateBoundaries, showPlateBoundaries, visiblePlateTypes]);

  const periodOption = getPeriodOption(period);
  const depthFilterLabel = getDepthFilterLabel(depthFilter);
  const isLoading = status === 'loading';
  const hasZeroResults =
    (status === 'success' || status === 'empty') &&
    filteredEarthquakes.length === 0;
  const hasVisibleResults =
    status === 'success' && filteredEarthquakes.length > 0;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-5 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <header className="flex flex-col gap-4 border-b border-slate-200 pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl space-y-1.5">
            <p className="text-xs font-medium text-sky-800 sm:text-sm">
              USGS {periodOption.label} · 규모 2.5 이상 자료
            </p>
            <h1 className="text-balance text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              지구는 지금 어디서 흔들릴까?
            </h1>
            <p className="text-sm leading-relaxed text-slate-600 sm:text-base">
              선택한 기간 동안 USGS에 보고된 규모 2.5 이상의 지진과 판 경계를 세계 지도에서 함께 살펴보세요.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 lg:shrink-0">
            <div className="mr-1 flex items-center gap-3 text-xs text-slate-600 font-mono-tabular">
              <span>
                중심 {formatLatitude(viewState.lat)}, {formatLongitude(viewState.lng)}
              </span>
              <span aria-hidden="true" className="text-slate-300">
                /
              </span>
              <span>확대 {viewState.zoom}</span>
            </div>

            <button
              type="button"
              onClick={handleResetMapView}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Compass className="h-3.5 w-3.5" aria-hidden="true" />
              <span>지도 처음 위치로</span>
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={isLoading}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{isLoading ? '불러오는 중...' : '데이터 새로고침'}</span>
            </button>
          </div>
        </header>

        <main className="flex flex-col gap-4">
          <FilterBar
            period={period}
            minMagnitude={minMagnitude}
            depthFilter={depthFilter}
            onPeriodChange={handlePeriodChange}
            onMinMagnitudeChange={setMinMagnitude}
            onDepthFilterChange={setDepthFilter}
            onResetFilters={handleResetFilters}
            showPlateBoundaries={showPlateBoundaries}
            visiblePlateTypes={visiblePlateTypes}
            plateStatus={plateStatus}
            plateTotalCount={plateBoundaries.length}
            plateVisibleCount={plateVisibleCount}
            plateErrorMessage={plateErrorMessage}
            onTogglePlateBoundaries={handleTogglePlateBoundaries}
            onTogglePlateType={handleTogglePlateType}
            onRetryPlateBoundaries={handleRetryPlateBoundaries}
          />

          <div className="flex flex-col gap-4 lg:flex-row lg:items-stretch">
            <section
              aria-label="세계 지도 영역"
              className="min-w-0 flex-1 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
            >
              <WorldMap
                earthquakes={filteredEarthquakes}
                plateBoundaries={plateBoundaries}
                showPlateBoundaries={showPlateBoundaries}
                visiblePlateTypes={visiblePlateTypes}
                resetTrigger={resetTrigger}
                onViewChange={handleViewChange}
              />
            </section>

            <MapLegend
              maxValidMagnitude={maxValidMagnitude}
              missingMagnitudeCount={missingMagnitudeCount}
              hasNegativeDepth={hasNegativeDepth}
            />
          </div>

          <section
            aria-label="지진 데이터 상태 및 출처"
            aria-live="polite"
            className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 text-xs text-slate-600">
              <p className="font-medium text-slate-800 font-mono-tabular">
                현재 조건: {periodOption.label}
                <span className="mx-1.5 text-slate-300" aria-hidden="true">
                  ·
                </span>
                최소 규모 {minMagnitude.toFixed(1)} 이상
                <span className="mx-1.5 text-slate-300" aria-hidden="true">
                  ·
                </span>
                깊이 {depthFilterLabel}
              </p>
              <p className="text-slate-500">
                아래 지진 수는 현재 지도 화면 안쪽이 아니라 선택한 조건 전체의 개수입니다.
              </p>
            </div>

            {isLoading && (
              <div className="flex items-start gap-3 text-slate-800 sm:items-center">
                <Loader2
                  className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-sky-700 sm:mt-0"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold sm:text-base">
                    USGS {periodOption.label} 지진 데이터를 불러오는 중입니다.
                  </p>
                  <p className="text-xs text-slate-600 sm:text-sm">
                    데이터를 받아오는 동안 같은 기간의 중복 요청은 차단됩니다.
                  </p>
                </div>
              </div>
            )}

            {hasVisibleResults && (
              <div className="flex items-start gap-3 text-slate-900 sm:items-center">
                <CheckCircle2
                  className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700 sm:mt-0"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold sm:text-base font-mono-tabular">
                    조건에 맞는 지진 {filteredEarthquakes.length}건
                    <span className="mx-2 text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    기간 전체 {feedData.earthquakes.length}건 중
                    <span className="mx-2 text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    유효 최대 규모{' '}
                    {maxValidMagnitude !== null
                      ? maxValidMagnitude.toFixed(1)
                      : '값 없음'}
                    <span className="mx-2 text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    좌표 오류 제외 {feedData.excludedInvalidCount}건
                  </p>
                  <p className="text-xs text-slate-600 sm:text-sm">
                    지도 위의 원을 누르면 위치 설명, 규모, 깊이 구간, 발생 시각(한국시간 KST), USGS 상세 페이지 링크를 볼 수 있습니다.
                  </p>
                </div>
              </div>
            )}

            {hasZeroResults && (
              <div className="flex items-start gap-3 text-slate-900 sm:items-center">
                <Info
                  className="mt-0.5 h-5 w-5 shrink-0 text-amber-700 sm:mt-0"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold sm:text-base">
                    현재 조건에 맞는 지진이 없습니다. 기간을 늘리거나 최소 규모를 낮춰 보세요.
                  </p>
                  <p className="text-xs text-slate-600 sm:text-sm font-mono-tabular">
                    선택 조건 전체 기준 0건 (기간 전체 유효 지진 {feedData.earthquakes.length}건
                    {feedData.excludedInvalidCount > 0
                      ? `, 좌표 오류 제외 ${feedData.excludedInvalidCount}건`
                      : ''}
                    )
                  </p>
                </div>
              </div>
            )}

            {status === 'error' && (
              <div className="flex items-start gap-3 text-red-900 sm:items-center">
                <AlertTriangle
                  className="mt-0.5 h-5 w-5 shrink-0 text-red-700 sm:mt-0"
                  aria-hidden="true"
                />
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold sm:text-base">
                    네트워크 오류로 USGS {periodOption.label} 지진 데이터를 불러오지 못했습니다.
                  </p>
                  <p className="text-xs text-red-800 sm:text-sm">
                    {errorMessage ? `원인: ${errorMessage}. ` : ''}
                    데이터 수신 실패 상태이며 0건이나 가상 데이터로 처리하지 않습니다. ‘데이터 새로고침’을 눌러 다시 시도해 주세요.
                  </p>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2 border-t border-slate-200 pt-3 text-xs text-slate-600 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-1 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-1 font-mono-tabular">
                <span>
                  USGS 자료 생성 시각:{' '}
                  <strong className="font-medium text-slate-800">
                    {feedData.generatedAtMs !== null
                      ? formatKstDateTime(feedData.generatedAtMs)
                      : '정보 없음'}
                  </strong>
                </span>
                <span>
                  앱 마지막 수신 시각:{' '}
                  <strong className="font-medium text-slate-800">
                    {lastFetchedAtMs !== null
                      ? formatKstDateTime(lastFetchedAtMs)
                      : '수신 기록 없음'}
                  </strong>
                  {servedFromCache && lastFetchedAtMs !== null
                    ? ' (캐시 사용)'
                    : ''}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-slate-500">
                <a
                  href="https://www.openstreetmap.org/copyright"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-slate-300 underline-offset-2 hover:text-slate-700"
                >
                  © OpenStreetMap contributors
                </a>
                <span aria-hidden="true">·</span>
                <a
                  href="https://earthquake.usgs.gov/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline decoration-slate-300 underline-offset-2 hover:text-slate-700"
                >
                  지진 자료: USGS
                </a>
                <span aria-hidden="true">·</span>
                <span>
                  판 경계:{' '}
                  <a
                    href={PLATE_BOUNDARY_SERVICE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline decoration-slate-300 underline-offset-2 hover:text-slate-700"
                  >
                    USGS Tectonic Plate Boundaries
                  </a>{' '}
                  (원자료: Peter Bird, 2003)
                </span>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  );
}
