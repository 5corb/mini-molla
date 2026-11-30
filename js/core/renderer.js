/**
 * Mini MOLLA — High-Resolution Card Compositor (Canvas API, 1080px+ PNG)
 *
 * 기능:
 * - ./assets/cards/ 실제 이미지 에셋을 불러와 1080×1440(3:4) 또는 1080×1920(9:16) 해상도로 합성
 * - 미세한 흑백 35mm 필름 그레인 오버레이 (노란 빈티지 톤 전면 배제)
 * - 90s 인디 필름/셀 프레임(자막형) vs 딥 블랙 명조(에디토리얼 인쇄형) 맞춤 타이포그래피
 * - 아이폰 사파리(iOS Safari) Web Share API(사진 앱 저장) 및 PNG 다운로드 대응
 */

const imageCache = new Map();
let cachedGrainPatternCanvas = null;

export const RATIO_PRESETS = {
  '3:4': { width: 1080, height: 1440, label: '3:4 카드', sizeLabel: '1080×1440' },
  '9:16': { width: 1080, height: 1920, label: '9:16 스토리', sizeLabel: '1080×1920' },
};

/**
 * Load image asset with in-memory cache
 */
function loadImageAsset(src) {
  if (imageCache.has(src)) {
    return imageCache.get(src);
  }
  const promise = new Promise((resolve, reject) => {
    const img = new Image();
    // Only set crossOrigin over http(s) to avoid unnecessary issues
    if (window.location.protocol.startsWith('http')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
  imageCache.set(src, promise);
  return promise;
}

/**
 * Generate a reusable monochrome fine film-grain tile (256x256)
 * Neutral grayscale luminance only — no yellow/sepia shift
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

  // Deterministic pseudo-random for consistent crisp film texture
  let seed = 19940717;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  for (let i = 0; i < data.length; i += 4) {
    // Gaussian-like centered monochrome grain
    const g = (nextRand() + nextRand() + nextRand()) / 3;
    const val = g > 0.5 ? 255 : 0;
    const alpha = Math.floor(Math.abs(g - 0.5) * 2 * 44);
    data[i] = val;
    data[i + 1] = val;
    data[i + 2] = val;
    data[i + 3] = alpha;
  }

  ctx.putImageData(imgData, 0, 0);
  cachedGrainPatternCanvas = tile;
  return tile;
}

/**
 * Draw source image using exact object-fit: cover math
 */
function drawImageCover(ctx, img, targetW, targetH) {
  const imgRatio = img.naturalWidth / img.naturalHeight;
  const targetRatio = targetW / targetH;

  let sx = 0;
  let sy = 0;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;

  if (imgRatio > targetRatio) {
    sw = img.naturalHeight * targetRatio;
    sx = (img.naturalWidth - sw) / 2;
  } else {
    sh = img.naturalWidth / targetRatio;
    sy = (img.naturalHeight - sh) / 2;
  }

  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
}

/**
 * Wrap Korean/mixed text respecting explicit \n breaks and maxWidth
 */
function wrapTextLines(ctx, text, maxWidth) {
  const paragraphs = String(text || '').split('\n');
  const lines = [];

  for (const para of paragraphs) {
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
 * Draw tracked monospace/sans uppercase text with letter-spacing
 */
function drawTrackedText(ctx, text, x, y, tracking, align = 'left') {
  const chars = Array.from(text);
  const widths = chars.map((ch) => ctx.measureText(ch).width);
  const totalWidth =
    widths.reduce((acc, w) => acc + w, 0) + Math.max(0, chars.length - 1) * tracking;

  let cursorX = x;
  if (align === 'right') cursorX = x - totalWidth;
  if (align === 'center') cursorX = x - totalWidth / 2;

  ctx.textAlign = 'left';
  for (let i = 0; i < chars.length; i += 1) {
    ctx.fillText(chars[i], cursorX, y);
    cursorX += widths[i] + tracking;
  }
}

/**
 * Render an oracle card onto an offscreen 1080px+ canvas and return { blob, dataUrl, width, height }
 */
export async function renderOracleCardPng(card, options = {}) {
  const ratioKey = options.ratio === '9:16' ? '9:16' : '3:4';
  const { width, height } = RATIO_PRESETS[ratioKey];
  const isStory = ratioKey === '9:16';

  // Ensure web fonts (Noto Serif KR / Pretendard) are loaded before painting to canvas
  if (document.fonts && document.fonts.ready) {
    try {
      await Promise.race([
        document.fonts.ready,
        new Promise((resolve) => setTimeout(resolve, 1800)),
      ]);
    } catch {
      // proceed with fallback font
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  // 1. Base matte darkroom surface
  ctx.fillStyle = '#0E0E10';
  ctx.fillRect(0, 0, width, height);

  // 2. Draw actual card photographic/cel/darkroom asset from ./assets/cards/
  try {
    const img = await loadImageAsset(card.image);
    drawImageCover(ctx, img, width, height);
  } catch {
    // Graceful darkroom fallback if image unavailable
    const fallbackGrad = ctx.createRadialGradient(
      width * 0.28,
      height * 0.2,
      40,
      width * 0.5,
      height * 0.5,
      height * 0.85
    );
    fallbackGrad.addColorStop(0, '#1D1E22');
    fallbackGrad.addColorStop(1, '#0C0C0E');
    ctx.fillStyle = fallbackGrad;
    ctx.fillRect(0, 0, width, height);
  }

  const isEditorial = card.layout === 'editorial';
  const scrimAlpha = typeof card.scrimStrength === 'number' ? card.scrimStrength : 0.78;

  // 3. Subtle darkroom scrim for effortless typographic contrast
  if (!isEditorial) {
    // Soft top vignette for clean header metadata
    const topGrad = ctx.createLinearGradient(0, 0, 0, height * 0.22);
    topGrad.addColorStop(0, 'rgba(10, 10, 12, 0.48)');
    topGrad.addColorStop(1, 'rgba(10, 10, 12, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, width, height * 0.24);

    // Lower cinema subtitle scrim
    const scrimStart = isStory ? height * 0.48 : height * 0.44;
    const bottomGrad = ctx.createLinearGradient(0, scrimStart, 0, height);
    bottomGrad.addColorStop(0, 'rgba(10, 10, 12, 0)');
    bottomGrad.addColorStop(0.42, `rgba(10, 10, 12, ${(scrimAlpha * 0.52).toFixed(2)})`);
    bottomGrad.addColorStop(0.78, `rgba(10, 10, 12, ${(scrimAlpha * 0.88).toFixed(2)})`);
    bottomGrad.addColorStop(1, `rgba(10, 10, 12, ${Math.min(0.92, scrimAlpha + 0.08).toFixed(2)})`);
    ctx.fillStyle = bottomGrad;
    ctx.fillRect(0, scrimStart, width, height - scrimStart);
  } else {
    // Ultra-delicate editorial border frame inset on Deep Black Myeongjo cards
    const inset = 44;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(inset, inset, width - inset * 2, height - inset * 2);
  }

  // 4. Fine monochrome 35mm film grain overlay
  const grainTile = getGrainTileCanvas();
  const grainPattern = ctx.createPattern(grainTile, 'repeat');
  if (grainPattern) {
    ctx.save();
    ctx.globalAlpha = isEditorial ? 0.34 : 0.44;
    ctx.fillStyle = grainPattern;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 5. Top Metadata Strip (NO. XX — MINI MOLLA)
  const marginX = 76;
  const topY = isStory ? 116 : 86;
  ctx.save();
  ctx.font = '500 22px ui-monospace, "SFMono-Regular", Menlo, monospace';
  ctx.fillStyle = 'rgba(247, 247, 248, 0.62)';
  ctx.textBaseline = 'top';
  drawTrackedText(ctx, `NO. ${card.number}`, marginX, topY, 4.5, 'left');
  drawTrackedText(ctx, 'MINI MOLLA', width - marginX, topY, 5, 'right');
  ctx.restore();

  // 6. Oracle Headline Typography (Korean Myeongjo)
  const serifFamily = '"Noto Serif KR", "AppleMyungjo", Georgia, serif';
  const sansFamily =
    '"Pretendard Variable", "Pretendard", -apple-system, "Apple SD Gothic Neo", sans-serif';

  const dateLabel = options.dateLabel || '';
  const questionText = options.includeQuestion && options.question ? options.question.trim() : '';

  if (isEditorial) {
    // Deep Black Myeongjo — Centered Gallery Print Composition
    const fontSize = isStory ? 54 : 52;
    const lineHeight = Math.round(fontSize * 1.72);
    ctx.save();
    ctx.font = `400 ${fontSize}px ${serifFamily}`;
    const lines = wrapTextLines(ctx, card.headline, width - marginX * 2 - 40);

    const blockHeight = lines.length * lineHeight;
    const centerY = height * (isStory ? 0.47 : 0.48);
    let y = centerY - blockHeight / 2 + fontSize * 0.45;

    // Delicate top horizontal mark
    ctx.fillStyle = 'rgba(247, 247, 248, 0.34)';
    ctx.fillRect(width / 2 - 26, y - 84, 52, 1.5);

    ctx.fillStyle = '#F5F5F7';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const line of lines) {
      ctx.fillText(line, width / 2, y);
      y += lineHeight;
    }

    // Optional quiet question echo
    if (questionText) {
      ctx.font = `400 24px ${sansFamily}`;
      ctx.fillStyle = 'rgba(247, 247, 248, 0.45)';
      ctx.fillText(`“${questionText.slice(0, 34)}”`, width / 2, y + 32);
    }

    // Minimal editorial colophon at bottom
    const footerY = height - (isStory ? 126 : 96);
    ctx.font = `400 21px ui-monospace, "SFMono-Regular", Menlo, monospace`;
    ctx.fillStyle = 'rgba(247, 247, 248, 0.42)';
    ctx.textBaseline = 'alphabetic';
    const colophon = dateLabel ? `${dateLabel}  ·  ONE-LINE ORACLE` : 'ONE-LINE ORACLE';
    drawTrackedText(ctx, colophon, width / 2, footerY, 3, 'center');
    ctx.restore();
  } else {
    // 90s Indie Cinema & Cel Anime — Refined Cinema Subtitle Composition
    const fontSize = isStory ? 48 : 46;
    const lineHeight = Math.round(fontSize * 1.64);
    const footerY = height - (isStory ? 124 : 88);

    ctx.save();
    ctx.font = `400 ${fontSize}px ${serifFamily}`;
    const lines = wrapTextLines(ctx, card.headline, width - marginX * 2);

    // Subtle hairline above footer metadata
    const ruleY = footerY - 56;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.fillRect(marginX, ruleY, width - marginX * 2, 1.2);

    // Optional user question just above the rule
    let textBottomY = ruleY - 46;
    if (questionText) {
      ctx.font = `400 23px ${sansFamily}`;
      ctx.fillStyle = 'rgba(247, 247, 248, 0.56)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(`Q. ${questionText.slice(0, 32)}`, marginX, ruleY - 30);
      textBottomY = ruleY - 82;
    }

    // Draw crisp subtitle lines bottom-up
    ctx.font = `400 ${fontSize}px ${serifFamily}`;
    ctx.fillStyle = '#FAFAFA';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 3;

    const firstLineY = textBottomY - (lines.length - 1) * lineHeight;
    lines.forEach((line, idx) => {
      ctx.fillText(line, marginX, firstLineY + idx * lineHeight);
    });

    // Clear shadow for bottom metadata
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;

    ctx.font = `400 21px ui-monospace, "SFMono-Regular", Menlo, monospace`;
    ctx.fillStyle = 'rgba(247, 247, 248, 0.52)';
    if (dateLabel) {
      drawTrackedText(ctx, dateLabel, marginX, footerY, 2.5, 'left');
    }

    ctx.font = `400 21px ${sansFamily}`;
    ctx.fillStyle = 'rgba(247, 247, 248, 0.52)';
    ctx.textAlign = 'right';
    ctx.fillText(card.styleLabel, width - marginX, footerY);
    ctx.restore();
  }

  // 7. Export lossless PNG Blob (1080px+)
  const blob = await new Promise((resolve, reject) => {
    canvas.toBlob(
      (result) => {
        if (result) resolve(result);
        else reject(new Error('PNG export failed'));
      },
      'image/png',
      1.0
    );
  });

  const dataUrl = URL.createObjectURL(blob);

  return {
    blob,
    dataUrl,
    width,
    height,
    ratio: ratioKey,
  };
}

/**
 * Save 1080px+ PNG cleanly across iPhone Safari & Desktop browsers
 * - On iOS Safari supporting File Web Share API: opens native Share Sheet ("이미지 저장")
 * - Otherwise triggers direct PNG download
 */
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
        await navigator.share({
          files: [file],
          title: '미니몰라 한줄점괘 카드',
        });
        return { method: 'share' };
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return { method: 'cancelled' };
      }
      // Fall through to anchor download if share fails
    }
  }

  // Standard direct download fallback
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
