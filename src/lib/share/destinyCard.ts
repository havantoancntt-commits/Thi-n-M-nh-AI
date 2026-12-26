/**
 * Museum-grade 1080x1350 (4:5 portrait) Canvas PNG Card Renderer.
 * Generates ultra-sharp shareable Destiny Signature & Daily Pulse cards
 * strictly client-side with zero API keys and zero external dependencies.
 */

import type { BirthProfile, Language } from '../types';
import type { BatTuChart } from '../calculations/battu';
import type { TuViChart } from '../calculations/tuvi';
import type { NatalChart } from '../calculations/astrology';
import type { NumerologyReport } from '../calculations/numerology';
import { DAILY_MODE_META, type DailyPulseReport } from '../calculations/dailyPulse';

export type ShareCardVariant = 'signature' | 'daily';

export interface DestinyCardPayload {
  variant: ShareCardVariant;
  lang: Language;
  birth: BirthProfile | null;
  batTu: BatTuChart | null;
  tuVi: TuViChart | null;
  natal: NatalChart | null;
  numerology: NumerologyReport | null;
  dailyPulse: DailyPulseReport;
  verifiedCount?: number;
  brierScore?: number | null;
}

const W = 1080;
const H = 1350;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = test;
    }
  }
  if (current) lines.push(current);
  return lines;
}

function drawAstrolabeRings(ctx: CanvasRenderingContext2D, cx: number, cy: number, radius: number) {
  ctx.save();
  ctx.translate(cx, cy);

  // Outer dashed circle
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 12]);
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();

  // Middle solid ring
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(229, 199, 107, 0.16)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, radius * 0.84, 0, Math.PI * 2);
  ctx.stroke();

  // Inner celestial degree ticks
  for (let i = 0; i < 24; i += 1) {
    const a = (i * Math.PI * 2) / 24;
    const r0 = radius * (i % 2 === 0 ? 0.84 : 0.88);
    const r1 = radius * 0.94;
    ctx.strokeStyle = i % 6 === 0 ? 'rgba(248, 232, 176, 0.45)' : 'rgba(212, 175, 55, 0.22)';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * r1, Math.sin(a) * r1);
    ctx.stroke();
  }

  // Diagonal sacred meridian lines
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.08)';
  for (let i = 0; i < 4; i += 1) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * -radius * 0.72, Math.sin(a) * -radius * 0.72);
    ctx.lineTo(Math.cos(a) * radius * 0.72, Math.sin(a) * radius * 0.72);
    ctx.stroke();
  }

  ctx.restore();
}

