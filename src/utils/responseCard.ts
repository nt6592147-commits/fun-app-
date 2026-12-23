import type { ProfileThemeId } from '../types';
import { getThemePreset } from './themes';
import { formatQuotedCardText, wrapParagraphsWithHardBreak } from './replyShare';
import { getShareCardTheme } from './shareCardGenerator';

export interface ResponseCardPayload {
  question: string;
  response: string;
  username: string;
  displayName: string;
  theme: ProfileThemeId;
  shareThemeId?: string;
  aspect?: 'story' | 'square';
  personalUrl?: string;
}

interface PaletteStops {
  bgStops: [string, string, string];
  glowA: string;
  glowB: string;
  glowC: string;
  headerStops: [string, string];
  replyAccent: string;
}

function getPaletteFromShareTheme(shareThemeId: string): PaletteStops {
  const t = getShareCardTheme(shareThemeId);
  const replyAccentMap: Record<string, string> = {
    'whisper-aurora': '#FBCFE8',
    'hushdrop-aurora': '#FBCFE8',
    'violet-blue': '#BAE6FD',
    'plum-dusk': '#FDE68A',
    'midnight-ink': '#C7D2FE',
    'emerald-night': '#99F6E4',
  };
  return {
    bgStops: t.bgStops,
    glowA: t.glowA,
    glowB: t.glowB,
    glowC: t.glowC || 'rgba(139, 92, 246, 0.45)',
    headerStops: [t.linkIconStart, t.linkIconEnd],
    replyAccent: replyAccentMap[t.id] || '#FBCFE8',
  };
}

function getVibrantCardPalette(theme: ProfileThemeId, shareThemeId?: string): PaletteStops {
  if (shareThemeId) {
    return getPaletteFromShareTheme(shareThemeId);
  }
  switch (theme) {
    case 'midnight':
      return {
        bgStops: ['#0B0A1F', '#1E1B4B', '#4C1D95'],
        glowA: 'rgba(99, 102, 241, 0.56)',
        glowB: 'rgba(236, 72, 153, 0.44)',
        glowC: 'rgba(56, 189, 248, 0.36)',
        headerStops: ['#312E81', '#5B21B6'],
        replyAccent: '#A5B4FC',
      };
    case 'lavender':
      return {
        bgStops: ['#4F46E5', '#7C3AED', '#EC4899'],
        glowA: 'rgba(196, 181, 253, 0.62)',
        glowB: 'rgba(244, 114, 182, 0.54)',
        glowC: 'rgba(56, 189, 248, 0.48)',
        headerStops: ['#6366F1', '#9333EA'],
        replyAccent: '#F5D0FE',
      };
    case 'sunset':
      return {
        bgStops: ['#581C87', '#A21CAF', '#E11D48'],
        glowA: 'rgba(253, 186, 116, 0.48)',
        glowB: 'rgba(244, 114, 182, 0.58)',
        glowC: 'rgba(139, 92, 246, 0.42)',
        headerStops: ['#9333EA', '#BE123C'],
        replyAccent: '#FDE68A',
      };
    case 'obsidian':
      return {
        bgStops: ['#0F0D18', '#1E1B2E', '#4C1D95'],
        glowA: 'rgba(139, 92, 246, 0.52)',
        glowB: 'rgba(236, 72, 153, 0.38)',
        glowC: 'rgba(56, 189, 248, 0.30)',
        headerStops: ['#1E1B2E', '#5B21B6'],
        replyAccent: '#DDD6FE',
      };
    case 'violet':
    default:
      return {
        bgStops: ['#3B1D8F', '#6D28D9', '#DB2777'],
        glowA: 'rgba(56, 189, 248, 0.52)',
        glowB: 'rgba(236, 72, 153, 0.62)',
        glowC: 'rgba(139, 92, 246, 0.52)',
        headerStops: ['#5B21B6', '#C026D3'],
        replyAccent: '#FBCFE8',
      };
  }
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawAmbientOrb(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  x: number,
  y: number,
  radius: number,
  color: string
) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(0.55, color.replace(/[\d.]+\)$/, '0.18)'));
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);
}

