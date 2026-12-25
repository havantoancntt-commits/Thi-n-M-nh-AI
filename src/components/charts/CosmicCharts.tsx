import React, { useState } from 'react';
import type { NatalChart } from '../../lib/calculations/astrology';
import type { FiveElement } from '../../lib/calculations/calendar';
import type { CalibrationBin } from '../../lib/forecast/metrics';
import type { KnowledgeEdge, KnowledgeNode } from '../../lib/types';

export function NatalWheelSVG({ chart }: { chart: NatalChart }) {
  const cx = 210;
  const cy = 210;
  const rOuter = 190;
  const rSignInner = 156;
  const rPlanet = 128;
  const rInner = 92;

  const toXY = (lonDeg: number, radius: number) => {
    // Rotate so Ascendant sits near left horizon (180°)
    const angleDeg = 180 - (lonDeg - chart.ascendant.longitude);
    const rad = (angleDeg * Math.PI) / 180;
    return { x: cx + radius * Math.cos(rad), y: cy + radius * Math.sin(rad) };
  };

  const signs = ['♈', '♉', '♊', '♋', '♌', '♍', '♎', '♏', '♐', '♑', '♒', '♓'];

  return (
    <svg
      viewBox="0 0 420 420"
      className="mx-auto w-full max-w-[420px] select-none"
      role="img"
      aria-label={`Natal Chart: Mặt Trời ${chart.sunSign.nameVi}, Mặt Trăng ${chart.moonSign.nameVi}, Cung Mọc ${chart.ascendant.sign.nameVi}`}
    >
      <circle cx={cx} cy={cy} r={rOuter} fill="#060913" stroke="#D4AF37" strokeOpacity="0.45" strokeWidth="1.2" />
      <circle cx={cx} cy={cy} r={rSignInner} fill="#0A1020" stroke="#D4AF37" strokeOpacity="0.3" strokeWidth="1" />
      <circle cx={cx} cy={cy} r={rInner} fill="#060913" stroke="#9B8CC2" strokeOpacity="0.25" strokeWidth="1" />

      {/* 12 Zodiac Sign Dividers */}
      {signs.map((sym, idx) => {
        const startLon = idx * 30;
        const p1 = toXY(startLon, rOuter);
        const p2 = toXY(startLon, rInner);
        const mid = toXY(startLon + 15, (rOuter + rSignInner) / 2);
        return (
          <g key={sym}>
            <line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#D4AF37" strokeOpacity="0.16" strokeWidth="1" />
            <text
              x={mid.x}
              y={mid.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#E5C76B"
              fontSize="14"
              opacity="0.88"
            >
              {sym}
            </text>
          </g>
        );
      })}

      {/* Major Aspect Chords */}
      {chart.aspects.slice(0, 10).map((asp, i) => {
        const pa = chart.planets.find((p) => p.nameVi === asp.planetA);
        const pb = chart.planets.find((p) => p.nameVi === asp.planetB);
        if (!pa || !pb) return null;
        const a = toXY(pa.longitude, rInner - 2);
        const b = toXY(pb.longitude, rInner - 2);
        const stroke =
          asp.nature === 'Hài hòa'
            ? '#6EE7B7'
            : asp.nature === 'Thử thách'
            ? '#E5C76B'
            : '#9B8CC2';
        return (
          <line
            key={`${asp.planetA}-${asp.planetB}-${i}`}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={stroke}
            strokeOpacity="0.45"
            strokeWidth={asp.orb < 2 ? 1.4 : 0.9}
          />
        );
      })}

      {/* ASC / MC Horizon markers */}
      <line x1={cx - rOuter} y1={cy} x2={cx - rInner} y2={cy} stroke="#E5C76B" strokeWidth="1.8" />
      <text x={cx - rOuter + 6} y={cy - 8} fill="#E5C76B" fontSize="10" fontFamily="IBM Plex Mono, monospace">
        ASC
      </text>

      {/* Planets */}
      {chart.planets.map((p, idx) => {
        const radius = rPlanet - (idx % 2) * 16;
        const pt = toXY(p.longitude, radius);
        return (
          <g key={p.id}>
            <circle cx={pt.x} cy={pt.y} r="10.5" fill="#0F172A" stroke="#D4AF37" strokeOpacity="0.65" strokeWidth="1" />
            <text
              x={pt.x}
              y={pt.y}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#F5F2EA"
              fontSize="11"
            >
              {p.symbol}
            </text>
          </g>
        );
      })}

      <text x={cx} y={cy - 6} textAnchor="middle" fill="#E5C76B" fontSize="11" fontFamily="Cormorant Garamond, serif">
        {chart.sunSign.nameVi}
      </text>
      <text x={cx} y={cy + 10} textAnchor="middle" fill="#94A3B8" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
        {chart.ascendant.sign.nameEn} ASC
      </text>
    </svg>
  );
}

export function ElementBalanceChart({
  distribution,
}: {
  distribution: Record<FiveElement, number>;
}) {
  const colors: Record<FiveElement, string> = {
    Mộc: '#6EE7B7',
    Hỏa: '#F87171',
    Thổ: '#E5C76B',
    Kim: '#E2E8F0',
    Thủy: '#60A5FA',
  };
  const entries = (['Mộc', 'Hỏa', 'Thổ', 'Kim', 'Thủy'] as FiveElement[]).map((k) => ({
    el: k,
    val: distribution[k] ?? 0,
  }));
  const maxVal = Math.max(3, ...entries.map((e) => e.val));
  const total = entries.reduce((a, b) => a + b.val, 0) || 1;

  return (
    <div className="space-y-3" role="list" aria-label="Phân bố Ngũ Hành">
      {entries.map((item) => {
        const pct = Math.round((item.val / total) * 100);
        const barW = Math.round((item.val / maxVal) * 100);
        return (
          <div key={item.el} role="listitem" className="space-y-1">
            <div className="flex items-center justify-between text-xs">
              <span className="font-medium text-[#F5F2EA]">{item.el}</span>
              <span className="font-mono tabular-nums text-slate-300">
                {item.val.toFixed(2)} ({pct}%)
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-800/80">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{ width: `${barW}%`, backgroundColor: colors[item.el] }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CalibrationChartSVG({ bins }: { bins: CalibrationBin[] }) {
  const pad = 42;
  const w = 360;
  const h = 250;
  const plotW = w - pad * 2;
  const plotH = h - pad * 1.6;
  const toX = (p: number) => pad + p * plotW;
  const toY = (p: number) => h - pad + 12 - p * plotH;

  const activeBins = bins.filter((b) => b.count > 0);

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="w-full max-w-[440px]"
      role="img"
      aria-label="Biểu đồ hiệu chuẩn xác suất (Calibration Reliability Diagram)"
    >
      {/* Grid lines */}
      {[0, 0.25, 0.5, 0.75, 1].map((t) => (
        <g key={t}>
          <line x1={toX(0)} y1={toY(t)} x2={toX(1)} y2={toY(t)} stroke="#F5F2EA" strokeOpacity="0.08" strokeWidth="1" />
          <text x={pad - 8} y={toY(t) + 3} textAnchor="end" fill="#94A3B8" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
            {Math.round(t * 100)}%
          </text>
          <text x={toX(t)} y={h - 14} textAnchor="middle" fill="#94A3B8" fontSize="9.5" fontFamily="IBM Plex Mono, monospace">
            {Math.round(t * 100)}%
          </text>
        </g>
      ))}
      {/* Ideal calibration line y = x */}
      <line
        x1={toX(0)}
        y1={toY(0)}
        x2={toX(1)}
        y2={toY(1)}
        stroke="#D4AF37"
        strokeDasharray="4 4"
        strokeOpacity="0.7"
        strokeWidth="1.2"
      />
      {/* Actual curve */}
      {activeBins.length > 1 && (
        <polyline
          fill="none"
          stroke="#7DD3FC"
          strokeWidth="2"
          points={activeBins.map((b) => `${toX(b.meanPredicted)},${toY(b.observedFrequency)}`).join(' ')}
        />
      )}
      {activeBins.map((b) => (
        <g key={b.binLabel}>
          <circle cx={toX(b.meanPredicted)} cy={toY(b.observedFrequency)} r={Math.min(8, 3.5 + b.count)} fill="#7DD3FC" stroke="#060913" strokeWidth="1.5" />
        </g>
      ))}
      <text x={w / 2} y={14} textAnchor="middle" fill="#E5C76B" fontSize="10.5" fontFamily="IBM Plex Mono, monospace">
        Đường chéo nét đứt: hiệu chuẩn lý tưởng
      </text>
    </svg>
  );
}

export function KnowledgeGraphSVG({
  nodes,
  edges,
}: {
  nodes: KnowledgeNode[];
  edges: KnowledgeEdge[];
}) {
  const [selected, setSelected] = useState<KnowledgeNode | null>(nodes[0] ?? null);
  const w = 640;
  const h = 340;
  const cx = w / 2;
  const cy = h / 2;

  const positions = new Map<string, { x: number; y: number }>();
  nodes.forEach((n, idx) => {
    if (n.id === 'user') {
      positions.set(n.id, { x: cx, y: cy });
    } else {
      const others = nodes.filter((x) => x.id !== 'user');
      const oi = others.findIndex((x) => x.id === n.id);
      const angle = (oi / Math.max(1, others.length)) * Math.PI * 2 - Math.PI / 2;
      const rx = 225;
      const ry = 122;
      positions.set(n.id, { x: cx + rx * Math.cos(angle), y: cy + ry * Math.sin(angle) });
    }
    void idx;
  });

  const colorByClass: Record<KnowledgeNode['epistemicClass'], string> = {
    VERIFIED: '#6EE7B7',
    PROBABILISTIC: '#7DD3FC',
    SYMBOLIC: '#E5C76B',
    HYPOTHESIS: '#C4B5FD',
    UNKNOWN: '#94A3B8',
  };

  return (
    <div className="space-y-4">
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="w-full rounded-xl border border-[#F5F2EA]/10 bg-[#060913]"
        role="img"
        aria-label="Destiny Knowledge Graph liên kết các nguồn dữ liệu và dự báo"
      >
        {edges.map((e) => {
          const s = positions.get(e.source);
          const t = positions.get(e.target);
          if (!s || !t) return null;
          return (
            <line
              key={e.id}
              x1={s.x}
              y1={s.y}
              x2={t.x}
              y2={t.y}
              stroke="#D4AF37"
              strokeOpacity="0.22"
              strokeWidth="1"
            />
          );
        })}
        {nodes.map((n) => {
          const pos = positions.get(n.id);
          if (!pos) return null;
          const active = selected?.id === n.id;
          const col = colorByClass[n.epistemicClass];
          return (
            <g
              key={n.id}
              onClick={() => setSelected(n)}
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`Node ${n.label}`}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') setSelected(n);
              }}
            >
              <circle
                cx={pos.x}
                cy={pos.y}
                r={n.id === 'user' ? 24 : 14}
                fill="#0F172A"
                stroke={col}
                strokeWidth={active ? 2.6 : 1.4}
              />
              <text
                x={pos.x}
                y={pos.y + (n.id === 'user' ? 38 : 26)}
                textAnchor="middle"
                fill="#F5F2EA"
                fontSize="10"
              >
                {n.label.length > 22 ? `${n.label.slice(0, 21)}…` : n.label}
              </text>
            </g>
          );
        })}
      </svg>
      {selected && (
        <div className="rounded-xl border border-[#D4AF37]/20 bg-[#0F172A]/70 p-4 text-sm">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
            <span className="font-medium text-[#E5C76B]">{selected.type}</span>
            <span aria-hidden="true">·</span>
            <span>{selected.epistemicClass}</span>
          </div>
          <p className="mt-1 font-medium text-[#F5F2EA]">{selected.label}</p>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">{selected.detail}</p>
        </div>
      )}
    </div>
  );
}
