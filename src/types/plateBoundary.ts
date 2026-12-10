import type { Feature, LineString, MultiLineString } from 'geojson';

export type PlateBoundaryType =
  | 'convergent'
  | 'divergent'
  | 'transform'
  | 'other';

export type PlateBoundaryStatus = 'idle' | 'loading' | 'success' | 'error';

export interface PlateBoundaryProperties {
  name: string | null;
  rawLabel: string | null;
  boundaryType: PlateBoundaryType;
}

export type PlateBoundaryFeature = Feature<
  LineString | MultiLineString,
  PlateBoundaryProperties
>;

export type VisiblePlateTypes = Record<PlateBoundaryType, boolean>;