function fitDynamicText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number,
  maxLines: number,
  initialSize: number,
  minSize: number,
  lineHeightFactor: number,
  weight: string,
  family: string
): { lines: string[]; fontSize: number; lineHeight: number } {
  let fontSize = initialSize;
  while (fontSize >= minSize) {
    ctx.font = `${weight} ${fontSize}px ${family}`;
    const lineHeight = Math.round(fontSize * lineHeightFactor);
    const lines = wrapParagraphsWithHardBreak(text, maxWidth, (s) => ctx.measureText(s).width);
    if (lines.length <= maxLines && lines.length * lineHeight <= maxHeight) {
      return { lines, fontSize, lineHeight };
    }
    fontSize -= 2;
  }

  ctx.font = `${weight} ${minSize}px ${family}`;
  const lineHeight = Math.round(minSize * lineHeightFactor);
  const allLines = wrapParagraphsWithHardBreak(text, maxWidth, (s) => ctx.measureText(s).width);
  const allowedLines = Math.max(1, Math.min(maxLines, Math.floor(maxHeight / lineHeight)));
  if (allLines.length <= allowedLines) {
    return { lines: allLines, fontSize: minSize, lineHeight };
  }
  const kept = allLines.slice(0, allowedLines);
  const last = kept[allowedLines - 1] || '';
  kept[allowedLines - 1] = last.length > 2 ? `${last.slice(0, -2).trimEnd()}…` : `${last}…`;
  return { lines: kept, fontSize: minSize, lineHeight };
}

function drawBrandMark(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  displayFont: string
) {
  const iconSize = 68;
  const label = 'Whisper';
  ctx.save();
  ctx.font = `800 40px ${displayFont}`;
  const textW = ctx.measureText(label).width;
  const gap = 18;
  const totalW = iconSize + gap + textW;
  const startX = centerX - totalW / 2;

  // Rounded gradient W badge
  const ix = startX;
  const iy = centerY - iconSize / 2;
  ctx.shadowColor = 'rgba(0,0,0,0.28)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  const badgeGrad = ctx.createLinearGradient(ix, iy, ix + iconSize, iy + iconSize);
  badgeGrad.addColorStop(0, '#3B82F6');
  badgeGrad.addColorStop(0.5, '#7C3AED');
  badgeGrad.addColorStop(1, '#EC4899');
  ctx.fillStyle = badgeGrad;
  drawRoundedRect(ctx, ix, iy, iconSize, iconSize, 20);
  ctx.fill();

  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, ix, iy, iconSize, iconSize, 20);
  ctx.stroke();

  ctx.save();
  const s = iconSize / 512;
  ctx.translate(ix, iy);
  ctx.scale(s, s);
  ctx.shadowColor = 'transparent';
  const bubble = new Path2D(
    'M256 112C168.72 112 98 172.44 98 247C98 280.93 112.68 311.93 136.9 335.63C132.26 356.86 122.28 379.31 108.32 396.21C104.92 400.33 108.38 406.5 113.67 405.67C145.62 400.65 178.53 387.89 203.07 372.16C219.8 378.53 237.47 382 256 382C343.28 382 414 321.56 414 247C414 172.44 343.28 112 256 112Z'
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.fill(bubble);
  const waveGrad = ctx.createLinearGradient(150, 180, 360, 310);
  waveGrad.addColorStop(0, '#7C3AED');
  waveGrad.addColorStop(0.55, '#4F46E5');
  waveGrad.addColorStop(1, '#EC4899');
  ctx.fillStyle = waveGrad;
  ctx.beginPath();
  ctx.arc(204, 247, 21, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = waveGrad;
  ctx.lineWidth = 24;
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D('M248 214C263.464 223.82 272 234.86 272 247C272 259.14 263.464 270.18 248 280'));
  ctx.stroke(new Path2D('M286 186C311.405 202.98 326 224.22 326 247C326 269.78 311.405 291.02 286 308'));
  ctx.restore();

  ctx.textAlign = 'left';
  ctx.font = `800 40px ${displayFont}`;
  ctx.shadowColor = 'rgba(10, 6, 28, 0.35)';
  ctx.shadowBlur = 16;
  ctx.fillText(label, startX + iconSize + gap, centerY + 2);
  ctx.restore();
}

