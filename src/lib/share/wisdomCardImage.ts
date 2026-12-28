/**
 * Generates a crisp 1080x1350 obsidian & champagne-gold PNG image for the
 * Daily Mindfulness Wisdom Card ("Thông điệp Tỉnh thức") so users can share
 * directly on Zalo, Facebook, or Messenger with one tap.
 */

import type { Language } from '../types';
import { formatElementLabel, type DailyWisdomCard } from '../calculations/eveningReflection';

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

export function renderWisdomCardPng(
  card: DailyWisdomCard,
  dayPillarCanChi: string,
  lang: Language
): Blob | null {
  if (typeof document === 'undefined') return null;
  const width = 1080;
  const height = 1350;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  // Deep obsidian celestial backdrop
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#0E162B');
  bg.addColorStop(0.55, '#070B16');
  bg.addColorStop(1, '#04060D');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle radial warm halo
  const halo = ctx.createRadialGradient(width / 2, 340, 20, width / 2, 340, 520);
  halo.addColorStop(0, 'rgba(212, 175, 55, 0.16)');
  halo.addColorStop(1, 'rgba(212, 175, 55, 0)');
  ctx.fillStyle = halo;
  ctx.fillRect(0, 0, width, height);

  // Outer refined hairline frame
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 56, width - 112, height - 112);

  // Inner concentric meridian arc motif (subtle)
  ctx.strokeStyle = 'rgba(248, 232, 176, 0.1)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(width / 2, 320, 170, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width / 2, 320, 120, 0, Math.PI * 2);
  ctx.stroke();

  const isVi = lang === 'vi';
  ctx.textAlign = 'center';

  // Brand header
  ctx.fillStyle = '#E5C76B';
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('THIÊN MỆNH AI', width / 2, 148);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.font = '400 22px "Plus Jakarta Sans", system-ui, sans-serif';
  const metaLine = `${card.dateIso}  ·  ${dayPillarCanChi}  ·  ${formatElementLabel(card.element, lang)}`;
  ctx.fillText(metaLine, width / 2, 198);

  // Delicate separator
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(width / 2 - 90, 242);
  ctx.lineTo(width / 2 + 90, 242);
  ctx.stroke();

  // Title
  const title = isVi ? card.titleVi : card.titleEn;
  ctx.fillStyle = '#F8E8B0';
  ctx.font = '600 60px "Cormorant Garamond", Georgia, serif';
  const titleLines = wrapCanvasText(ctx, title, width - 220);
  let y = 395;
  for (const line of titleLines) {
    ctx.fillText(line, width / 2, y);
    y += 76;
  }

  // Main reflection message
  y += 34;
  ctx.fillStyle = '#F5F2EA';
  ctx.font = '400 36px "Plus Jakarta Sans", system-ui, sans-serif';
  const message = isVi ? card.messageVi : card.messageEn;
  const msgLines = wrapCanvasText(ctx, message, width - 240);
  for (const line of msgLines) {
    ctx.fillText(line, width / 2, y);
    y += 58;
  }

  // Practice block
  y += 56;
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.28)';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 140, y);
  ctx.lineTo(width / 2 + 140, y);
  ctx.stroke();
  y += 58;

  ctx.fillStyle = '#E5C76B';
  ctx.font = '600 24px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText(isVi ? 'Thực hành 1 phút' : 'One-minute practice', width / 2, y);
  y += 48;

  ctx.fillStyle = 'rgba(226, 232, 240, 0.9)';
  ctx.font = '400 30px "Plus Jakarta Sans", system-ui, sans-serif';
  const practiceLines = wrapCanvasText(
    ctx,
    isVi ? card.practiceVi : card.practiceEn,
    width - 260
  );
  for (const line of practiceLines) {
    ctx.fillText(line, width / 2, y);
    y += 46;
  }

  // Blessing footer
  const blessing = isVi ? card.blessingVi : card.blessingEn;
  ctx.fillStyle = 'rgba(248, 232, 176, 0.88)';
  ctx.font = 'italic 30px "Cormorant Garamond", Georgia, serif';
  ctx.fillText(blessing, width / 2, height - 186);

  ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
  ctx.font = '400 22px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.fillText('thienmenhai.vercel.app  ·  Prof.TOAN', width / 2, height - 118);

  const dataUrl = canvas.toDataURL('image/png');
  const binStr = atob(dataUrl.split(',')[1]);
  const bytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    bytes[i] = binStr.charCodeAt(i);
  }
  return new Blob([bytes], { type: 'image/png' });
}

export function downloadWisdomCardPng(
  card: DailyWisdomCard,
  dayPillarCanChi: string,
  lang: Language
): boolean {
  const blob = renderWisdomCardPng(card, dayPillarCanChi, lang);
  if (!blob) return false;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `thien-menh-thong-diep-${card.dateIso}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
