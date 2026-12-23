export interface ShareCardTheme {
  id: string;
  name: string;
  bgStops: [string, string, string];
  glowA: string;
  glowB: string;
  glowC?: string;
  headlineColor: string;
  bodyColor: string;
  arrowColor: string;
  linkCardBg: string;
  linkCardBorder: string;
  linkIconStart: string;
  linkIconEnd: string;
  linkText: string;
  brandColor: string;
  swatchClass: string;
  subtleShapeColor: string;
}

export interface StatusShareTemplate {
  id: string;
  label: string;
  headline: string;
  subtitle: string;
}

export const STATUS_SHARE_TEMPLATES: readonly StatusShareTemplate[] = [
  {
    id: 'default',
    label: 'Classic',
    headline: 'Send me something on Whisper!',
    subtitle: "Anonymous messages, honest answers and good vibes. Let's see what you've got.",
  },
  {
    id: 'anonymous',
    label: 'Anonymous',
    headline: 'Send me anonymous messages!',
    subtitle: 'Ask me anything or whisper a secret. No names, just honesty.',
  },
  {
    id: 'real-talk',
    label: 'Real talk',
    headline: 'What have you always wanted to tell me?',
    subtitle: "Now's your chance. Say it honestly without holding back.",
  },
  {
    id: 'opinions',
    label: 'Opinions',
    headline: "Let's see what you really think about me.",
    subtitle: 'First impressions, honest opinions, or a surprise compliment.',
  },
  {
    id: 'listening',
    label: 'Listening',
    headline: "Send a whisper. I'm listening.",
    subtitle: 'Good vibes, real talk, or wild questions. Send yours now.',
  },
  {
    id: 'challenge',
    label: 'Challenge',
    headline: 'Challenge me on Whisper!',
    subtitle: 'Dares, hot takes, or tough questions.\nBring your best.',
  },
];

export function getStatusShareTemplate(id?: string): StatusShareTemplate {
  return STATUS_SHARE_TEMPLATES.find((t) => t.id === id) || STATUS_SHARE_TEMPLATES[0];
}