function getShortFooterUrl(username: string, personalUrl?: string): string {
  const cleanUrl = (personalUrl || '').trim();
  if (cleanUrl) {
    return cleanUrl.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  }
  const cleanHandle = username.replace(/^@+/, '').trim() || 'me';
  return `whisper.app/${cleanHandle}`;
}

function fitFooterUrlText(
  ctx: CanvasRenderingContext2D,
  fullText: string,
  maxWidth: number,
  initialSize: number,
  minSize: number,
  monoFont: string
): { text: string; fontSize: number; textWidth: number } {
  let fontSize = initialSize;
  while (fontSize >= minSize) {
    ctx.font = `700 ${fontSize}px ${monoFont}`;
    const width = ctx.measureText(fullText).width;
    if (width <= maxWidth) {
      return { text: fullText, fontSize, textWidth: width };
    }
    fontSize -= 2;
  }

  // Still wider than pill at minSize: preserve the trailing /username path and ellipsis the middle host
  ctx.font = `700 ${minSize}px ${monoFont}`;
  const slashIdx = fullText.lastIndexOf('/');
  const suffix = slashIdx > 0 ? fullText.slice(slashIdx) : '';
  const prefix = slashIdx > 0 ? fullText.slice(0, slashIdx) : fullText;

  if (suffix && ctx.measureText(`…${suffix}`).width < maxWidth * 0.65) {
    let left = prefix;
    while (left.length > 6 && ctx.measureText(`${left}…${suffix}`).width > maxWidth) {
      left = left.slice(0, -1);
    }
    const candidate = `${left}…${suffix}`;
    return { text: candidate, fontSize: minSize, textWidth: ctx.measureText(candidate).width };
  }

  let truncated = fullText;
  while (truncated.length > 4 && ctx.measureText(`${truncated}…`).width > maxWidth) {
    truncated = truncated.slice(0, -1);
  }
  const candidate = `${truncated}…`;
  return { text: candidate, fontSize: minSize, textWidth: ctx.measureText(candidate).width };
}

/**
 * Draws a polished vertical 9:16 (1080×1920) or square (1080×1080) Whisper card
 * containing BOTH the anonymous message and the user's reply with dynamic sizing.
 */
