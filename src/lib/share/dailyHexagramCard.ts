/**
 * Museum-grade 1080x1350 (4:5 portrait) Canvas PNG Share Card Renderer
 * for the Daily One-Cast I Ching Ritual ("Quẻ Kinh Dịch Hôm Nay").
 * Strictly client-side, zero API keys, zero external dependencies.
 */

import type { Language } from '../types';
import {
  getDailyHexagramInsight,
  type DailyHexagramRecord,
} from '../calculations/dailyHexagram';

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

export function renderDailyHexagramCardToCanvas(
  canvas: HTMLCanvasElement,
  record: DailyHexagramRecord,
  lang: Language,
  ownerName?: string
): void {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const isVi = lang === 'vi';
  const p = record.result.primaryHexagram;
  const t = record.result.transformedHexagram;
  const moving = new Set(record.result.movingLineIndices);
  const insight = getDailyHexagramInsight(record.result);

  // Obsidian Velvet Background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0B1224');
  bg.addColorStop(0.5, '#060913');
  bg.addColorStop(1, '#04070F');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Soft golden aura behind hexagram centerpiece
  const centerY = 582;
  const glow = ctx.createRadialGradient(W / 2, centerY, 36, W / 2, centerY, 440);
  glow.addColorStop(0, 'rgba(212, 175, 55, 0.22)');
  glow.addColorStop(0.5, 'rgba(155, 140, 194, 0.06)');
  glow.addColorStop(1, 'rgba(6, 9, 19, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, H);

  // Outer brass frame
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.42)';
  ctx.lineWidth = 2;
  drawRoundedRect(ctx, 42, 42, W - 84, H - 84, 34);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(212, 175, 55, 0.14)';
  ctx.lineWidth = 1;
  drawRoundedRect(ctx, 56, 56, W - 112, H - 112, 26);
  ctx.stroke();

  // Concentric astrolabe rings centered cleanly around the 6 hexagram lines
  ctx.save();
  ctx.translate(W / 2, centerY);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.18)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([6, 10]);
  ctx.beginPath();
  ctx.arc(0, 0, 174, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(229, 199, 107, 0.12)';
  ctx.beginPath();
  ctx.arc(0, 0, 152, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Header Brand & Date
  ctx.textAlign = 'center';
  ctx.fillStyle = '#E5C76B';
  ctx.font = '600 22px "IBM Plex Mono", monospace';
  ctx.fillText(
    isVi ? 'THIÊN MỆNH AI · MỘT QUẺ MỖI NGÀY' : 'THIÊN MỆNH AI · DAILY I CHING RITUAL',
    W / 2,
    120
  );

  ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
  ctx.font = '500 24px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(
    `${record.dateIso}  ·  ${record.lunarDateLabel}  ·  ${record.dayPillarCanChi}`,
    W / 2,
    164
  );

  if (ownerName) {
    ctx.fillStyle = 'rgba(148, 163, 184, 0.9)';
    ctx.font = '400 22px "Be Vietnam Pro", system-ui, sans-serif';
    ctx.fillText(isVi ? `Dành riêng cho ${ownerName}` : `Cast for ${ownerName}`, W / 2, 200);
  }

  // Primary Hexagram Title
  ctx.fillStyle = '#D4AF37';
  ctx.font = '600 25px "IBM Plex Mono", monospace';
  ctx.fillText(
    `${isVi ? 'QUẺ CHỦ' : 'PRIMARY'} · #${String(p.number).padStart(2, '0')}`,
    W / 2,
    264
  );

  ctx.fillStyle = '#F5F2EA';
  ctx.font = '600 70px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(isVi ? p.nameVi : p.nameEn, W / 2, 336);

  ctx.fillStyle = 'rgba(203, 213, 225, 0.88)';
  ctx.font = '400 25px "Be Vietnam Pro", system-ui, sans-serif';
  ctx.fillText(
    `${p.upperTrigram.symbol} ${isVi ? p.upperTrigram.nameVi : p.upperTrigram.nameEn}  /  ${p.lowerTrigram.symbol} ${isVi ? p.lowerTrigram.nameVi : p.lowerTrigram.nameEn}`,
    W / 2,
    378
  );

  // Draw 6 Illuminated Hexagram Lines centered vertically at centerY (bottom Hào 1 -> top Hào 6)
  const lineW = 240;
  const lineH = 18;
  const gapY = 32;
  const blockH = gapY * 5 + lineH;
  const startBottomY = centerY + blockH / 2 - lineH;
  for (let idx = 0; idx < 6; idx += 1) {
    const bit = p.bits[idx]; // 1=Yang, 0=Yin
    const isMoving = moving.has(idx + 1);
    const y = startBottomY - idx * gapY;
    const xLeft = W / 2 - lineW / 2;

    ctx.save();
    if (isMoving) {
      ctx.shadowColor = 'rgba(248, 232, 176, 0.78)';
      ctx.shadowBlur = 18;
      ctx.fillStyle = '#F8E8B0';
    } else {
      ctx.fillStyle = '#D4AF37';
    }

    if (bit === '1') {
      drawRoundedRect(ctx, xLeft, y, lineW, lineH, 6);
      ctx.fill();
    } else {
      const segW = (lineW - 38) / 2;
      drawRoundedRect(ctx, xLeft, y, segW, lineH, 6);
      ctx.fill();
      drawRoundedRect(ctx, xLeft + segW + 38, y, segW, lineH, 6);
      ctx.fill();
    }

    // Small moving orb marker on the right
    if (isMoving) {
      ctx.beginPath();
      ctx.arc(xLeft + lineW + 22, y + lineH / 2, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#F8E8B0';
      ctx.fill();
    }
    ctx.restore();
  }

  // Divider hairline
  const divGrad = ctx.createLinearGradient(180, 0, W - 180, 0);
  divGrad.addColorStop(0, 'rgba(212, 175, 55, 0)');
  divGrad.addColorStop(0.5, 'rgba(229, 199, 107, 0.55)');
  divGrad.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.strokeStyle = divGrad;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(180, 796);
  ctx.lineTo(W - 180, 796);
  ctx.stroke();

  // Motto Label & Quote
  ctx.fillStyle = '#E5C76B';
  ctx.font = '600 21px "IBM Plex Mono", monospace';
  ctx.fillText(isVi ? 'LỜI RĂN HÔM NAY' : 'DAILY REFLECTION', W / 2, 848);

  ctx.fillStyle = '#F5F2EA';
  ctx.font = 'italic 500 42px "Cormorant Garamond", Georgia, serif';
  const mottoLines = wrapText(ctx, `“${isVi ? insight.mottoVi : insight.mottoEn}”`, W - 200);
  let textY = 912;
  for (const line of mottoLines.slice(0, 4)) {
    ctx.fillText(line, W / 2, textY);
    textY += 56;
  }

  // Transformation footer pill-free line
  ctx.fillStyle = 'rgba(203, 213, 225, 0.85)';
  ctx.font = '400 24px "Be Vietnam Pro", system-ui, sans-serif';
  const shiftLine =
    moving.size > 0
      ? isVi
        ? `Chuyển hóa: ${p.nameVi}  →  ${t.nameVi} (#${t.number})`
        : `Shift: ${p.nameEn}  →  ${t.nameEn} (#${t.number})`
      : isVi
      ? `Quẻ tĩnh · ${p.theme}`
      : `Still hexagram · ${p.theme}`;
  const shiftLines = wrapText(ctx, shiftLine, W - 200);
  ctx.fillText(shiftLines[0], W / 2, 1152);

  // Subtle provenance footer
  ctx.fillStyle = 'rgba(148, 163, 184, 0.72)';
  ctx.font = '400 20px "IBM Plex Mono", monospace';
  ctx.fillText('SYMBOLIC · PROF.TOAN · thienmenhai.vercel.app', W / 2, 1246);
}