export const SHARE_CARD_THEMES: readonly ShareCardTheme[] = [
  {
    id: 'whisper-aurora',
    name: 'Whisper',
    bgStops: ['#3B1D8F', '#6D28D9', '#BE185D'],
    glowA: 'rgba(56, 189, 248, 0.52)',
    glowB: 'rgba(236, 72, 153, 0.62)',
    glowC: 'rgba(59, 130, 246, 0.48)',
    headlineColor: '#FFFFFF',
    bodyColor: 'rgba(255, 255, 255, 0.92)',
    arrowColor: '#FFFFFF',
    linkCardBg: 'rgba(255, 255, 255, 0.96)',
    linkCardBorder: 'rgba(255, 255, 255, 0.85)',
    linkIconStart: '#4F46E5',
    linkIconEnd: '#EC4899',
    linkText: '#120D21',
    brandColor: 'rgba(255, 255, 255, 0.9)',
    swatchClass: 'from-[#2563EB] via-[#7C3AED] to-[#EC4899]',
    subtleShapeColor: 'rgba(255, 255, 255, 0.12)',
  },
  {
    id: 'violet-blue',
    name: 'Electric',
    bgStops: ['#172554', '#2563EB', '#7C3AED'],
    glowA: 'rgba(56, 189, 248, 0.58)',
    glowB: 'rgba(192, 132, 252, 0.52)',
    glowC: 'rgba(236, 72, 153, 0.34)',
    headlineColor: '#FFFFFF',
    bodyColor: 'rgba(255, 255, 255, 0.92)',
    arrowColor: '#FFFFFF',
    linkCardBg: 'rgba(255, 255, 255, 0.96)',
    linkCardBorder: 'rgba(255, 255, 255, 0.85)',
    linkIconStart: '#2563EB',
    linkIconEnd: '#7C3AED',
    linkText: '#0F172A',
    brandColor: 'rgba(255, 255, 255, 0.9)',
    swatchClass: 'from-[#1D4ED8] via-[#3B82F6] to-[#7C3AED]',
    subtleShapeColor: 'rgba(255, 255, 255, 0.12)',
  },
  {
    id: 'plum-dusk',
    name: 'Sunset',
    bgStops: ['#4A044E', '#A21CAF', '#E11D48'],
    glowA: 'rgba(253, 186, 116, 0.44)',
    glowB: 'rgba(244, 114, 182, 0.52)',
    glowC: 'rgba(124, 58, 237, 0.35)',
    headlineColor: '#FFFFFF',
    bodyColor: 'rgba(255, 255, 255, 0.92)',
    arrowColor: '#FFFFFF',
    linkCardBg: 'rgba(255, 255, 255, 0.96)',
    linkCardBorder: 'rgba(255, 255, 255, 0.8)',
    linkIconStart: '#A21CAF',
    linkIconEnd: '#F43F5E',
    linkText: '#230D24',
    brandColor: 'rgba(255, 255, 255, 0.92)',
    swatchClass: 'from-[#7E22CE] via-[#C026D3] to-[#F43F5E]',
    subtleShapeColor: 'rgba(255, 255, 255, 0.12)',
  },
  {
    id: 'midnight-ink',
    name: 'Midnight',
    bgStops: ['#09071A', '#1E1B4B', '#3B1D8F'],
    glowA: 'rgba(99, 102, 241, 0.48)',
    glowB: 'rgba(236, 72, 153, 0.38)',
    glowC: 'rgba(56, 189, 248, 0.3)',
    headlineColor: '#FFFFFF',
    bodyColor: 'rgba(226, 232, 240, 0.9)',
    arrowColor: '#E0E7FF',
    linkCardBg: 'rgba(255, 255, 255, 0.96)',
    linkCardBorder: 'rgba(255, 255, 255, 0.78)',
    linkIconStart: '#312E81',
    linkIconEnd: '#7C3AED',
    linkText: '#0F0C24',
    brandColor: 'rgba(224, 231, 255, 0.88)',
    swatchClass: 'from-[#0F0C29] via-[#1E1B4B] to-[#6D28D9]',
    subtleShapeColor: 'rgba(199, 210, 254, 0.12)',
  },
  {
    id: 'emerald-night',
    name: 'Ocean',
    bgStops: ['#0F172A', '#1D4ED8', '#0D9488'],
    glowA: 'rgba(45, 212, 191, 0.46)',
    glowB: 'rgba(99, 102, 241, 0.42)',
    glowC: 'rgba(56, 189, 248, 0.4)',
    headlineColor: '#FFFFFF',
    bodyColor: 'rgba(240, 253, 250, 0.92)',
    arrowColor: '#FFFFFF',
    linkCardBg: 'rgba(255, 255, 255, 0.96)',
    linkCardBorder: 'rgba(255, 255, 255, 0.82)',
    linkIconStart: '#1D4ED8',
    linkIconEnd: '#0D9488',
    linkText: '#0B241E',
    brandColor: 'rgba(236, 253, 245, 0.9)',
    swatchClass: 'from-[#1E3A8A] via-[#2563EB] to-[#0D9488]',
    subtleShapeColor: 'rgba(255, 255, 255, 0.12)',
  },
];

export function getShareCardTheme(id?: string): ShareCardTheme {
  return SHARE_CARD_THEMES.find((t) => t.id === id) || SHARE_CARD_THEMES[0];
}

export function buildWhatsAppDirectText(url: string): string {
  return `Send me an anonymous message! Don't hold back \u{1F440}\n\n${url}`;
}

