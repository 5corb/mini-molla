/**
 * Mini MOLLA — High-Resolution Card Compositor (Canvas API, 1080px+ PNG)
 *
 * 3가지 오리지널 무드 포맷 + 선택형 9:16 모바일 배경화면 출력:
 * - cinema    : 16:9 영화 스틸 (1600×900) — 담백한 고딕 자막 + 얇은 아웃라인 + 35mm 그레인
 * - anime     : 4:3 셀 애니 스틸 (1200×900) — 부드러운 명조 자막 + 은은한 번짐 + 필름 그레인
 * - deepblack : 9:16 딥 블랙 명조 (1080×1920) — #090909 암실 질감 + 좌측 정렬 명조 + — MOLLA.
 */

import { STYLE_META } from '../data/oracle-deck.js';

const imageCache = new Map();
let cachedGrainPatternCanvas = null;

export const FORMAT_SPECS = {
  '16:9': { width: 1600, height: 900, label: '16:9 영화' },
  '4:3': { width: 1200, height: 900, label: '4:3 셀' },
  '9:16': { width: 1080, height: 1920, label: '9:16 배경' },
};

function loadImageAsset(src) {
  if (!src) return Promise.resolve(null);
  if (imageCache.has(src)) return imageCache.get(src);

  const promise = new Promise((resolve) => {
    const img = new Image();
    if (window.location.protocol.startsWith('http')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

/**
 * Neutral monochrome 35mm fine grain tile (no yellow/sepia tint)
 */
function getGrainTileCanvas() {
  if (cachedGrainPatternCanvas) return cachedGrainPatternCanvas;

  const size = 256;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const ctx = tile.getContext('2d');
  const imgData = ctx.createImageData(size, size);
  const data = imgData.data;

  let seed = 19960512;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < data.length; i += 4) {
    const g = (nextRand() + nextRand() + nextRand()) / 3;
    const val = g > 0.5 ? 255 : 0;
    const alpha = Math.floor(Math.abs(g - 0.5) * 2 * 40);
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
    data[i + 3] = alpha;
  }

  ctx.putImageData(imgData, 0, 0);
  cachedGrainPatternCanvas = tile;
  return tile;
}

function drawImageCover(ctx, img, targetW, targetH) {
  const scale = Math.max(targetW / img.naturalWidth, targetH / img.naturalHeight);
  const w = img.naturalWidth * scale;
  const h = img.naturalHeight * scale;
  ctx.drawImage(img, (targetW - w) / 2, (targetH - h) / 2, w, h);
}

function wrapLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];
  for (const para of paragraphs) {
    if (ctx.measureText(para).width <= maxWidth) {
      lines.push(para);
      continue;
    }
    const words = para.split(' ');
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
  }
  return lines;
}

/**
 * Render an oracle card onto a 1080px+ PNG canvas
 * @param {object} card
 * @param {{ mode?: 'native' | 'wallpaper', question?: string, includeQuestion?: boolean, dateLabel?: string }} options
 */
export async function renderOracleCardPng(card, options = {}) {
  if (document.fonts && document.fonts.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 1800)),
      ]);
    } catch {
      // continue with fallback fonts
    }
  }

  const style = card.style || 'cinema';
  const styleMeta = STYLE_META[style] || STYLE_META.cinema;
  const forceWallpaper = options.mode === 'wallpaper';
  const ratioKey = forceWallpaper ? '9:16' : styleMeta.ratio;
  const { width, height } = FORMAT_SPECS[ratioKey];

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  const serif = '"Noto Serif KR", "AppleMyungjo", Georgia, serif';
  const sans =
    '"Pretendard Variable", "Pretendard", -apple-system, "Apple SD Gothic Neo", sans-serif';
  const questionText =
    options.includeQuestion && options.question ? options.question.trim().slice(0, 32) : '';

  if (style === 'deepblack') {
    // ── Deep Black Myeongjo (1080×1920) ──
    ctx.fillStyle = '#090909';
    ctx.fillRect(0, 0, width, height);

    const img = await loadImageAsset(card.image);
    if (img) {
      ctx.save();
      ctx.globalAlpha = 0.65;
      drawImageCover(ctx, img, width, height);
      ctx.restore();
    }

    // Subtle monochrome grain
    const grain = ctx.createPattern(getGrainTileCanvas(), 'repeat');
    if (grain) {
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Left-aligned quiet Myeongjo typography (authentic MOLLA. editorial print)
    ctx.save();
    ctx.fillStyle = '#EAE8E3';
    ctx.font = `300 40px ${serif}`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    const marginX = 122;
    const lines = wrapLines(ctx, card.headline, width - marginX * 2);
    const lineGap = 72;
    const startY = Math.round(height * 0.45) - ((lines.length - 1) * lineGap) / 2;

    lines.forEach((line, idx) => {
      ctx.fillText(line, marginX, startY + idx * lineGap);
    });

    let metaY = startY + lines.length * lineGap + 48;
    if (questionText) {
      ctx.fillStyle = '#6C6C72';
      ctx.font = `400 22px ${sans}`;
      ctx.fillText(`Q. ${questionText}`, marginX, metaY);
      metaY += 46;
    }

    ctx.fillStyle = '#56565C';
    ctx.font = `400 22px ${sans}`;
    const stamp = options.dateLabel ? `— MOLLA.  ${options.dateLabel}` : '— MOLLA.';
    ctx.fillText(stamp, marginX, metaY);
    ctx.restore();
  } else {
    // ── Cinema (16:9, 1600×900) / Cel Anime (4:3, 1200×900) / Optional 9:16 Wallpaper ──
    const isCinema = style === 'cinema';
    const isWallpaper = ratioKey === '9:16';

    const img = await loadImageAsset(card.image);
    if (img) {
      drawImageCover(ctx, img, width, height);
    } else {
      const grad = ctx.createLinearGradient(0, 0, 0, height);
      grad.addColorStop(0, isCinema ? '#22252A' : '#3A4452');
      grad.addColorStop(1, '#111215');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, width, height);
    }

    // Subtle lower darkroom scrim for subtitle readability
    const scrimStart = isWallpaper ? height * 0.54 : height * 0.56;
    const scrim = ctx.createLinearGradient(0, scrimStart, 0, height);
    scrim.addColorStop(0, 'rgba(0, 0, 0, 0)');
    scrim.addColorStop(0.55, 'rgba(0, 0, 0, 0.34)');
    scrim.addColorStop(1, 'rgba(0, 0, 0, 0.66)');
    ctx.fillStyle = scrim;
    ctx.fillRect(0, scrimStart, width, height - scrimStart);

    // Fine 35mm monochrome grain
    const grain = ctx.createPattern(getGrainTileCanvas(), 'repeat');
    if (grain) {
      ctx.save();
      ctx.globalAlpha = 0.36;
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Quiet top-right mark
    ctx.save();
    ctx.font = '500 18px ui-monospace, "SFMono-Regular", Menlo, monospace';
    ctx.fillStyle = 'rgba(247, 246, 242, 0.48)';
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(`NO. ${card.number}`, isWallpaper ? 64 : 52, isWallpaper ? 88 : 40);
    ctx.textAlign = 'right';
    ctx.fillText('MOLLA.', width - (isWallpaper ? 64 : 52), isWallpaper ? 88 : 40);
    ctx.restore();

    // Subtitle Typography
    const fontSize = isWallpaper ? 42 : isCinema ? 44 : 38;
    const lineGap = Math.round(fontSize * 1.44);
    const maxTextWidth = width - (isWallpaper ? 136 : 160);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.font = isCinema
      ? `500 ${fontSize}px ${sans}`
      : `400 ${fontSize}px ${serif}`;

    const lines = wrapLines(ctx, card.headline, maxTextWidth);
    const bottomMargin = isWallpaper ? 180 : isCinema ? 74 : 68;

    if (questionText) {
      ctx.save();
      ctx.font = `400 ${isWallpaper ? 22 : 20}px ${sans}`;
      ctx.fillStyle = 'rgba(247, 246, 242, 0.62)';
      ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
      ctx.shadowBlur = 8;
      ctx.fillText(`“${questionText}”`, width / 2, height - bottomMargin + 38);
      ctx.restore();
    }

    lines.forEach((line, idx) => {
      const y = height - bottomMargin - (lines.length - 1 - idx) * lineGap;
      ctx.shadowColor = 'rgba(0, 0, 0, 0.82)';
      ctx.shadowBlur = isCinema ? 7 : 13;
      ctx.shadowOffsetY = 2;
      ctx.lineWidth = isCinema ? 4 : 3;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
      ctx.strokeText(line, width / 2, y);
      ctx.fillStyle = '#F7F6F2';
      ctx.fillText(line, width / 2, y);
    });
    ctx.restore();
  }

  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (res) => (res ? resolve(res) : reject(new Error('PNG export failed'))),
      'image/png',
      1.0
    );
  });

  return {
    blob,
    dataUrl: URL.createObjectURL(blob),
    width,
    height,
    ratio: ratioKey,
  };
}

export async function saveRenderedPng(blob, filename) {
  const file = new File([blob], filename, { type: 'image/png' });
  const isTouchMobile =
    /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

  if (
    isTouchMobile &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'MOLLA. 한줄점괘 카드' });
        return { method: 'share' };
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return { method: 'cancelled' };
    }
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return { method: 'download' };
}
