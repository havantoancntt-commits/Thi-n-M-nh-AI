import React, { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Compass,
  Globe2,
  MapPin,
  Plane,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
} from 'lucide-react';
import { Panel, SectionHeader } from '../ui/Primitives';
import {
  showVisualToast,
  triggerGoldenBurstFromEvent,
} from '../ui/LuxuryEffects';
import type { NatalChart } from '../../lib/calculations/astrology';
import type { BatTrachReport } from '../../lib/calculations/numerology';
import {
  GLOBAL_CITIES,
  cityLabel,
  computeAstrocartographyLines,
  evaluateCityAlignment,
  getCityClocks,
  type AtlasCity,
  type MeridianLine,
} from '../../lib/calculations/meridianAtlas';
import type { BirthProfile, Language, ScreenId } from '../../lib/types';

const SAVED_CITIES_KEY = 'tm_atlas_saved_cities_v1';

function projectLonLat(lon: number, lat: number, w: number, h: number): [number, number] {
  const x = ((lon + 180) / 360) * w;
  const y = ((90 - lat) / 180) * h;
  return [x, y];
}

function buildGeodesicPath(
  a: AtlasCity,
  b: AtlasCity,
  w: number,
  h: number
): string {
  const [x1, y1] = projectLonLat(a.lon, a.lat, w, h);
  const [x2, y2] = projectLonLat(b.lon, b.lat, w, h);
  if (Math.abs(a.lon - b.lon) > 180) {
    // Wrap gracefully via split dashed line near dateline
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} L ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  }
  const midX = (x1 + x2) / 2;
  const lift = Math.min(82, Math.max(24, Math.hypot(x2 - x1, y2 - y1) * 0.24));
  const midY = Math.max(12, (y1 + y2) / 2 - lift);
  return `M ${x1.toFixed(1)} ${y1.toFixed(1)} Q ${midX.toFixed(1)} ${midY.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
}

function readSavedCities(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(SAVED_CITIES_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function MeridianAtlasScreen({
  lang,
  birth,
  natal,
  batTrach,
  onNavigate,
}: {
  lang: Language;
  birth: BirthProfile | null;
  natal: NatalChart | null;
  batTrach: BatTrachReport | null;
  onNavigate: (s: ScreenId) => void;
}) {
  const isVi = lang === 'vi';
  const [homeCityId, setHomeCityId] = useState<string>('hanoi');
  const [targetCityId, setTargetCityId] = useState<string>('tokyo');
  const [query, setQuery] = useState<string>('');
  const [showMcLines, setShowMcLines] = useState<boolean>(true);
  const [savedIds, setSavedIds] = useState<string[]>(() => readSavedCities());
  const [now, setNow] = useState<Date>(() => new Date());

  // Custom destination state
  const [useCustom, setUseCustom] = useState<boolean>(false);
  const [customLat, setCustomLat] = useState<string>('35.6762');
  const [customLon, setCustomLon] = useState<string>('139.6503');
  const [customTz, setCustomTz] = useState<string>('9');
  const [customName, setCustomName] = useState<string>('');

  // Keep live destination clock ticking every 30s
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  const homeCity = useMemo(
    () => GLOBAL_CITIES.find((c) => c.id === homeCityId) ?? GLOBAL_CITIES[0],
    [homeCityId]
  );

  const targetCity: AtlasCity = useMemo(() => {
    if (useCustom) {
      const lat = Math.max(-80, Math.min(80, parseFloat(customLat) || 0));
      const lon = Math.max(-180, Math.min(180, parseFloat(customLon) || 0));
      const tz = Math.max(-12, Math.min(14, parseFloat(customTz) || 0));
      const label = customName.trim() || `${lat.toFixed(2)}°, ${lon.toFixed(2)}°`;
      return {
        id: 'custom',
        nameVi: label,
        nameEn: label,
        countryVi: isVi ? 'Tọa độ tùy chỉnh' : 'Custom Coordinates',
        countryEn: 'Custom Coordinates',
        region: 'Asia',
        lat,
        lon,
        tzOffset: tz,
      };
    }
    return GLOBAL_CITIES.find((c) => c.id === targetCityId) ?? GLOBAL_CITIES[9];
  }, [useCustom, customLat, customLon, customTz, customName, targetCityId, isVi]);

  const meridianLines: MeridianLine[] = useMemo(() => {
    if (!birth || !natal) return [];
    return computeAstrocartographyLines(birth, natal);
  }, [birth, natal]);

  const evaluation = useMemo(
    () =>
      evaluateCityAlignment({
        homeCity,
        targetCity,
        batTrach,
        meridianLines,
        refDate: now,
      }),
    [homeCity, targetCity, batTrach, meridianLines, now]
  );

  const liveClocks = useMemo(
    () => getCityClocks(targetCity, evaluation.solar.totalSolarOffsetMin, now),
    [targetCity, evaluation.solar.totalSolarOffsetMin, now]
  );

  const rankedCities = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = GLOBAL_CITIES.filter((c) => {
      if (!q) return true;
      return `${c.nameVi} ${c.nameEn} ${c.countryVi} ${c.countryEn}`.toLowerCase().includes(q);
    });
    return list
      .map((city) =>
        evaluateCityAlignment({
          homeCity,
          targetCity: city,
          batTrach,
          meridianLines,
          refDate: now,
        })
      )
      .sort((a, b) => b.alignmentScore - a.alignmentScore);
  }, [homeCity, batTrach, meridianLines, now, query]);

  const toggleSaveCity = (id: string, e: React.MouseEvent<HTMLButtonElement>) => {
    if (id === 'custom') return;
    const exists = savedIds.includes(id);
    const next = exists ? savedIds.filter((x) => x !== id) : [id, ...savedIds].slice(0, 10);
    setSavedIds(next);
    try {
      window.localStorage.setItem(SAVED_CITIES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota errors
    }
    triggerGoldenBurstFromEvent(e, 'gold', 14);
    showVisualToast({
      tone: exists ? 'info' : 'emerald',
      message: exists
        ? isVi
          ? `Đã bỏ lưu ${cityLabel(targetCity, lang)}.`
          : `Removed ${cityLabel(targetCity, lang)} from saved list.`
        : isVi
        ? `Đã lưu ${cityLabel(targetCity, lang)} vào danh sách hành trình.`
        : `Saved ${cityLabel(targetCity, lang)} to your travel list.`,
    });
  };

  const mapW = 900;
  const mapH = 440;
  const [tx, ty] = projectLonLat(targetCity.lon, targetCity.lat, mapW, mapH);
  const [hx, hy] = projectLonLat(homeCity.lon, homeCity.lat, mapW, mapH);
  const arcPath = buildGeodesicPath(homeCity, targetCity, mapW, mapH);
  const isSaved = savedIds.includes(targetCity.id);

  return (
    <div className="space-y-6 pb-10">
      <SectionHeader
        eyebrow={isVi ? 'BẢN ĐỒ ĐỊA – KHÍ TOÀN CẦU · ASTROCARTOGRAPHY & BÁT TRẠCH' : 'GLOBAL RELOCATION & TRAVEL MERIDIAN ATLAS'}
        epistemic="SYMBOLIC"
        lang={lang}
        title={isVi ? 'Bản Đồ Địa – Khí Toàn Cầu' : 'Global Meridian Atlas'}
        subtitle={
          isVi
            ? 'Tính giờ Mặt Trời thật theo kinh độ, mặt trời mọc/lặn, khoảng cách & phương vị cầu lớn, đối chiếu Bát Trạch và đường Thiên Đỉnh (MC/IC) của lá số gốc.'
            : 'Real True Solar Time by longitude, sunrise/sunset, great-circle bearing, Eight Mansions directions, and natal Astrocartography MC/IC meridian lines.'
        }
        action={
          !birth ? (
            <button
              type="button"
              onClick={() => onNavigate('birth-input')}
              className="btn-ripple inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3 text-xs font-medium text-[#F8E8B0] transition hover:bg-[#D4AF37]/20 cursor-pointer whitespace-nowrap"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isVi ? 'Đồng bộ lá số gốc' : 'Sync Natal Chart'}</span>
            </button>
          ) : undefined
        }
      />

      {/* Interactive Obsidian & Brass Meridian Map */}
      <Panel beam className="space-y-4 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 text-[#E5C76B] font-medium">
              <Globe2 className="h-4 w-4" aria-hidden="true" />
              {isVi ? 'Điểm xuất phát:' : 'Origin:'}
            </span>
            <select
              aria-label={isVi ? 'Chọn thành phố xuất phát' : 'Select origin city'}
              value={homeCityId}
              onChange={(e) => setHomeCityId(e.target.value)}
              className="rounded-lg border border-[#D4AF37]/25 bg-[#060913] px-2.5 py-1.5 text-xs text-[#F5F2EA] focus:border-[#D4AF37]/60 focus:outline-none"
            >
              {GLOBAL_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {cityLabel(c, lang)}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {meridianLines.length > 0 && (
              <button
                type="button"
                onClick={() => setShowMcLines((v) => !v)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                  showMcLines
                    ? 'border-[#D4AF37]/55 bg-[#D4AF37]/15 text-[#F8E8B0]'
                    : 'border-[#F5F2EA]/12 bg-[#060913]/60 text-slate-400'
                }`}
              >
                {isVi ? 'Đường MC/IC' : 'MC/IC Lines'}
              </button>
            )}
            <button
              type="button"
              data-testid="atlas-custom-toggle"
              onClick={() => setUseCustom((v) => !v)}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition cursor-pointer ${
                useCustom
                  ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200'
                  : 'border-[#F5F2EA]/12 bg-[#060913]/60 text-slate-300 hover:border-[#D4AF37]/40'
              }`}
            >
              {isVi ? 'Tọa độ tùy chỉnh' : 'Custom Coords'}
            </button>
          </div>
        </div>

        {/* SVG Equirectangular Meridian Map */}
        <div className="relative overflow-hidden rounded-2xl border border-[#D4AF37]/20 bg-[#050811]">
          <svg
            viewBox={`0 0 ${mapW} ${mapH}`}
            className="block h-auto w-full"
            role="img"
            aria-label={isVi ? 'Bản đồ kinh tuyến toàn cầu' : 'Global meridian map'}
          >
            <defs>
              <radialGradient id="atlasGlow" cx="50%" cy="50%" r="60%">
                <stop offset="0%" stopColor="rgba(212,175,55,0.09)" />
                <stop offset="100%" stopColor="rgba(5,8,17,0)" />
              </radialGradient>
            </defs>
            <rect width={mapW} height={mapH} fill="#050811" />
            <rect width={mapW} height={mapH} fill="url(#atlasGlow)" />

            {/* Longitude graticule every 30° */}
            {[-150, -120, -90, -60, -30, 0, 30, 60, 90, 120, 150].map((lon) => {
              const [x] = projectLonLat(lon, 0, mapW, mapH);
              return (
                <g key={`lon_${lon}`}>
                  <line
                    x1={x}
                    y1={0}
                    x2={x}
                    y2={mapH}
                    stroke={lon === 0 ? 'rgba(212,175,55,0.28)' : 'rgba(245,242,234,0.06)'}
                    strokeDasharray={lon === 0 ? '4 4' : undefined}
                  />
                  <text
                    x={x + 4}
                    y={mapH - 8}
                    className="fill-slate-600 text-[9px] font-mono"
                  >
                    {lon === 0 ? '0°' : lon > 0 ? `${lon}E` : `${Math.abs(lon)}W`}
                  </text>
                </g>
              );
            })}

            {/* Latitude graticule (Equator + Tropics + 30°/60°) */}
            {[-60, -30, -23.44, 0, 23.44, 30, 60].map((lat) => {
              const [, y] = projectLonLat(0, lat, mapW, mapH);
              const isEquator = lat === 0;
              const isTropic = Math.abs(lat) === 23.44;
              return (
                <line
                  key={`lat_${lat}`}
                  x1={0}
                  y1={y}
                  x2={mapW}
                  y2={y}
                  stroke={
                    isEquator
                      ? 'rgba(212,175,55,0.32)'
                      : isTropic
                      ? 'rgba(212,175,55,0.14)'
                      : 'rgba(245,242,234,0.05)'
                  }
                  strokeDasharray={isTropic ? '3 5' : undefined}
                />
              );
            })}

            {/* Planetary MC / IC Vertical Meridian Lines */}
            {showMcLines &&
              meridianLines.map((line) => {
                const [mx] = projectLonLat(line.mcLongitude, 0, mapW, mapH);
                const [ix] = projectLonLat(line.icLongitude, 0, mapW, mapH);
                return (
                  <g key={line.planetId} opacity={0.55}>
                    <line
                      x1={mx}
                      y1={0}
                      x2={mx}
                      y2={mapH}
                      stroke={line.colorHex}
                      strokeWidth={1.1}
                    />
                    <text
                      x={mx + 3}
                      y={16}
                      fill={line.colorHex}
                      className="text-[10px] font-semibold"
                    >
                      {line.symbol}MC
                    </text>
                    <line
                      x1={ix}
                      y1={0}
                      x2={ix}
                      y2={mapH}
                      stroke={line.colorHex}
                      strokeWidth={0.75}
                      strokeDasharray="3 4"
                    />
                  </g>
                );
              })}

            {/* Geodesic flight arc Home -> Target */}
            {evaluation.distanceKm > 30 && (
              <path
                d={arcPath}
                fill="none"
                stroke="#E5C76B"
                strokeWidth={1.8}
                strokeDasharray="6 4"
                opacity={0.88}
              />
            )}

            {/* Global city brass pins */}
            {GLOBAL_CITIES.map((c) => {
              const [x, y] = projectLonLat(c.lon, c.lat, mapW, mapH);
              const isTarget = !useCustom && c.id === targetCity.id;
              const isHome = c.id === homeCity.id;
              return (
                <g
                  key={c.id}
                  onClick={() => {
                    setUseCustom(false);
                    setTargetCityId(c.id);
                  }}
                  className="cursor-pointer"
                  data-testid={`atlas-pin-${c.id}`}
                >
                  {isTarget && (
                    <circle
                      cx={x}
                      cy={y}
                      r={12}
                      fill="rgba(229,199,107,0.22)"
                      stroke="#E5C76B"
                      strokeWidth={1}
                    />
                  )}
                  <circle
                    cx={x}
                    cy={y}
                    r={isTarget ? 5 : isHome ? 4.5 : 3.2}
                    fill={isTarget ? '#F8E8B0' : isHome ? '#6EE7B7' : '#D4AF37'}
                    stroke="#050811"
                    strokeWidth={1.2}
                  />
                  {(isTarget || isHome || ['london', 'newyork', 'tokyo', 'sydney'].includes(c.id)) && (
                    <text
                      x={x}
                      y={y - 10}
                      textAnchor="middle"
                      className={
                        isTarget
                          ? 'fill-[#F8E8B0] text-[11px] font-semibold'
                          : isHome
                          ? 'fill-emerald-200 text-[10px] font-medium'
                          : 'fill-slate-400 text-[9px]'
                      }
                    >
                      {cityLabel(c, lang)}
                    </text>
                  )}
                </g>
              );
            })}

            {/* Custom destination pin */}
            {useCustom && (
              <g>
                <circle
                  cx={tx}
                  cy={ty}
                  r={12}
                  fill="rgba(110,231,183,0.22)"
                  stroke="#6EE7B7"
                  strokeWidth={1}
                />
                <circle cx={tx} cy={ty} r={5} fill="#6EE7B7" stroke="#050811" strokeWidth={1.2} />
                <text
                  x={tx}
                  y={ty - 11}
                  textAnchor="middle"
                  className="fill-emerald-200 text-[11px] font-semibold"
                >
                  {cityLabel(targetCity, lang)}
                </text>
              </g>
            )}

            {/* Home ring accent */}
            <circle cx={hx} cy={hy} r={8} fill="none" stroke="rgba(110,231,183,0.45)" strokeWidth={1} />
          </svg>
        </div>

        {/* Custom Coordinates Form */}
        {useCustom && (
          <div className="grid gap-3 rounded-xl border border-emerald-400/25 bg-[#060913]/65 p-4 sm:grid-cols-4">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder={isVi ? 'Tên địa điểm (tùy chọn)' : 'City name (optional)'}
              className="rounded-lg border border-[#F5F2EA]/12 bg-[#0A1020] px-3 py-2 text-xs text-[#F5F2EA] focus:border-emerald-400/50 focus:outline-none"
            />
            <input
              type="number"
              step="0.01"
              value={customLat}
              onChange={(e) => setCustomLat(e.target.value)}
              placeholder="Lat (-80..80)"
              aria-label="Latitude"
              className="rounded-lg border border-[#F5F2EA]/12 bg-[#0A1020] px-3 py-2 font-mono text-xs text-[#F5F2EA] focus:border-emerald-400/50 focus:outline-none"
            />
            <input
              type="number"
              step="0.01"
              value={customLon}
              onChange={(e) => setCustomLon(e.target.value)}
              placeholder="Lon (-180..180)"
              aria-label="Longitude"
              className="rounded-lg border border-[#F5F2EA]/12 bg-[#0A1020] px-3 py-2 font-mono text-xs text-[#F5F2EA] focus:border-emerald-400/50 focus:outline-none"
            />
            <input
              type="number"
              step="0.5"
              value={customTz}
              onChange={(e) => setCustomTz(e.target.value)}
              placeholder="UTC offset (-12..14)"
              aria-label="UTC offset"
              className="rounded-lg border border-[#F5F2EA]/12 bg-[#0A1020] px-3 py-2 font-mono text-xs text-[#F5F2EA] focus:border-emerald-400/50 focus:outline-none"
            />
          </div>
        )}
      </Panel>

      {/* Selected City Inspector */}
      <div className="grid gap-4 lg:grid-cols-[1.25fr_1fr]">
        <Panel className="space-y-4 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#E5C76B]">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {isVi ? targetCity.countryVi : targetCity.countryEn} · UTC
                  {targetCity.tzOffset >= 0 ? `+${targetCity.tzOffset}` : targetCity.tzOffset}
                </span>
              </p>
              <h2
                data-testid="atlas-selected-city"
                className="mt-1 font-display text-2xl font-semibold text-[#F5F2EA] sm:text-3xl"
              >
                {cityLabel(targetCity, lang)}
              </h2>
            </div>
            <div className="flex items-center gap-2.5">
              <div className="rounded-xl border border-[#D4AF37]/35 bg-[#D4AF37]/10 px-3.5 py-2 text-right">
                <p className="text-[10.5px] uppercase tracking-wider text-slate-300">
                  {isVi ? 'Chỉ số đồng pha' : 'Alignment'}
                </p>
                <p
                  data-testid="atlas-alignment-score"
                  className="font-mono text-xl font-semibold tabular-nums text-[#F8E8B0]"
                >
                  {evaluation.alignmentScore}/100
                </p>
              </div>
              {targetCity.id !== 'custom' && (
                <button
                  type="button"
                  data-testid="atlas-save-btn"
                  onClick={(e) => toggleSaveCity(targetCity.id, e)}
                  className={`btn-ripple flex h-11 w-11 items-center justify-center rounded-xl border transition cursor-pointer ${
                    isSaved
                      ? 'border-[#D4AF37] bg-[#D4AF37]/25 text-[#F8E8B0]'
                      : 'border-[#F5F2EA]/15 bg-[#060913]/65 text-slate-300 hover:border-[#D4AF37]/45'
                  }`}
                  aria-label={isVi ? 'Lưu điểm đến' : 'Save destination'}
                >
                  <Bookmark className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3">
              <p className="text-[11px] text-slate-400">{isVi ? 'Giờ đồng hồ' : 'Clock Time'}</p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#F5F2EA]">
                {liveClocks.standardClock}
              </p>
            </div>
            <div className="rounded-xl border border-[#D4AF37]/25 bg-[#D4AF37]/[0.07] p-3">
              <p className="text-[11px] text-[#E5C76B]">{isVi ? 'Giờ Mặt Trời thật' : 'True Solar'}</p>
              <p
                data-testid="atlas-true-solar"
                className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#F8E8B0]"
              >
                {liveClocks.trueSolarClock}
              </p>
              <p className="font-mono text-[10px] text-slate-400">
                {evaluation.solar.totalSolarOffsetMin >= 0 ? '+' : ''}
                {evaluation.solar.totalSolarOffsetMin}m
              </p>
            </div>
            <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3">
              <p className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Plane className="h-3 w-3" aria-hidden="true" />
                {isVi ? 'Khoảng cách' : 'Distance'}
              </p>
              <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-[#F5F2EA]">
                {evaluation.distanceKm.toLocaleString()} km
              </p>
            </div>
            <div className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3">
              <p className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                <Compass className="h-3 w-3" aria-hidden="true" />
                {isVi ? 'Phương vị' : 'Bearing'}
              </p>
              <p className="mt-0.5 text-sm font-semibold text-emerald-200">
                {isVi ? evaluation.compass.labelVi : evaluation.compass.labelEn}
              </p>
              <p className="font-mono text-[10px] text-slate-400">
                {evaluation.bearingDeg}°
              </p>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div className="flex items-center gap-2.5 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/55 px-3.5 py-2.5 text-xs">
              <Sunrise className="h-4 w-4 text-amber-300" aria-hidden="true" />
              <div>
                <p className="text-slate-400">{isVi ? 'Bình minh' : 'Sunrise'}</p>
                <p className="font-mono font-semibold text-[#F5F2EA]">
                  {evaluation.solar.sunriseClock ?? '—'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/55 px-3.5 py-2.5 text-xs">
              <Sun className="h-4 w-4 text-[#E5C76B]" aria-hidden="true" />
              <div>
                <p className="text-slate-400">{isVi ? 'Chính Ngọ' : 'Solar Noon'}</p>
                <p className="font-mono font-semibold text-[#F8E8B0]">
                  {evaluation.solar.solarNoonClock}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2.5 rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/55 px-3.5 py-2.5 text-xs">
              <Sunset className="h-4 w-4 text-orange-300" aria-hidden="true" />
              <div>
                <p className="text-slate-400">{isVi ? 'Hoàng hôn' : 'Sunset'}</p>
                <p className="font-mono font-semibold text-[#F5F2EA]">
                  {evaluation.solar.sunsetClock ?? '—'}
                </p>
              </div>
            </div>
          </div>

          {/* Local Golden Windows */}
          <div className="rounded-xl border border-[#D4AF37]/20 bg-[#060913]/60 p-3.5 text-xs">
            <p className="font-medium text-[#E5C76B]">
              {isVi
                ? 'Khung giờ tập trung theo Mặt Trời bản địa:'
                : 'True-Solar Golden Focus Windows (local clock):'}
            </p>
            <p className="mt-1 font-mono text-sm text-[#F5F2EA]">
              {evaluation.solar.goldenWindowsLocal[0]} · {evaluation.solar.goldenWindowsLocal[1]}
            </p>
          </div>
        </Panel>

        {/* Bát Trạch + Astrocartography Detail */}
        <Panel className="space-y-4 p-5 sm:p-6">
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5C76B]">
              {isVi ? 'Phương hướng Bát Trạch' : 'Eight Mansions Alignment'}
            </p>
            <p className="text-sm font-semibold text-[#F5F2EA]">
              {evaluation.batTrachMatch.starName ?? (isVi ? 'Chưa có lá số' : 'No chart yet')}
            </p>
            <p className="text-xs leading-relaxed text-slate-300">
              {isVi ? evaluation.batTrachMatch.noteVi : evaluation.batTrachMatch.noteEn}
            </p>
          </div>

          <div className="border-t border-[#F5F2EA]/10 pt-4 space-y-2.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#E5C76B]">
              {isVi ? 'Đường Kinh Tuyến Thiên Văn (MC/IC)' : 'Nearest Planetary Meridians (MC/IC)'}
            </p>
            {evaluation.nearestMeridians.length === 0 ? (
              <p className="text-xs text-slate-400">
                {isVi
                  ? 'Nhập ngày, giờ sinh để vẽ 7 đường kinh tuyến Mặt Trời, Mặt Trăng, Sao Mộc, Sao Kim...'
                  : 'Enter birth date and hour to plot your 7 planetary MC/IC meridian lines.'}
              </p>
            ) : (
              evaluation.nearestMeridians.map((m) => (
                <div
                  key={`${m.planetId}_${m.lineType}`}
                  className="rounded-xl border border-[#F5F2EA]/10 bg-[#060913]/60 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold" style={{ color: m.colorHex }}>
                      {m.symbol} {isVi ? m.nameVi : m.nameEn} · {m.lineType}
                    </span>
                    <span className="font-mono tabular-nums text-slate-300">
                      Δ{m.distanceDeg}°
                    </span>
                  </div>
                  <p className="mt-1 text-slate-300">{isVi ? m.noteVi : m.noteEn}</p>
                </div>
              ))
            )}
          </div>

          <p className="text-[11px] text-slate-500">
            {isVi
              ? `Công thức minh bạch: Phương hướng ${evaluation.scoreBreakdown.directionPts} + Kinh tuyến ${evaluation.scoreBreakdown.meridianPts} + Đồng bộ giờ Mặt Trời ${evaluation.scoreBreakdown.solarSyncPts} (+12 nền).`
              : `Transparent breakdown: Direction ${evaluation.scoreBreakdown.directionPts} + Meridian ${evaluation.scoreBreakdown.meridianPts} + Solar Sync ${evaluation.scoreBreakdown.solarSyncPts} (+12 base).`}
          </p>
        </Panel>
      </div>

      {/* Global City Ranking Table */}
      <Panel className="space-y-4 p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h3 className="font-display text-lg font-semibold text-[#F5F2EA]">
            {isVi ? 'Xếp hạng 18 thành phố toàn cầu' : '18 Global Cities Ranking'}
          </h3>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isVi ? 'Tìm thành phố, quốc gia...' : 'Search city or country...'}
            aria-label={isVi ? 'Tìm thành phố' : 'Search city'}
            className="w-full rounded-xl border border-[#F5F2EA]/12 bg-[#060913]/75 px-3.5 py-2 text-xs text-[#F5F2EA] placeholder:text-slate-500 focus:border-[#D4AF37]/50 focus:outline-none sm:w-64"
          />
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {rankedCities.slice(0, 12).map((ev) => {
            const active = !useCustom && ev.city.id === targetCity.id;
            return (
              <button
                key={ev.city.id}
                type="button"
                onClick={() => {
                  setUseCustom(false);
                  setTargetCityId(ev.city.id);
                }}
                className={`tilt-luxury flex items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition cursor-pointer ${
                  active
                    ? 'border-[#D4AF37]/65 bg-[#111A2E]'
                    : 'border-[#F5F2EA]/10 bg-[#060913]/55 hover:border-[#D4AF37]/40'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#F5F2EA]">
                    {cityLabel(ev.city, lang)}
                  </p>
                  <p className="truncate text-[11px] text-slate-400">
                    {isVi ? ev.compass.labelVi : ev.compass.labelEn} ·{' '}
                    {ev.distanceKm.toLocaleString()} km
                  </p>
                </div>
                <span className="font-mono text-sm font-semibold tabular-nums text-[#F8E8B0]">
                  {ev.alignmentScore}
                </span>
              </button>
            );
          })}
        </div>
      </Panel>
    </div>
  );
}