export function renderResponseCardToCanvas(
  canvas: HTMLCanvasElement,
  payload: ResponseCardPayload
): void {
  const isStory = (payload.aspect || 'story') === 'story';
  const width = 1080;
  const height = isStory ? 1920 : 1080;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const themePreset = getThemePreset(payload.theme);
  const palette = getVibrantCardPalette(payload.theme, payload.shareThemeId);
  const displayFont = '"Bricolage Grotesque", "Plus Jakarta Sans", system-ui, sans-serif';
  const bodyFont = '"Plus Jakarta Sans", system-ui, sans-serif';
  const monoFont = '"JetBrains Mono", ui-monospace, monospace';

  const cleanUsername = payload.username.replace(/^@+/, '').trim() || 'friend';
  const cleanDisplayName = payload.displayName.trim() || `@${cleanUsername}`;
  const cleanQuestion = formatQuotedCardText(payload.question.trim() || 'Anonymous message');
  const cleanReply = formatQuotedCardText(payload.response.trim() || 'Thanks for dropping by!');

  // 1. Rich multi-stop brand background
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, palette.bgStops[0]);
  bg.addColorStop(0.5, palette.bgStops[1]);
  bg.addColorStop(1, palette.bgStops[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Layered blurred aurora orbs
  drawAmbientOrb(ctx, width, height, width * 0.14, height * 0.16, isStory ? 660 : 480, palette.glowA);
  drawAmbientOrb(ctx, width, height, width * 0.88, height * 0.34, isStory ? 640 : 460, palette.glowB);
  drawAmbientOrb(ctx, width, height, width * 0.22, height * 0.82, isStory ? 640 : 460, palette.glowC);

  // Gentle depth scrim for razor-sharp readability
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  scrim.addColorStop(0, 'rgba(10, 6, 28, 0.14)');
  scrim.addColorStop(0.5, 'rgba(10, 6, 28, 0.06)');
  scrim.addColorStop(1, 'rgba(10, 6, 28, 0.26)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative rings
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.09)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(width * 0.92, height * 0.1, isStory ? 240 : 180, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width * 0.06, height * 0.88, isStory ? 270 : 190, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. Top safe-zone Whisper branding (clear of WhatsApp Status / IG Story top chrome)
  const brandY = isStory ? 206 : 92;
  drawBrandMark(ctx, width / 2, brandY, displayFont);

  // 4. Dynamic stacked layout for Message Card + Reply Card
  const cardMarginX = isStory ? 84 : 76;
  const cardW = width - cardMarginX * 2;
  const cardX = cardMarginX;
  const headerH = isStory ? 132 : 104;
  const qPadX = isStory ? 64 : 52;
  const qPadTop = isStory ? 54 : 38;
  const qPadBottom = isStory ? 62 : 42;
  const gapBetweenCards = isStory ? 44 : 28;
  const rPadX = isStory ? 60 : 48;
  const rPadTop = isStory ? 46 : 32;
  const rPadBottom = isStory ? 52 : 34;
  const rLabelH = isStory ? 54 : 42;

  const contentTopBound = isStory ? 310 : 162;
  const contentBottomBound = isStory ? 1612 : 918;
  const totalAvailableH = contentBottomBound - contentTopBound;

  // Allocate generous breathing room for both short and long text
  const maxMsgBodyH = Math.round(totalAvailableH * 0.43) - headerH;
  const maxReplyBodyH = Math.round(totalAvailableH * 0.38) - rLabelH;

  const fittedQ = fitDynamicText(
    ctx,
    cleanQuestion,
    cardW - qPadX * 2,
    Math.max(150, maxMsgBodyH),
    isStory ? 9 : 6,
    isStory ? 56 : 44,
    isStory ? 28 : 24,
    1.28,
    '700',
    displayFont
  );

  const fittedR = fitDynamicText(
    ctx,
    cleanReply,
    cardW - rPadX * 2,
    Math.max(120, maxReplyBodyH),
    isStory ? 8 : 5,
    isStory ? 50 : 38,
    isStory ? 26 : 22,
    1.32,
    '600',
    bodyFont
  );

  const msgBodyH = Math.max(isStory ? 160 : 112, fittedQ.lines.length * fittedQ.lineHeight + qPadTop + qPadBottom);
  const msgCardH = headerH + msgBodyH;
  const replyCardH = Math.max(
    isStory ? 210 : 148,
    rPadTop + rLabelH + fittedR.lines.length * fittedR.lineHeight + rPadBottom
  );

  const totalBlockH = msgCardH + gapBetweenCards + replyCardH;
  const msgCardY = Math.round(contentTopBound + (totalAvailableH - totalBlockH) / 2);
  const replyCardY = msgCardY + msgCardH + gapBetweenCards;

  // 5. Anonymous Message Card (crisp white surface with gradient header)
  ctx.save();
  ctx.shadowColor = 'rgba(12, 6, 32, 0.32)';
  ctx.shadowBlur = 54;
  ctx.shadowOffsetY = 22;
  drawRoundedRect(ctx, cardX, msgCardY, cardW, msgCardH, 48);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, cardX, msgCardY, cardW, msgCardH, 48);
  ctx.clip();

  const headerGrad = ctx.createLinearGradient(cardX, msgCardY, cardX + cardW, msgCardY + headerH);
  headerGrad.addColorStop(0, palette.headerStops[0]);
  headerGrad.addColorStop(1, palette.headerStops[1]);
  ctx.fillStyle = headerGrad;
  ctx.fillRect(cardX, msgCardY, cardW, headerH);

  ctx.fillStyle = 'rgba(255,255,255,0.88)';
  ctx.font = `600 ${isStory ? 26 : 22}px ${bodyFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('ANONYMOUS MESSAGE', width / 2, msgCardY + headerH * 0.36);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${isStory ? 34 : 28}px ${displayFont}`;
  ctx.fillText(`to @${cleanUsername}`, width / 2, msgCardY + headerH * 0.72);

  // Message text
  ctx.fillStyle = themePreset.id === 'midnight' ? '#1E1B4B' : '#151326';
  ctx.font = `700 ${fittedQ.fontSize}px ${displayFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const qTextTotalH = fittedQ.lines.length * fittedQ.lineHeight;
  const qStartY = msgCardY + headerH + (msgBodyH - qTextTotalH) / 2 + fittedQ.lineHeight / 2;
  fittedQ.lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, qStartY + idx * fittedQ.lineHeight);
  });
  ctx.restore();

  // Subtle connector badge between Anonymous Message and Reply
  const pillY = msgCardY + msgCardH + gapBetweenCards / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.arc(width / 2, pillY, isStory ? 22 : 17, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.75)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(width / 2, pillY, isStory ? 22 : 17, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(width / 2 - 7, pillY - 3);
  ctx.lineTo(width / 2, pillY + 5);
  ctx.lineTo(width / 2 + 7, pillY - 3);
  ctx.stroke();
  ctx.restore();

  // 6. Distinct Reply Card (frosted luminous glass surface)
  ctx.save();
  ctx.shadowColor = 'rgba(12, 6, 32, 0.28)';
  ctx.shadowBlur = 46;
  ctx.shadowOffsetY = 18;
  drawRoundedRect(ctx, cardX, replyCardY, cardW, replyCardH, 44);
  const replyFill = ctx.createLinearGradient(cardX, replyCardY, cardX + cardW, replyCardY + replyCardH);
  replyFill.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
  replyFill.addColorStop(1, 'rgba(255, 255, 255, 0.12)');
  ctx.fillStyle = replyFill;
  ctx.fill();
  ctx.restore();

  ctx.save();
  drawRoundedRect(ctx, cardX, replyCardY, cardW, replyCardH, 44);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Reply eyebrow label
  ctx.fillStyle = palette.replyAccent;
  ctx.font = `700 ${isStory ? 26 : 22}px ${bodyFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${cleanDisplayName.toUpperCase()} REPLIED`, width / 2, replyCardY + rPadTop + 14);

  // Reply text
  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 ${fittedR.fontSize}px ${bodyFont}`;
  ctx.shadowColor = 'rgba(10, 6, 28, 0.24)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 4;
  const rStartY = replyCardY + rPadTop + rLabelH + fittedR.lineHeight / 2;
  fittedR.lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, rStartY + idx * fittedR.lineHeight);
  });
  ctx.restore();

  // 7. Bottom safe-zone personal link pill (clear of WhatsApp/IG bottom reply bar)
  const shortUrl = getShortFooterUrl(cleanUsername, payload.personalUrl);
  const footerY = isStory ? 1714 : 996;
  const maxPillTextW = cardW - 104;
  const fittedFooter = fitFooterUrlText(
    ctx,
    shortUrl,
    maxPillTextW,
    isStory ? 28 : 24,
    isStory ? 20 : 18,
    monoFont
  );
  const pillW = Math.min(cardW, Math.max(460, fittedFooter.textWidth + 104));
  const pillH = isStory ? 84 : 68;
  const pillX = (width - pillW) / 2;
  const pillTop = footerY - pillH / 2;

  ctx.save();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
  ctx.shadowColor = 'rgba(10, 6, 28, 0.26)';
  ctx.shadowBlur = 28;
  ctx.shadowOffsetY = 10;
  drawRoundedRect(ctx, pillX, pillTop, pillW, pillH, pillH / 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = '#151326';
  ctx.font = `700 ${fittedFooter.fontSize}px ${monoFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(fittedFooter.text, width / 2, footerY + 1);
  ctx.restore();

  if (isStory) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.78)';
    ctx.font = `600 24px ${bodyFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Tap the link in caption to send yours', width / 2, 1796);
    ctx.restore();
  }
}

export function renderResponseCardToDataUrl(payload: ResponseCardPayload): string {
  const canvas = document.createElement('canvas');
  renderResponseCardToCanvas(canvas, payload);
  return canvas.toDataURL('image/png');
}

/**
 * Generates a temporary in-memory PNG Blob of the designed reply card.
 * Waits briefly for custom fonts so text wraps accurately before exporting.
 */
export async function generateResponseCardBlob(
  payload: ResponseCardPayload
): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  if (document.fonts && document.fonts.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 600)),
      ]);
    } catch {
      // Proceed with fallback fonts
    }
  }
  const canvas = document.createElement('canvas');
  renderResponseCardToCanvas(canvas, payload);
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.92);
  });
}

export function downloadDataUrl(dataUrl: string, filename: string) {
  const anchor = document.createElement('a');
  anchor.href = dataUrl;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
