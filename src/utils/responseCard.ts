import type { ProfileThemeId } from '../types';
import { getThemePreset } from './themes';

function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) break;
    }
  }
  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    const last = lines[maxLines - 1];
    lines[maxLines - 1] = last.length > 3 ? `${last.slice(0, last.length - 3)}...` : `${last}...`;
  }
  return lines;
}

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

export interface ResponseCardPayload {
  question: string;
  response: string;
  username: string;
  displayName: string;
  theme: ProfileThemeId;
  aspect?: 'story' | 'square';
}

export function renderResponseCardToDataUrl(payload: ResponseCardPayload): string {
  const isStory = (payload.aspect || 'story') === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const theme = getThemePreset(payload.theme);

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, theme.canvasStops[0]);
  bg.addColorStop(1, theme.canvasStops[1]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Subtle ambient light shape
  const radial = ctx.createRadialGradient(width * 0.85, height * 0.15, 20, width * 0.85, height * 0.15, width * 0.7);
  radial.addColorStop(0, 'rgba(255,255,255,0.14)');
  radial.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = radial;
  ctx.fillRect(0, 0, width, height);

  // Center card dimensions
  const cardMarginX = 96;
  const cardW = width - cardMarginX * 2;
  const cardX = cardMarginX;
  const cardH = isStory ? 760 : 620;
  const cardY = isStory ? 440 : 170;

  // Header band inside card
  const headerH = isStory ? 180 : 148;

  // Soft shadow behind card
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 48;
  ctx.shadowOffsetY = 24;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.fillStyle = theme.canvasCardBg;
  ctx.fill();
  ctx.restore();

  // Clip card interior
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 48);
  ctx.clip();

  const headerGrad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerH);
  headerGrad.addColorStop(0, theme.canvasStops[0]);
  headerGrad.addColorStop(1, theme.canvasStops[1]);
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cardX, cardY, cardW, headerH);

  // Subtle divider bar
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(cardX, cardY + headerH - 2, cardW, 2);

  // Prompt label
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '600 30px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Anonymous message', width / 2, cardY + headerH * 0.44);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 36px "Bricolage Grotesque", system-ui, sans-serif';
  ctx.fillText(`to @${payload.username}`, width / 2, cardY + headerH * 0.76);

  // Question text
  ctx.fillStyle = theme.canvasText;
  const qFontSize = payload.question.length > 140 ? 40 : payload.question.length > 70 ? 48 : 56;
  ctx.font = `700 ${qFontSize}px "Bricolage Grotesque", system-ui, sans-serif`;
  const qLines = wrapText(ctx, payload.question, cardW - 120, 6);
  const lineHeight = qFontSize * 1.28;
  const qStartY = cardY + headerH + (cardH - headerH - qLines.length * lineHeight) / 2 + qFontSize * 0.8;

  qLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, qStartY + idx * lineHeight);
  });
  ctx.restore();

  // Response block below card
  const respY = cardY + cardH + (isStory ? 96 : 62);
  ctx.fillStyle = 'rgba(255,255,255,0.78)';
  ctx.font = '600 28px "Plus Jakarta Sans", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${payload.displayName} replied`, width / 2, respY);

  const rText = payload.response.trim();
  ctx.fillStyle = '#FFFFFF';
  const rFontSize = rText.length > 140 ? 38 : rText.length > 70 ? 44 : 52;
  ctx.font = `600 ${rFontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
  const rLines = wrapText(ctx, rText, cardW, 5);
  const rLineHeight = rFontSize * 1.32;
  rLines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, respY + 64 + idx * rLineHeight);
  });

  // Footer mark
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '500 28px "JetBrains Mono", monospace';
  ctx.fillText(`hushdrop.app/${payload.username}`, width / 2, height - (isStory ? 110 : 52));

  return canvas.toDataURL('image/png');
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
