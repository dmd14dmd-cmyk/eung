import {
  DEPTH_CATEGORIES,
  getMagnitudeRadius,
} from '../utils/earthquakeStyle';
import { PLATE_BOUNDARY_STYLES } from '../utils/plateBoundaries';

interface MapLegendProps {
  maxValidMagnitude: number | null;
  missingMagnitudeCount: number;
  hasNegativeDepth: boolean;
}

const SAMPLE_MAGNITUDES = [2.5, 4.5, 6.5, 8.5] as const;

export function MapLegend({
  maxValidMagnitude,
  missingMagnitudeCount,
  hasNegativeDepth,
}: MapLegendProps) {
  return (
    <aside
      aria-label="지진과 판 경계 범례"
      className="flex w-full flex-col gap-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5 lg:w-80 lg:shrink-0"
    >
      <section aria-label="지진 규모 크기 범례" className="space-y-3">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            지진 규모 범례 (원 크기)
          </h2>
          <span className="text-xs text-slate-600 font-mono-tabular">
            최대{' '}
            <strong className="font-semibold text-slate-900">
              {maxValidMagnitude !== null
                ? maxValidMagnitude.toFixed(1)
                : '값 없음'}
            </strong>
          </span>
        </div>

        <div className="flex items-end justify-between gap-2 rounded-lg bg-slate-50 px-3 py-3">
          {SAMPLE_MAGNITUDES.map((mag) => {
            const radius = getMagnitudeRadius(mag);
            const svgSize = radius * 2 + 4;
            const center = svgSize / 2;
            return (
              <div key={mag} className="flex flex-col items-center gap-1.5">
                <div className="flex h-12 items-center justify-center">
                  <svg
                    width={svgSize}
                    height={svgSize}
                    viewBox={`0 0 ${svgSize} ${svgSize}`}
                    aria-hidden="true"
                  >
                    <circle
                      cx={center}
                      cy={center}
                      r={radius}
                      className="fill-slate-400/40 stroke-slate-600"
                      strokeWidth={1.5}
                    />
                  </svg>
                </div>
                <span className="text-xs text-slate-700 font-mono-tabular">
                  {mag.toFixed(1)}
                </span>
              </div>
            );
          })}
        </div>

        <p className="text-xs leading-relaxed text-slate-600">
          원 크기는 시각적 비교를 위한 것이며, 실제 지진 에너지 비율이나 피해 반경을 뜻하지 않습니다.
        </p>

        {missingMagnitudeCount > 0 && (
          <p className="text-xs leading-relaxed text-slate-600 font-mono-tabular">
            규모 정보가 없는 항목({missingMagnitudeCount}건)은 ‘값 없음’으로 표시되며 최댓값 계산에서 제외됩니다.
          </p>
        )}
      </section>

      <section
        aria-label="지진 깊이 원 색 범례"
        className="space-y-3 border-t border-slate-200 pt-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">
          지진 깊이 범례 (원 색상)
        </h2>

        <ul className="space-y-2">
          {DEPTH_CATEGORIES.map((category) => (
            <li
              key={category.key}
              className="flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <span
                  aria-hidden="true"
                  className={`inline-block h-3.5 w-3.5 shrink-0 rounded-full border ${category.swatchClassName}`}
                />
                <span className="font-medium text-slate-800">
                  {category.label}
                </span>
              </div>
              <span className="shrink-0 text-slate-500">{category.colorName}</span>
            </li>
          ))}
        </ul>

        <p className="text-xs leading-relaxed text-slate-600">
          색상은 지진이 발생한 깊이 구간만 구분하며, 위험 등급을 나타내지 않습니다.
        </p>

        <p className="text-xs leading-relaxed text-slate-600">
          {hasNegativeDepth
            ? '현재 자료에 포함된 음수 깊이는 0으로 바꾸지 않고 원자료를 유지하며, 기준면 차이 또는 깊이 추정값과 관련될 수 있습니다.'
            : '원자료에 음수 깊이가 있는 경우 0으로 바꾸지 않고 그대로 표시하며, 기준면이나 추정값과 관련될 수 있습니다.'}
        </p>
      </section>

      <section
        aria-label="판 경계 선 범례"
        className="space-y-3 border-t border-slate-200 pt-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">
          판 경계 범례 (선 색과 모양)
        </h2>

        <ul className="space-y-2">
          {PLATE_BOUNDARY_STYLES.map((style) => (
            <li
              key={style.type}
              className="flex items-center justify-between gap-3 text-xs"
            >
              <div className="flex items-center gap-2.5">
                <svg
                  width="36"
                  height="10"
                  viewBox="0 0 36 10"
                  aria-hidden="true"
                  className="shrink-0"
                >
                  <line
                    x1="1"
                    y1="5"
                    x2="35"
                    y2="5"
                    stroke={style.color}
                    strokeWidth={style.weight}
                    strokeDasharray={style.dashArray}
                    strokeLinecap="butt"
                  />
                </svg>
                <span className="font-medium text-slate-800">{style.label}</span>
              </div>
              <span className="shrink-0 text-slate-500">
                {style.lineDescription}
              </span>
            </li>
          ))}
        </ul>

        <p className="text-xs leading-relaxed text-slate-600">
          판 경계는 참고 모델입니다. 지진은 판 내부에서도 발생할 수 있으며, 이 지도는 미래 지진을 예측하지 않습니다.
        </p>
      </section>

      <section
        aria-label="규모와 진도의 차이"
        className="space-y-1.5 border-t border-slate-200 pt-4"
      >
        <h2 className="text-sm font-semibold text-slate-900">
          알아두기 · 규모와 진도
        </h2>
        <p className="text-xs leading-relaxed text-slate-700">
          규모는 지진의 크기를 나타내는 값이고, 진도는 장소에 따라 달라지는 흔들림의 정도입니다.
        </p>
      </section>
    </aside>
  );
}