export function renderDestinyCardToCanvas(
  canvas: HTMLCanvasElement,
  payload: DestinyCardPayload
): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isVi = payload.lang === 'vi';
  const isDaily = payload.variant === 'daily';

  // Background velvet obsidian canvas
  const bgGrad = ctx.createRadialGradient(W * 0.5, H * 0.14, 40, W * 0.5, H * 0.5, H * 0.85);
  bgGrad.addColorStop(0, '#141D36');
  bgGrad.addColorStop(0.45, '#090F20');
  bgGrad.addColorStop(1, '#04060D');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Subtle gold crown glow
  const glow = ctx.createRadialGradient(W * 0.5, 220, 20, W * 0.5, 220, 520);
  glow.addColorStop(0, 'rgba(212, 175, 55, 0.16)');
  glow.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Decorative astrolabe behind emblem
  drawAstrolabeRings(ctx, W * 0.5, isDaily ? 420 : 400, 310);

  // Subtle outer museum frame
  drawRoundedRect(ctx, 44, 44, W - 88, H - 88, 36);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.34)';
  ctx.lineWidth = 2;
  ctx.stroke();

  drawRoundedRect(ctx, 58, 58, W - 116, H - 116, 28);
  ctx.strokeStyle = 'rgba(245, 242, 234, 0.08)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Top Header Brand
  ctx.textAlign = 'center';
  ctx.fillStyle = '#E5C76B';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText('THIÊN MỆNH AI  ·  OMNI DESTINY INTELLIGENCE', W / 2, 126);

  ctx.fillStyle = 'rgba(203, 213, 225, 0.72)';
  ctx.font = '500 18px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(
    isDaily
      ? isVi
        ? `NHỊP NGÀY  ·  ${payload.dailyPulse.dateIso}`
        : `DAILY COSMIC PULSE  ·  ${payload.dailyPulse.dateIso}`
      : isVi
      ? 'BẢN MỆNH ĐA HỆ THỐNG  ·  ĐÔNG TÂY HỢP NHẤT'
      : 'MULTI-SYSTEM DESTINY SIGNATURE',
    W / 2,
    164
  );

  // Thin gold rule
  const ruleGrad = ctx.createLinearGradient(260, 0, W - 260, 0);
  ruleGrad.addColorStop(0, 'rgba(212,175,55,0)');
  ruleGrad.addColorStop(0.5, 'rgba(229,199,107,0.8)');
  ruleGrad.addColorStop(1, 'rgba(212,175,55,0)');
  ctx.strokeStyle = ruleGrad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(260, 198);
  ctx.lineTo(W - 260, 198);
  ctx.stroke();

  const ownerName =
    payload.birth?.fullName?.trim() || (isVi ? 'Bản thể Khám phá' : 'Cosmic Explorer');

  if (isDaily) {
    const pulse = payload.dailyPulse;
    const modeMeta = DAILY_MODE_META[pulse.mode];

    // Central score medallion
    ctx.fillStyle = '#0A1020';
    ctx.beginPath();
    ctx.arc(W / 2, 420, 134, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = modeMeta.accentColor;
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = modeMeta.accentColor;
    ctx.font = '600 92px "IBM Plex Mono", monospace';
    ctx.fillText(String(pulse.compositeScore), W / 2, 444);

    ctx.fillStyle = '#CBD5E1';
    ctx.font = '500 20px "IBM Plex Mono", monospace';
    ctx.fillText('/ 100 RHYTHM', W / 2, 486);

    ctx.fillStyle = '#F5F2EA';
    ctx.font = '600 58px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(isVi ? modeMeta.vi : modeMeta.en, W / 2, 626);

    ctx.fillStyle = '#E5C76B';
    ctx.font = '500 26px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText(
      `${ownerName}  ·  ${pulse.dayPillarCanChi}  ·  ${pulse.transitSunSign.symbol} ${isVi ? pulse.transitSunSign.nameVi : pulse.transitSunSign.nameEn}`,
      W / 2,
      678
    );

    // 3 Metric cards
    const cells = [
      {
        label: isVi ? 'NGÀY CAN CHI' : 'DAY PILLAR',
        val: pulse.dayPillarCanChi,
        sub: pulse.lunarDateLabel,
      },
      {
        label: isVi ? 'SỐ NGÀY' : 'DAY NUMBER',
        val: `#${pulse.personalDay ?? pulse.universalDay}`,
        sub: pulse.personalDay ? (isVi ? 'Cá nhân' : 'Personal') : (isVi ? 'Phổ quát' : 'Universal'),
      },
      {
        label: isVi ? 'GIỜ VÀNG' : 'GOLDEN HOURS',
        val: pulse.goldenWindows[0].timeRange,
        sub: `& ${pulse.goldenWindows[1].timeRange}`,
      },
    ];

    const cw = 290;
    const gap = 24;
    const startX = (W - (cw * 3 + gap * 2)) / 2;
    cells.forEach((cell, i) => {
      const x = startX + i * (cw + gap);
      drawRoundedRect(ctx, x, 742, cw, 168, 22);
      ctx.fillStyle = 'rgba(10, 16, 32, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = 'rgba(229, 199, 107, 0.85)';
      ctx.font = '600 16px "IBM Plex Mono", monospace';
      ctx.fillText(cell.label, x + cw / 2, 788);

      ctx.fillStyle = '#F5F2EA';
      ctx.font = '600 32px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(cell.val, x + cw / 2, 838);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '400 19px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText(cell.sub, x + cw / 2, 878);
    });

    // Quote block
    drawRoundedRect(ctx, 104, 962, W - 208, 200, 24);
    ctx.fillStyle = 'rgba(212, 175, 55, 0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.24)';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    ctx.fillStyle = '#F8E8B0';
    ctx.font = 'italic 500 31px "Cormorant Garamond", Georgia, serif';
    const qLines = wrapText(
      ctx,
      `“${isVi ? pulse.reflectionQuestionVi : pulse.reflectionQuestionEn}”`,
      W - 280
    );
    const qStartY = 1044 - (qLines.length - 1) * 18;
    qLines.slice(0, 3).forEach((line, idx) => {
      ctx.fillText(line, W / 2, qStartY + idx * 42);
    });
  } else {
    // Signature Card Mode
    const sunSign = payload.natal?.sunSign;
    const moonSign = payload.natal?.moonSign;
    const ascSign = payload.natal?.ascendant.sign;

    // Monogram emblem circle
    ctx.fillStyle = '#0A1020';
    ctx.beginPath();
    ctx.arc(W / 2, 400, 120, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#F8E8B0';
    ctx.font = '600 96px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(sunSign?.symbol || '☉', W / 2, 430);

    // Owner Name
    ctx.fillStyle = '#F5F2EA';
    ctx.font = '600 68px "Cormorant Garamond", Georgia, serif';
    ctx.fillText(ownerName, W / 2, 594);

    if (payload.birth) {
      ctx.fillStyle = '#E5C76B';
      ctx.font = '500 22px "IBM Plex Mono", monospace';
      ctx.fillText(
        `${String(payload.birth.day).padStart(2, '0')}.${String(payload.birth.month).padStart(2, '0')}.${payload.birth.year}  ·  ${payload.birth.birthPlace || 'Global'}`,
        W / 2,
        642
      );
    }

    // 2x2 Signature Matrix
    const cards = [
      {
        label: isVi ? 'BÁT TỰ NHẬT CHỦ' : 'DAY MASTER',
        value: payload.batTu
          ? `${payload.batTu.dayMaster.stemName} · ${payload.batTu.dayMaster.element}`
          : '—',
        sub: payload.batTu ? payload.batTu.dayMaster.strengthEstimate : isVi ? 'Chưa nhập' : 'Unset',
      },
      {
        label: isVi ? 'TỬ VI ĐẨU SỐ' : 'TU VI PALACE',
        value: payload.tuVi ? `${payload.tuVi.menhBranchName}` : '—',
        sub: payload.tuVi ? payload.tuVi.cucName : isVi ? 'Chưa nhập' : 'Unset',
      },
      {
        label: isVi ? 'CHIÊM TINH PHƯƠNG TÂY' : 'WESTERN BIG 3',
        value: sunSign ? `${sunSign.symbol} ${isVi ? sunSign.nameVi : sunSign.nameEn}` : '—',
        sub:
          moonSign && ascSign
            ? `☽ ${isVi ? moonSign.nameVi : moonSign.nameEn} · ↑ ${isVi ? ascSign.nameVi : ascSign.nameEn}`
            : '',
      },
      {
        label: isVi ? 'THẦN SỐ HỌC' : 'LIFE PATH',
        value: payload.numerology ? `#${payload.numerology.lifePath}` : '—',
        sub: payload.numerology
          ? isVi
            ? `Năm cá nhân ${payload.numerology.personalYear}`
            : `Personal Year ${payload.numerology.personalYear}`
          : '',
      },
    ];

    const cw = 428;
    const ch = 176;
    const gx = 28;
    const gy = 26;
    const sx = (W - (cw * 2 + gx)) / 2;
    const sy = 702;

    cards.forEach((c, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = sx + col * (cw + gx);
      const y = sy + row * (ch + gy);

      drawRoundedRect(ctx, x, y, cw, ch, 24);
      ctx.fillStyle = 'rgba(10, 16, 32, 0.88)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = 'rgba(229, 199, 107, 0.85)';
      ctx.font = '600 17px "IBM Plex Mono", monospace';
      ctx.fillText(c.label, x + cw / 2, y + 48);

      ctx.fillStyle = '#F5F2EA';
      ctx.font = '600 38px "Cormorant Garamond", Georgia, serif';
      ctx.fillText(c.value, x + cw / 2, y + 102);

      ctx.fillStyle = '#94A3B8';
      ctx.font = '400 20px "Be Vietnam Pro", system-ui, sans-serif';
      ctx.fillText(c.sub, x + cw / 2, y + 144);
    });

    // Empirical Calibration Footer Badge
    const verified = payload.verifiedCount ?? 0;
    const badgeText =
      verified > 0 && payload.brierScore !== null && payload.brierScore !== undefined
        ? isVi
          ? `SHA-256 Ledger · ${verified} dự báo xác minh · Brier ${payload.brierScore.toFixed(3)}`
          : `SHA-256 Ledger · ${verified} verified · Brier ${payload.brierScore.toFixed(3)}`
        : isVi
        ? 'ODF Methodology · Đông – Tây · Tâm lý Big Five · Sổ cái SHA-256'
        : 'ODF Methodology · East–West · Big Five · SHA-256 Ledger';

    ctx.fillStyle = '#E5C76B';
    ctx.font = '500 20px "IBM Plex Mono", monospace';
    ctx.fillText(badgeText, W / 2, 1140);
  }

  // Footer Attribution & Domain
  ctx.fillStyle = 'rgba(245, 242, 234, 0.85)';
  ctx.font = '600 24px "Cormorant Garamond", Georgia, serif';
  ctx.fillText('thienmenhai.vercel.app', W / 2, 1228);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
  ctx.font = '400 17px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(
    isVi
      ? 'Sáng lập & Kiến trúc bởi Giáo Sư – Prof.TOAN  ·  Tự chiêm nghiệm & Xác suất'
      : 'Founded & Architected by Prof.TOAN  ·  Symbolic Reflection & Probability',
    W / 2,
    1264
  );
}