export function getShortShareUrl(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

export interface ShareCardRenderOptions {
  username: string;
  url: string;
  themeId?: string;
  headline?: string;
  subtitle?: string;
  ctaLabel?: string;
  badgeText?: string;
}

export const SHARE_CARD_WIDTH = 1080;
export const SHARE_CARD_HEIGHT = 1920;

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

export function wrapTextByWords(
  text: string,
  maxWidth: number,
  measure: (candidate: string) => number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) continue;
    let current = '';

    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (measure(test) <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word;
      }
    }
    if (current) lines.push(current);
  }
  return lines;
}

function fitWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number,
  initialSize: number,
  minSize: number,
  weight: string,
  family: string
): { lines: string[]; fontSize: number } {
  let fontSize = initialSize;
  while (fontSize >= minSize) {
    ctx.font = `${weight} ${fontSize}px ${family}`;
    const lines = wrapTextByWords(text, maxWidth, (s) => ctx.measureText(s).width);
    if (lines.length <= maxLines) {
      return { lines, fontSize };
    }
    fontSize -= 3;
  }

  ctx.font = `${weight} ${minSize}px ${family}`;
  const fallbackLines = wrapTextByWords(text, maxWidth, (s) => ctx.measureText(s).width);
  if (fallbackLines.length <= maxLines) {
    return { lines: fallbackLines, fontSize: minSize };
  }
  const kept = fallbackLines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[.,!?\s]+$/, '')}…`;
  return { lines: kept, fontSize: minSize };
}

function fitSingleLineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  initialSize: number,
  minSize: number,
  weight: string,
  family: string
): { text: string; fontSize: number } {
  let fontSize = initialSize;
  while (fontSize > minSize) {
    ctx.font = `${weight} ${fontSize}px ${family}`;
    if (ctx.measureText(text).width <= maxWidth) {
      return { text, fontSize };
    }
    fontSize -= 2;
  }

  ctx.font = `${weight} ${minSize}px ${family}`;
  let trimmed = text;
  while (trimmed.length > 6 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return {
    text: trimmed.length < text.length ? `${trimmed}…` : trimmed,
    fontSize: minSize,
  };
}

function drawBlurredOrb(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string
) {
  const grad = ctx.createRadialGradient(x, y, 0, x, y, radius);
  grad.addColorStop(0, color);
  grad.addColorStop(0.55, color.replace(/[\d.]+\)$/, '0.22)'));
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, SHARE_CARD_WIDTH, SHARE_CARD_HEIGHT);
}

function drawWhisperAppIcon(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  size: number,
  displayFont: string
) {
  const x = centerX - size / 2;
  const y = centerY - size / 2;
  const radius = Math.round(size * 0.28);

  // Soft outer aura
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.28)';
  ctx.shadowBlur = 42;
  ctx.shadowOffsetY = 18;
  const iconGrad = ctx.createLinearGradient(x, y, x + size, y + size);
  iconGrad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
  iconGrad.addColorStop(1, 'rgba(255, 255, 255, 0.14)');
  ctx.fillStyle = iconGrad;
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.fill();
  ctx.restore();

  // Glass border
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.lineWidth = 3.5;
  drawRoundedRect(ctx, x, y, size, size, radius);
  ctx.stroke();
  ctx.restore();

  // Bold inner badge
  const pad = Math.round(size * 0.14);
  const innerSize = size - pad * 2;
  const ix = x + pad;
  const iy = y + pad;
  const innerRadius = Math.round(radius * 0.72);
  ctx.save();
  const innerGrad = ctx.createLinearGradient(ix, iy, ix + innerSize, iy + innerSize);
  innerGrad.addColorStop(0, '#3B82F6');
  innerGrad.addColorStop(0.5, '#7C3AED');
  innerGrad.addColorStop(1, '#EC4899');
  ctx.fillStyle = innerGrad;
  drawRoundedRect(ctx, ix, iy, innerSize, innerSize, innerRadius);
  ctx.fill();

  // Whisper speech-bubble + soundwave emblem
  ctx.save();
  const s = innerSize / 512;
  ctx.translate(ix, iy);
  ctx.scale(s, s);
  const bubble = new Path2D(
    'M256 122C175.366 122 110 177.964 110 247C110 278.414 123.593 307.119 146.017 329.06C141.72 348.72 132.48 369.51 119.56 385.15C116.41 388.97 119.61 394.68 124.51 393.91C154.09 389.26 184.56 377.45 207.28 362.88C222.77 368.78 239.13 372 256 372C336.634 372 402 316.036 402 247C402 177.964 336.634 122 256 122Z'
  );
  ctx.fillStyle = '#FFFFFF';
  ctx.fill(bubble);
  const waveGrad = ctx.createLinearGradient(150, 180, 360, 310);
  waveGrad.addColorStop(0, '#7C3AED');
  waveGrad.addColorStop(0.55, '#4F46E5');
  waveGrad.addColorStop(1, '#EC4899');
  ctx.fillStyle = waveGrad;
  ctx.beginPath();
  ctx.arc(204, 247, 20, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = waveGrad;
  ctx.lineWidth = 22;
  ctx.lineCap = 'round';
  ctx.stroke(new Path2D('M248 214C263.464 223.82 272 234.86 272 247C272 259.14 263.464 270.18 248 280'));
  ctx.stroke(new Path2D('M286 186C311.405 202.98 326 224.22 326 247C326 269.78 311.405 291.02 286 308'));
  ctx.restore();
  ctx.restore();
}

function drawLinkGlyph(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  centerY: number,
  scale: number
) {
  ctx.save();
  ctx.translate(centerX, centerY);
  ctx.rotate(-Math.PI / 4);
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 5 * scale;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Left chain loop
  drawRoundedRect(ctx, -20 * scale, -10 * scale, 22 * scale, 20 * scale, 10 * scale);
  ctx.stroke();

  // Right chain loop
  drawRoundedRect(ctx, -2 * scale, -10 * scale, 22 * scale, 20 * scale, 10 * scale);
  ctx.stroke();
  ctx.restore();
}

function drawDownwardArrows(
  ctx: CanvasRenderingContext2D,
  centerX: number,
  startY: number,
  color: string
) {
  const opacities = [0.46, 0.74, 1.0];
  const halfWidth = 42;
  const depth = 26;
  const gap = 54;

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 11;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.shadowColor = 'rgba(0, 0, 0, 0.18)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 6;

  opacities.forEach((alpha, idx) => {
    const y = startY + idx * gap;
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(centerX - halfWidth, y);
    ctx.lineTo(centerX, y + depth);
    ctx.lineTo(centerX + halfWidth, y);
    ctx.stroke();
  });
  ctx.restore();
}

/**
 * Renders a crisp 1080×1920 (9:16) vertical WhatsApp Status graphic featuring
 * a blurred purple/blue/pink brand gradient, top Whisper icon, bold message,
 * three downward arrows, prominent personal link box, and subtle brand signature.
 */
export function renderShareCardToCanvas(
  canvas: HTMLCanvasElement,
  options: ShareCardRenderOptions
): void {
  const width = SHARE_CARD_WIDTH;
  const height = SHARE_CARD_HEIGHT;
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = getShareCardTheme(options.themeId);
  const displayFont = '"Bricolage Grotesque", "Plus Jakarta Sans", system-ui, sans-serif';
  const bodyFont = '"Plus Jakarta Sans", system-ui, sans-serif';
  const cleanHandle = options.username.replace(/^@+/, '').trim() || 'friend';
  const defaultTemplate = STATUS_SHARE_TEMPLATES[0];

  // 1. Base rich gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, theme.bgStops[0]);
  bg.addColorStop(0.5, theme.bgStops[1]);
  bg.addColorStop(1, theme.bgStops[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // 2. Layered blurred gradient mesh orbs (purple / blue / pink glow)
  drawBlurredOrb(ctx, width * 0.14, height * 0.16, 700, theme.glowA);
  drawBlurredOrb(ctx, width * 0.88, height * 0.34, 680, theme.glowB);
  if (theme.glowC) {
    drawBlurredOrb(ctx, width * 0.2, height * 0.78, 720, theme.glowC);
  }
  drawBlurredOrb(ctx, width * 0.82, height * 0.86, 600, theme.glowB);

  // Subtle translucent depth scrim so text contrast is always razor sharp
  const scrim = ctx.createLinearGradient(0, 0, 0, height);
  scrim.addColorStop(0, 'rgba(10, 6, 28, 0.16)');
  scrim.addColorStop(0.45, 'rgba(10, 6, 28, 0.08)');
  scrim.addColorStop(1, 'rgba(10, 6, 28, 0.24)');
  ctx.fillStyle = scrim;
  ctx.fillRect(0, 0, width, height);

  // Soft architectural rings for subtle visual texture
  ctx.save();
  ctx.strokeStyle = theme.subtleShapeColor;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(width * 0.9, height * 0.12, 260, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width * 0.08, height * 0.88, 300, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // 3. Top-centre Whisper app icon (safe below WhatsApp Status progress bar)
  const iconCenterY = 290;
  drawWhisperAppIcon(ctx, width / 2, iconCenterY, 134, displayFont);

  const badgeLabel = options.badgeText && options.badgeText !== 'Whisper' ? options.badgeText : null;
  const handleY = badgeLabel ? 426 : 412;
  ctx.save();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
  const fittedHandle = fitSingleLineText(
    ctx,
    badgeLabel ? `${badgeLabel}  ·  @${cleanHandle}` : `@${cleanHandle}`,
    width - 180,
    36,
    24,
    '600',
    bodyFont
  );
  ctx.font = `600 ${fittedHandle.fontSize}px ${bodyFont}`;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
  ctx.shadowBlur = 16;
  ctx.fillText(fittedHandle.text, width / 2, handleY);
  ctx.restore();

  // 4. Middle bold headline & supporting text
  const headlineText = options.headline || defaultTemplate.headline;
  const subtitleText = options.subtitle || defaultTemplate.subtitle;

  const fittedHeadline = fitWrappedText(
    ctx,
    headlineText,
    width - 140,
    3,
    92,
    60,
    '800',
    displayFont
  );
  const headlineLineHeight = Math.round(fittedHeadline.fontSize * 1.12);

  const fittedSubtitle = fitWrappedText(
    ctx,
    subtitleText,
    width - 170,
    3,
    40,
    28,
    '500',
    bodyFont
  );
  const subtitleLineHeight = Math.round(fittedSubtitle.fontSize * 1.38);

  const textGap = 40;
  const totalTextHeight =
    fittedHeadline.lines.length * headlineLineHeight +
    textGap +
    fittedSubtitle.lines.length * subtitleLineHeight;

  // Vertically balance the message block nicely in the upper-middle focal area
  const blockCenterY = 768;
  const headlineStartY = blockCenterY - totalTextHeight / 2 + headlineLineHeight / 2;

  ctx.save();
  ctx.fillStyle = theme.headlineColor;
  ctx.font = `800 ${fittedHeadline.fontSize}px ${displayFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(15, 10, 35, 0.34)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 10;
  fittedHeadline.lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, headlineStartY + idx * headlineLineHeight);
  });
  ctx.restore();

  const subtitleStartY =
    headlineStartY +
    (fittedHeadline.lines.length - 1) * headlineLineHeight +
    headlineLineHeight / 2 +
    textGap +
    subtitleLineHeight / 2;

  ctx.save();
  ctx.fillStyle = theme.bodyColor;
  ctx.font = `500 ${fittedSubtitle.fontSize}px ${bodyFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(15, 10, 35, 0.24)';
  ctx.shadowBlur = 20;
  ctx.shadowOffsetY = 4;
  fittedSubtitle.lines.forEach((line, idx) => {
    ctx.fillText(line, width / 2, subtitleStartY + idx * subtitleLineHeight);
  });
  ctx.restore();

  // 5. Three downward-pointing arrows directing attention straight to the link
  drawDownwardArrows(ctx, width / 2, 1090, theme.arrowColor);

  // 6. Prominent rounded link section near the bottom
  const shortUrl = getShortShareUrl(options.url);
  const linkBoxW = width - 120;
  const linkBoxH = 158;
  const linkBoxX = (width - linkBoxW) / 2;
  const linkBoxY = 1320;
  const linkBoxRadius = 56;

  // Ambient shadow + frosted glass card
  ctx.save();
  ctx.shadowColor = 'rgba(12, 6, 32, 0.36)';
  ctx.shadowBlur = 64;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = theme.linkCardBg;
  drawRoundedRect(ctx, linkBoxX, linkBoxY, linkBoxW, linkBoxH, linkBoxRadius);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.strokeStyle = theme.linkCardBorder;
  ctx.lineWidth = 3;
  drawRoundedRect(ctx, linkBoxX, linkBoxY, linkBoxW, linkBoxH, linkBoxRadius);
  ctx.stroke();
  ctx.restore();

  // Left circular gradient link badge inside link pill
  const badgeSize = 86;
  const badgeX = linkBoxX + 36;
  const badgeY = linkBoxY + (linkBoxH - badgeSize) / 2;
  ctx.save();
  const linkBadgeGrad = ctx.createLinearGradient(badgeX, badgeY, badgeX + badgeSize, badgeY + badgeSize);
  linkBadgeGrad.addColorStop(0, theme.linkIconStart);
  linkBadgeGrad.addColorStop(1, theme.linkIconEnd);
  ctx.fillStyle = linkBadgeGrad;
  ctx.beginPath();
  ctx.arc(badgeX + badgeSize / 2, badgeY + badgeSize / 2, badgeSize / 2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  drawLinkGlyph(ctx, badgeX + badgeSize / 2, badgeY + badgeSize / 2, 0.92);

  // User's personal Whisper link (large, crisp, centered across remaining space)
  const textAreaX = badgeX + badgeSize + 24;
  const textAreaW = linkBoxX + linkBoxW - 36 - textAreaX;
  const textCenterX = textAreaX + textAreaW / 2;
  const fittedUrl = fitSingleLineText(ctx, shortUrl, textAreaW, 46, 22, '700', bodyFont);

  ctx.save();
  ctx.fillStyle = 'rgba(18, 13, 33, 0.62)';
  ctx.font = `600 24px ${bodyFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Tap link to send', textCenterX, linkBoxY + 46);

  ctx.fillStyle = theme.linkText;
  ctx.font = `700 ${fittedUrl.fontSize}px ${bodyFont}`;
  ctx.fillText(fittedUrl.text, textCenterX, linkBoxY + 100);
  ctx.restore();

  // 7. Quiet Whisper brand signature (safely above WhatsApp bottom reply bar)
  ctx.save();
  ctx.fillStyle = theme.brandColor;
  ctx.font = `700 32px ${displayFont}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(10, 6, 28, 0.25)';
  ctx.shadowBlur = 12;
  ctx.fillText('Whisper', width / 2, 1605);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
  ctx.font = `500 24px ${bodyFont}`;
  ctx.fillText('Connect · Play · Good Vibes', width / 2, 1648);
  ctx.restore();
}

export async function generateShareCardBlob(options: ShareCardRenderOptions): Promise<Blob | null> {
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
  renderShareCardToCanvas(canvas, options);
  return new Promise<Blob | null>((resolve) => {
    canvas.toBlob((blob) => resolve(blob), 'image/jpeg', 0.92);
  });
}

export function getShareCardFilename(username: string): string {
  const clean = username.toLowerCase().replace(/[^a-z0-9_]/g, '') || 'me';
  return `whisper-${clean}-status.png`;
}
