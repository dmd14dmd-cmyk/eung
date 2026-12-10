import { useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { FeatureCollection, LineString, MultiLineString } from 'geojson';
import type { EarthquakeItem } from '../types/earthquake';
import type {
  PlateBoundaryFeature,
  PlateBoundaryProperties,
  PlateBoundaryType,
  VisiblePlateTypes,
} from '../types/plateBoundary';
import { getDepthStyle, getMagnitudeRadius } from '../utils/earthquakeStyle';
import { getPlateBoundaryStyle } from '../utils/plateBoundaries';
import { formatKstDateTime } from '../utils/usgs';

export interface MapViewState {
  lat: number;
  lng: number;
  zoom: number;
}

interface WorldMapProps {
  earthquakes: EarthquakeItem[];
  plateBoundaries: PlateBoundaryFeature[];
  showPlateBoundaries: boolean;
  visiblePlateTypes: VisiblePlateTypes;
  resetTrigger: number;
  onViewChange?: (view: MapViewState) => void;
}

export const INITIAL_CENTER: [number, number] = [20, 0];
export const INITIAL_ZOOM = 2;

const PLATE_TYPES: readonly PlateBoundaryType[] = [
  'convergent',
  'divergent',
  'transform',
  'other',
];

function createLabeledRow(label: string, value: string): HTMLDivElement {
  const row = document.createElement('div');
  row.className = 'flex items-baseline justify-between gap-3 text-xs';

  const dt = document.createElement('span');
  dt.className = 'shrink-0 text-slate-500';
  dt.textContent = label;

  const dd = document.createElement('span');
  dd.className = 'text-right font-medium text-slate-900 font-mono-tabular';
  dd.textContent = value;

  row.append(dt, dd);
  return row;
}

function buildEarthquakePopupElement(eq: EarthquakeItem): HTMLDivElement {
  const wrapper = document.createElement('div');
  wrapper.className = 'min-w-[230px] max-w-[290px] space-y-2.5 py-0.5 text-slate-900';

  const title = document.createElement('p');
  title.className = 'text-sm font-semibold leading-snug text-slate-900';
  title.textContent = eq.place ?? '위치 설명 없음';
  wrapper.appendChild(title);

  const list = document.createElement('div');
  list.className = 'space-y-1.5 border-t border-slate-200 pt-2';

  const magBase = eq.mag !== null ? eq.mag.toFixed(1) : '값 없음';
  const magDisplay = eq.magType ? `${magBase} (${eq.magType})` : magBase;
  list.appendChild(createLabeledRow('규모', magDisplay));

  const depthStyle = getDepthStyle(eq.depthKm);
  const depthValue =
    eq.depthKm !== null
      ? `${eq.depthKm.toFixed(1)} km (${depthStyle.label})`
      : depthStyle.label;
  list.appendChild(createLabeledRow('깊이', depthValue));
  list.appendChild(
    createLabeledRow('깊이 구분', `${depthStyle.label} · ${depthStyle.colorName}`),
  );

  list.appendChild(createLabeledRow('발생 시각', formatKstDateTime(eq.timeMs)));
  wrapper.appendChild(list);

  if (eq.depthKm !== null && eq.depthKm < 0) {
    const negNote = document.createElement('p');
    negNote.className = 'text-[11px] leading-snug text-slate-600';
    negNote.textContent =
      '음수 깊이는 기준면 차이 또는 깊이 추정값과 관련될 수 있습니다.';
    wrapper.appendChild(negNote);
  }

  const footer = document.createElement('div');
  footer.className = 'border-t border-slate-200 pt-2 text-xs';

  if (eq.detailUrl) {
    const link = document.createElement('a');
    link.href = eq.detailUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.className =
      'font-medium text-sky-700 underline underline-offset-2 hover:text-sky-900';
    link.textContent = 'USGS 상세 페이지 보기';
    footer.appendChild(link);
  } else {
    const noLink = document.createElement('span');
    noLink.className = 'text-slate-500';
    noLink.textContent = '유효한 USGS 상세 링크 없음';
    footer.appendChild(noLink);
  }

  wrapper.appendChild(footer);
  return wrapper;
}

function buildPlateBoundaryPopupElement(
  props: PlateBoundaryProperties,
): HTMLDivElement {
  const styleConfig = getPlateBoundaryStyle(props.boundaryType);
  const wrapper = document.createElement('div');
  wrapper.className = 'min-w-[200px] max-w-[270px] space-y-2 py-0.5 text-slate-900';

  const heading = document.createElement('p');
  heading.className = 'text-sm font-semibold text-slate-900';
  heading.textContent = styleConfig.label;
  wrapper.appendChild(heading);

  const list = document.createElement('div');
  list.className = 'space-y-1 border-t border-slate-200 pt-2';

  list.appendChild(
    createLabeledRow(
      '경계 이름',
      props.name ?? '이름 정보 없음',
    ),
  );
  list.appendChild(
    createLabeledRow('선 구분', styleConfig.lineDescription),
  );

  wrapper.appendChild(list);
  return wrapper;
}

export function WorldMap({
  earthquakes,
  plateBoundaries,
  showPlateBoundaries,
  visiblePlateTypes,
  resetTrigger,
  onViewChange,
}: WorldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const earthquakeRendererRef = useRef<L.SVG | null>(null);
  const plateRendererRef = useRef<L.SVG | null>(null);
  const plateLayersByTypeRef = useRef<
    Record<PlateBoundaryType, L.GeoJSON | null>
  >({
    convergent: null,
    divergent: null,
    transform: null,
    other: null,
  });
  const onViewChangeRef = useRef(onViewChange);

  useEffect(() => {
    onViewChangeRef.current = onViewChange;
  }, [onViewChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || mapRef.current) {
      return;
    }

    const map = L.map(container, {
      center: INITIAL_CENTER,
      zoom: INITIAL_ZOOM,
      minZoom: 2,
      maxZoom: 18,
      zoomSnap: 1,
      zoomDelta: 1,
      scrollWheelZoom: true,
      attributionControl: true,
    });

    mapRef.current = map;

    const platePane = map.createPane('plateBoundariesPane');
    platePane.style.zIndex = '380';
    const earthquakePane = map.createPane('earthquakesPane');
    earthquakePane.style.zIndex = '420';

    plateRendererRef.current = L.svg({ pane: 'plateBoundariesPane' });
    earthquakeRendererRef.current = L.svg({ pane: 'earthquakesPane' });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>',
      maxZoom: 18,
    }).addTo(map);

    const markersLayer = L.layerGroup().addTo(map);
    markersLayerRef.current = markersLayer;

    const handleWheel = (event: WheelEvent) => {
      const zoomSnap = map.options.zoomSnap ?? 1;
      if (event.deltaY > 0 && map.getZoom() - zoomSnap < map.getMinZoom()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    container.addEventListener('wheel', handleWheel, {
      capture: true,
      passive: false,
    });

    const emitViewState = () => {
      const center = map.getCenter();
      onViewChangeRef.current?.({
        lat: center.lat,
        lng: center.lng,
        zoom: map.getZoom(),
      });
    };

    map.on('moveend', emitViewState);
    map.on('zoomend', emitViewState);
    emitViewState();

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      container.removeEventListener('wheel', handleWheel, { capture: true });
      map.off('moveend', emitViewState);
      map.off('zoomend', emitViewState);

      for (const type of PLATE_TYPES) {
        const subLayer = plateLayersByTypeRef.current[type];
        if (subLayer) {
          subLayer.remove();
          plateLayersByTypeRef.current[type] = null;
        }
      }

      markersLayer.clearLayers();
      markersLayerRef.current = null;
      plateRendererRef.current = null;
      earthquakeRendererRef.current = null;
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const plateRenderer = plateRendererRef.current;
    if (!map || !plateRenderer) {
      return;
    }

    for (const type of PLATE_TYPES) {
      const existing = plateLayersByTypeRef.current[type];
      if (existing) {
        existing.remove();
        plateLayersByTypeRef.current[type] = null;
      }
    }

    if (plateBoundaries.length === 0) {
      return;
    }

    const grouped: Record<PlateBoundaryType, PlateBoundaryFeature[]> = {
      convergent: [],
      divergent: [],
      transform: [],
      other: [],
    };

    for (const feature of plateBoundaries) {
      grouped[feature.properties.boundaryType].push(feature);
    }

    for (const type of PLATE_TYPES) {
      const features = grouped[type];
      if (features.length === 0) {
        continue;
      }

      const styleConfig = getPlateBoundaryStyle(type);
      const collection: FeatureCollection<
        LineString | MultiLineString,
        PlateBoundaryProperties
      > = {
        type: 'FeatureCollection',
        features,
      };
      const geoJsonLayer = L.geoJSON(collection, {
        pane: 'plateBoundariesPane',
        style: () => ({
          pane: 'plateBoundariesPane',
          renderer: plateRenderer,
          color: styleConfig.color,
          weight: styleConfig.weight,
          dashArray: styleConfig.dashArray,
          opacity: styleConfig.opacity,
        }),
          onEachFeature: (feature, layer) => {
            const props = (feature as PlateBoundaryFeature).properties;
            layer.bindPopup(() => buildPlateBoundaryPopupElement(props), {
              maxWidth: 280,
            });
          },
        },
      );

      plateLayersByTypeRef.current[type] = geoJsonLayer;
    }
  }, [plateBoundaries]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }

    for (const type of PLATE_TYPES) {
      const layer = plateLayersByTypeRef.current[type];
      if (!layer) {
        continue;
      }
      const shouldShow = showPlateBoundaries && visiblePlateTypes[type];
      const isOnMap = map.hasLayer(layer);

      if (shouldShow && !isOnMap) {
        layer.addTo(map);
      } else if (!shouldShow && isOnMap) {
        map.removeLayer(layer);
      }
    }
  }, [plateBoundaries, showPlateBoundaries, visiblePlateTypes]);

  useEffect(() => {
    const layer = markersLayerRef.current;
    const earthquakeRenderer = earthquakeRendererRef.current;
    if (!layer || !earthquakeRenderer) {
      return;
    }

    layer.clearLayers();

    for (const eq of earthquakes) {
      const radius = getMagnitudeRadius(eq.mag);
      const depthStyle = getDepthStyle(eq.depthKm);

      const marker = L.circleMarker([eq.lat, eq.lng], {
        pane: 'earthquakesPane',
        renderer: earthquakeRenderer,
        radius,
        color: depthStyle.strokeColor,
        weight: 1.5,
        fillColor: depthStyle.fillColor,
        fillOpacity: 0.72,
      });

      marker.bindPopup(() => buildEarthquakePopupElement(eq), {
        maxWidth: 300,
      });
      marker.addTo(layer);
    }
  }, [earthquakes]);

  useEffect(() => {
    if (resetTrigger === 0) {
      return;
    }
    const map = mapRef.current;
    if (map) {
      map.setView(INITIAL_CENTER, INITIAL_ZOOM);
    }
  }, [resetTrigger]);

  return (
    <div
      ref={containerRef}
      aria-label="세계 지도"
      className="h-[400px] w-full sm:h-[520px] lg:h-full lg:min-h-[600px]"
    />
  );
}
