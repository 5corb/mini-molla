/**
 * Mini MOLLA — Module 01: 한줄점괘 통합 컨트롤러
 *
 * 통합 구성:
 * - 기존 24종 촌철살인/사유 문장 + 16:9 영화 / 4:3 셀애니 / 9:16 딥블랙 3포맷 + 짤깍 아날로그 사운드
 * - 미니몰라 암실 인화 연출(화면 소프트 블러 → blur→선명 안개 걷힘) — 장난감 캡슐 전면 배제
 * - 1회 무료 텍스트 맛보기 → ₩300 결제 바텀시트 → 1080px+ PNG 저장 & 통합 보관함 자동 소장
 */

import { ORACLE_DECK, STYLE_META } from '../data/oracle-deck.js';
import {
  loadState,
  updateState,
  addInventoryItem,
  formatDateStamp,
} from '../core/storage.js';
import { renderOracleCardPng, saveRenderedPng } from '../core/renderer.js';

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Quiet tactile analog shutter/dial click via Web Audio API
 */
function playAnalogClick() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    [0, 0.13, 0.28].forEach((t, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 2 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(i === 2 ? 270 : 480 + i * 55, ctx.currentTime + t);
      gain.gain.setValueAtTime(0.055, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.08);
    });
  } catch {
    // AudioContext blocked or unsupported — fail silently
  }
}

export function createOracleModule({
  containerEl,
  appShellEl,
  payment,
  onInventoryChange,
  onOpenBuilderBridge,
  showToast,
}) {
  let viewState = 'idle'; // 'idle' | 'taste' | 'print'
  let isBusy = false;
  let activeCard = null;
  let activeQuestion = '';
  let includeQuestionOnCard = false;
  let activeDateLabel = formatDateStamp();
  let renderMode = 'native'; // 'native' (16:9 / 4:3 / 9:16) | 'wallpaper' (9:16)
  let currentRender = null;

  function revokeCurrentUrl() {
    if (currentRender && currentRender.dataUrl) {
      URL.revokeObjectURL(currentRender.dataUrl);
      currentRender = null;
    }
  }

  function getStyleMeta(card) {
    return STYLE_META[card.style] || STYLE_META.cinema;
  }

  function drawNextCard() {
    const state = loadState();
    const recent = new Set(state.oracle.lastDrawnIds || []);
    let candidates = ORACLE_DECK.filter((c) => !recent.has(c.id));
    if (candidates.length === 0) candidates = [...ORACLE_DECK];

    const picked = candidates[Math.floor(Math.random() * candidates.length)];

    updateState((s) => {
      const nextRecent = [...(s.oracle.lastDrawnIds || []), picked.id];
      s.oracle.lastDrawnIds =
        nextRecent.length >= ORACLE_DECK.length ? [picked.id] : nextRecent;
      return s;
    });

    return picked;
  }

  function mount() {
    const state = loadState();
    const freeAvailable = !state.oracle.freeTasteUsed;

    containerEl.innerHTML = `
      <header class="stage-header">
        <p class="stage-eyebrow">MODULE 01 · ONE-LINE ORACLE</p>
        <h1 class="stage-title" id="oracle-stage-title">
          지금 머릿속 질문 하나,<br />떠올리고 꺼내보세요
        </h1>
        <p class="stage-desc" id="oracle-stage-desc">
          90s 인디 영화 · 셀 애니 · 딥 블랙 명조 카드
        </p>
      </header>

      <section class="card-stage" id="oracle-card-stage" aria-live="polite">
        <div class="card-frame" id="oracle-card-frame" data-ratio="3:4">
          <div class="develop-overlay" id="develop-overlay" aria-hidden="true">
            <span class="develop-status" id="develop-status-text">장면을 인화하는 중</span>
          </div>
          <div class="reveal-layer" id="oracle-reveal-layer"></div>
        </div>

        <div class="oracle-reflection" id="oracle-reflection" hidden>
          <div class="reflection-meta">
            <span id="reflection-style-label"></span>
            <span id="reflection-number-label"></span>
          </div>
          <p class="reflection-note" id="reflection-note-text"></p>
        </div>
      </section>

      <section class="oracle-controls" id="oracle-controls"></section>
    `;

    if (viewState === 'idle') {
      renderIdleView(freeAvailable);
    } else if (viewState === 'taste' && activeCard) {
      renderTasteContent(false);
    } else if (viewState === 'print' && activeCard && currentRender) {
      renderPrintContent(false);
    }
  }

  function renderIdleView(freeAvailable) {
    viewState = 'idle';
    const stageEl = containerEl.querySelector('#oracle-card-stage');
    const frameEl = containerEl.querySelector('#oracle-card-frame');
    const layerEl = containerEl.querySelector('#oracle-reveal-layer');
    const reflectionEl = containerEl.querySelector('#oracle-reflection');
    const controlsEl = containerEl.querySelector('#oracle-controls');
    const titleEl = containerEl.querySelector('#oracle-stage-title');
    const descEl = containerEl.querySelector('#oracle-stage-desc');

    if (!frameEl || !layerEl || !controlsEl) return;

    stageEl.dataset.wide = 'false';
    frameEl.dataset.ratio = '3:4';
    reflectionEl.hidden = true;
    reflectionEl.classList.remove('is-visible');

    titleEl.innerHTML = '지금 머릿속 질문 하나,<br />떠올리고 꺼내보세요';
    descEl.textContent = freeAvailable
      ? '첫 1회는 텍스트로 무료 맛보기 · 24종 촌철살인·사유 문장'
      : '90s 인디 영화(16:9) · 셀 애니(4:3) · 딥 블랙 명조(9:16)';

    layerEl.className = 'reveal-layer';
    layerEl.innerHTML = `
      <button type="button" class="plate-idle" id="idle-plate-trigger" aria-label="한줄점괘 카드 뽑기">
        <div class="plate-idle-top">
          <span>UNEXPOSED</span>
          <span>MOLLA.</span>
        </div>
        <div class="plate-idle-center">
          <span class="plate-rule" aria-hidden="true"></span>
          <p class="plate-prompt">타로 한 장 뽑듯,<br />오늘의 한 줄을 인화합니다</p>
          <span class="plate-hint">화면을 눌러 조용히 시작</span>
        </div>
        <div class="plate-idle-bottom">
          <span class="plate-mode-tag">${freeAvailable ? 'FREE TASTE · 1/1' : '1080PX+ PNG PRINT'}</span>
          <span class="plate-mode-tag">${freeAvailable ? '₩0' : '₩300'}</span>
        </div>
      </button>
    `;

    controlsEl.innerHTML = `
      <div class="question-box">
        <label class="sr-only" for="oracle-question-input">마음속 질문 한 줄</label>
        <input
          type="text"
          id="oracle-question-input"
          class="question-input"
          maxlength="32"
          placeholder="마음속 질문 한 줄 (입력하지 않아도 돼요)"
          value="${escapeHtml(activeQuestion)}"
          autocomplete="off"
        />
        <div class="question-options">
          <label class="stamp-toggle">
            <input
              type="checkbox"
              id="include-question-toggle"
              ${includeQuestionOnCard ? 'checked' : ''}
            />
            <span>인화 카드에 질문 메모 함께 남기기</span>
          </label>
          <span id="question-char-count">${activeQuestion.length}/32</span>
        </div>
      </div>

      <button type="button" class="btn-primary" id="primary-draw-btn">
        ${freeAvailable ? '무료로 한 줄 먼저 보기' : '이미지 카드 인화하기 · ₩300'}
      </button>

      <p class="helper-caption">
        ${
          freeAvailable
            ? '첫 뽑기는 텍스트 무료 · 다음부터 고화질 이미지 카드 ₩300'
            : '1080px+ 고화질 PNG 저장 · 내 보관함 자동 기록'
        }
      </p>
    `;

    const inputEl = controlsEl.querySelector('#oracle-question-input');
    const charCountEl = controlsEl.querySelector('#question-char-count');
    const toggleEl = controlsEl.querySelector('#include-question-toggle');
    const drawBtn = controlsEl.querySelector('#primary-draw-btn');
    const plateBtn = layerEl.querySelector('#idle-plate-trigger');

    inputEl.addEventListener('input', () => {
      activeQuestion = inputEl.value;
      charCountEl.textContent = `${activeQuestion.length}/32`;
    });

    toggleEl.addEventListener('change', () => {
      includeQuestionOnCard = toggleEl.checked;
    });

    const triggerDraw = () => {
      if (isBusy) return;
      playAnalogClick();
      activeQuestion = inputEl.value.trim();
      includeQuestionOnCard = toggleEl.checked;
      const latest = loadState();
      if (!latest.oracle.freeTasteUsed) {
        startFreeTasteFlow();
      } else {
        startNewPaidPrintFlow();
      }
    };

    drawBtn.addEventListener('click', triggerDraw);
    plateBtn.addEventListener('click', triggerDraw);
  }

  /**
   * Darkroom Mist-Clearing Choreography (화면 소프트 블러 → 카드 안개 걷힘 blur→선명)
   */
  async function runDarkroomDevelop(statusMessage, targetRatio, asyncPrepareWork) {
    isBusy = true;
    const stageEl = containerEl.querySelector('#oracle-card-stage');
    const frameEl = containerEl.querySelector('#oracle-card-frame');
    const statusEl = containerEl.querySelector('#develop-status-text');
    const layerEl = containerEl.querySelector('#oracle-reveal-layer');
    const reflectionEl = containerEl.querySelector('#oracle-reflection');

    reflectionEl.classList.remove('is-visible');
    statusEl.textContent = statusMessage;

    // 1. Gently dim & soft-blur surrounding UI while entering darkroom focus
    appShellEl.classList.add('is-developing');
    frameEl.classList.add('state-developing');

    // 2. Prepare image/canvas alongside a calm minimum breathing beat (580ms)
    const [workResult] = await Promise.all([asyncPrepareWork(), sleep(580)]);

    // 3. Adjust frame ratio smoothly for 16:9 cinema / 4:3 anime / 9:16 deepblack
    stageEl.dataset.wide = targetRatio === '16:9' || targetRatio === '4:3' ? 'true' : 'false';
    frameEl.dataset.ratio = targetRatio;

    // 4. Mount revealed content in blurred mist state & force reflow
    layerEl.className = 'reveal-layer is-mist';
    workResult.applyContent(layerEl);
    void layerEl.offsetWidth;

    // 5. Lift veil & clear mist smoothly into razor-sharp focus
    frameEl.classList.remove('state-developing');
    requestAnimationFrame(() => {
      layerEl.classList.remove('is-mist');
      layerEl.classList.add('is-clearing');
    });

    await sleep(620);
    appShellEl.classList.remove('is-developing');

    await sleep(340);
    if (typeof workResult.afterReveal === 'function') {
      workResult.afterReveal();
    }
    isBusy = false;
  }

  async function startFreeTasteFlow() {
    const picked = drawNextCard();
    activeCard = picked;
    activeDateLabel = formatDateStamp();
    viewState = 'taste';

    updateState((s) => {
      s.oracle.freeTasteUsed = true;
      return s;
    });

    await runDarkroomDevelop('오늘의 한 줄을 고르는 중', '3:4', async () => ({
      applyContent(layerEl) {
        layerEl.innerHTML = buildTasteCardHtml(picked, activeQuestion);
      },
      afterReveal() {
        renderTasteContent(true);
      },
    }));
  }

  function buildTasteCardHtml(card, question) {
    const meta = getStyleMeta(card);
    const qHtml = question
      ? `<p class="taste-question-echo">“${escapeHtml(question)}”</p>`
      : '';

    return `
      <article class="taste-card" aria-label="무료 텍스트 맛보기 카드">
        <div class="taste-top">
          <span>NO. ${card.number}</span>
          <span class="taste-badge">오늘의 첫 맛보기</span>
        </div>

        <div class="taste-body">
          <p class="taste-quote">${escapeHtml(card.headline)}</p>
          ${qHtml}
        </div>

        <div class="taste-footer">
          <p class="taste-lock-copy">
            <strong>${escapeHtml(meta.label)} (${meta.ratio})</strong> 프레임이 잠겨 있어요.<br />
            ₩300으로 고화질 이미지 카드를 인화해 소장할 수 있습니다.
          </p>
        </div>
      </article>
    `;
  }

  function renderTasteContent(alreadyInDom) {
    viewState = 'taste';
    const meta = getStyleMeta(activeCard);
    const stageEl = containerEl.querySelector('#oracle-card-stage');
    const frameEl = containerEl.querySelector('#oracle-card-frame');
    const layerEl = containerEl.querySelector('#oracle-reveal-layer');
    const reflectionEl = containerEl.querySelector('#oracle-reflection');
    const controlsEl = containerEl.querySelector('#oracle-controls');
    const titleEl = containerEl.querySelector('#oracle-stage-title');
    const descEl = containerEl.querySelector('#oracle-stage-desc');

    stageEl.dataset.wide = 'false';
    frameEl.dataset.ratio = '3:4';
    if (!alreadyInDom) {
      layerEl.className = 'reveal-layer';
      layerEl.innerHTML = buildTasteCardHtml(activeCard, activeQuestion);
    }

    titleEl.innerHTML = '오늘의 한 줄이<br />도착했어요';
    descEl.textContent = `${activeCard.toneLabel} · 마음에 남는다면 이미지 카드로 인화해 보세요`;

    containerEl.querySelector('#reflection-style-label').textContent =
      `인화 예정 포맷 · ${meta.label} (${meta.ratio})`;
    containerEl.querySelector('#reflection-number-label').textContent =
      `NO. ${activeCard.number}`;
    containerEl.querySelector('#reflection-note-text').textContent =
      '고화질 PNG로 인화하면 보관함에 자동 저장되고, 추후 미니몰라 페이지에도 붙일 수 있어요.';
    reflectionEl.hidden = false;
    requestAnimationFrame(() => reflectionEl.classList.add('is-visible'));

    controlsEl.innerHTML = `
      <button type="button" class="btn-primary" id="upgrade-taste-btn">
        ₩300으로 이 문장 이미지 카드 인화하기
      </button>
      <div class="btn-row-split">
        <button type="button" class="btn-secondary" id="taste-redraw-btn">
          새 질문으로 뽑기
        </button>
        <button type="button" class="btn-secondary" id="taste-builder-btn">
          미니몰라 미리보기
        </button>
      </div>
      <p class="helper-caption">무료 맛보기를 사용했어요 · 인화 시 ${meta.sizeLabel} 고화질 PNG 저장</p>
    `;

    controlsEl.querySelector('#upgrade-taste-btn').addEventListener('click', () => {
      if (isBusy) return;
      upgradeCurrentCardToPrint();
    });

    controlsEl.querySelector('#taste-redraw-btn').addEventListener('click', () => {
      if (isBusy) return;
      activeQuestion = '';
      renderIdleView(false);
    });

    controlsEl.querySelector('#taste-builder-btn').addEventListener('click', () => {
      onOpenBuilderBridge();
    });
  }

  async function upgradeCurrentCardToPrint() {
    const meta = getStyleMeta(activeCard);
    const payResult = await payment.requestMicroPayment({
      itemName: `한줄점괘 이미지 카드 인화 (NO. ${activeCard.number})`,
      itemSub: `${meta.label} (${meta.sizeLabel}) · PNG 저장 + 보관함 소장`,
      amountKRW: 300,
    });

    if (!payResult.approved) return;

    playAnalogClick();
    await developAndStorePrintCard(
      activeCard,
      activeQuestion,
      includeQuestionOnCard,
      activeDateLabel
    );
  }

  async function startNewPaidPrintFlow() {
    const payResult = await payment.requestMicroPayment({
      itemName: '한줄점괘 이미지 카드 인화',
      itemSub: '90s 영화(16:9) · 셀 애니(4:3) · 딥 블랙 명조(9:16)',
      amountKRW: 300,
    });

    if (!payResult.approved) return;

    const picked = drawNextCard();
    activeCard = picked;
    activeDateLabel = formatDateStamp();
    await developAndStorePrintCard(
      picked,
      activeQuestion,
      includeQuestionOnCard,
      activeDateLabel
    );
  }

  async function developAndStorePrintCard(
    card,
    question,
    includeQ,
    dateLabel,
    skipSave = false
  ) {
    renderMode = 'native';
    viewState = 'print';
    const meta = getStyleMeta(card);

    await runDarkroomDevelop('장면을 인화하는 중', meta.ratio, async () => {
      revokeCurrentUrl();
      const rendered = await renderOracleCardPng(card, {
        mode: renderMode,
        question,
        includeQuestion: includeQ,
        dateLabel,
      });
      currentRender = rendered;

      if (!skipSave) {
        const uid = `oracle_${card.id}_${Date.now().toString(36)}`;
        addInventoryItem({
          uid,
          module: 'oracle',
          itemType: 'oracle_card',
          assetId: card.id,
          number: card.number,
          style: card.style,
          styleLabel: meta.label,
          toneLabel: card.toneLabel,
          image: card.image,
          headline: card.headline,
          question,
          includeQuestion: includeQ,
          createdAt: new Date().toISOString(),
          dateLabel,
          pinnedToPage: false,
        });

        updateState((s) => {
          s.oracle.totalPaidPrints = (s.oracle.totalPaidPrints || 0) + 1;
          return s;
        });
        onInventoryChange();
      }

      return {
        applyContent(layerEl) {
          layerEl.innerHTML = buildPrintImageHtml(rendered.dataUrl, card);
        },
        afterReveal() {
          renderPrintContent(true);
          if (!skipSave) {
            showToast('인화 완료 · 보관함에 자동 저장되었어요');
          }
        },
      };
    });
  }

  function buildPrintImageHtml(dataUrl, card) {
    return `
      <div class="print-image-wrap">
        <img
          src="${dataUrl}"
          alt="MOLLA 한줄점괘 카드 ${card.number}: ${escapeHtml(card.headline.replace(/\n/g, ' '))}"
          class="print-image"
          id="rendered-print-img"
        />
      </div>
    `;
  }

  function renderPrintContent(alreadyInDom) {
    viewState = 'print';
    const meta = getStyleMeta(activeCard);
    const activeRatio = renderMode === 'wallpaper' ? '9:16' : meta.ratio;
    const stageEl = containerEl.querySelector('#oracle-card-stage');
    const frameEl = containerEl.querySelector('#oracle-card-frame');
    const layerEl = containerEl.querySelector('#oracle-reveal-layer');
    const reflectionEl = containerEl.querySelector('#oracle-reflection');
    const controlsEl = containerEl.querySelector('#oracle-controls');
    const titleEl = containerEl.querySelector('#oracle-stage-title');
    const descEl = containerEl.querySelector('#oracle-stage-desc');

    stageEl.dataset.wide = activeRatio === '16:9' || activeRatio === '4:3' ? 'true' : 'false';
    frameEl.dataset.ratio = activeRatio;

    if (!alreadyInDom && currentRender) {
      layerEl.className = 'reveal-layer';
      layerEl.innerHTML = buildPrintImageHtml(currentRender.dataUrl, activeCard);
    }

    titleEl.innerHTML = '카드가 선명하게<br />인화되었어요';
    descEl.textContent = `${meta.label} · ${currentRender ? `${currentRender.width}×${currentRender.height}` : meta.sizeLabel} PNG`;

    containerEl.querySelector('#reflection-style-label').textContent =
      `${meta.label} · ${activeCard.toneLabel}`;
    containerEl.querySelector('#reflection-number-label').textContent =
      `NO. ${activeCard.number} · ${activeDateLabel}`;
    containerEl.querySelector('#reflection-note-text').textContent =
      activeCard.headline.replace(/\n/g, ' ');
    reflectionEl.hidden = false;
    requestAnimationFrame(() => reflectionEl.classList.add('is-visible'));

    const showFormatToggle = activeCard.style !== 'deepblack';
    const ratioSwitcherHtml = showFormatToggle
      ? `
        <div class="ratio-switcher" role="group" aria-label="저장 비율 선택">
          <button
            type="button"
            class="ratio-btn"
            data-mode="native"
            aria-pressed="${renderMode === 'native' ? 'true' : 'false'}"
          >
            오리지널 (${meta.ratio} · ${meta.sizeLabel})
          </button>
          <button
            type="button"
            class="ratio-btn"
            data-mode="wallpaper"
            aria-pressed="${renderMode === 'wallpaper' ? 'true' : 'false'}"
          >
            배경화면 (9:16 · 1080×1920)
          </button>
        </div>
      `
      : '';

    controlsEl.innerHTML = `
      ${ratioSwitcherHtml}

      <button type="button" class="btn-primary" id="save-png-btn">
        고화질 PNG 저장하기
      </button>

      <div class="btn-row-split">
        <button type="button" class="btn-secondary" id="print-again-btn">
          한 번 더 뽑기 · ₩300
        </button>
        <button type="button" class="btn-secondary" id="pin-to-molla-btn">
          미니몰라에 붙이기
        </button>
      </div>

      <p class="ios-save-tip">
        아이폰 사파리에서는 카드를 길게 눌러 사진 앱에 바로 저장할 수도 있어요
      </p>
    `;

    controlsEl.querySelectorAll('.ratio-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextMode = btn.dataset.mode;
        if (isBusy || nextMode === renderMode) return;
        isBusy = true;
        renderMode = nextMode;
        const nextRatio = nextMode === 'wallpaper' ? '9:16' : meta.ratio;
        stageEl.dataset.wide = nextRatio === '16:9' || nextRatio === '4:3' ? 'true' : 'false';
        frameEl.dataset.ratio = nextRatio;

        controlsEl.querySelectorAll('.ratio-btn').forEach((b) => {
          b.setAttribute('aria-pressed', b.dataset.mode === nextMode ? 'true' : 'false');
        });

        try {
          revokeCurrentUrl();
          const rendered = await renderOracleCardPng(activeCard, {
            mode: renderMode,
            question: activeQuestion,
            includeQuestion: includeQuestionOnCard,
            dateLabel: activeDateLabel,
          });
          currentRender = rendered;
          const imgEl = containerEl.querySelector('#rendered-print-img');
          if (imgEl) imgEl.src = rendered.dataUrl;
          descEl.textContent = `${meta.label} · ${rendered.width}×${rendered.height} PNG`;
          showToast(
            nextMode === 'wallpaper'
              ? '9:16 배경화면(1080×1920)으로 인화했어요'
              : `오리지널 ${meta.ratio}(${meta.sizeLabel})로 인화했어요`
          );
        } finally {
          isBusy = false;
        }
      });
    });

    controlsEl.querySelector('#save-png-btn').addEventListener('click', async () => {
      if (!currentRender || isBusy) return;
      const slug = renderMode === 'wallpaper' ? 'wallpaper' : activeCard.style;
      const filename = `molla-oracle-${activeCard.number}-${slug}.png`;
      const result = await saveRenderedPng(currentRender.blob, filename);
      if (result.method === 'download') {
        showToast('고화질 PNG 저장을 시작했어요');
      } else if (result.method === 'share') {
        showToast('공유 시트에서 이미지 저장을 완료했어요');
      }
    });

    controlsEl.querySelector('#print-again-btn').addEventListener('click', () => {
      if (isBusy) return;
      activeQuestion = '';
      renderIdleView(false);
    });

    controlsEl.querySelector('#pin-to-molla-btn').addEventListener('click', () => {
      onOpenBuilderBridge(activeCard);
    });
  }

  async function openArchivedCard(item) {
    if (isBusy) return;
    const fromDeck = ORACLE_DECK.find((c) => c.id === item.assetId);
    activeCard = fromDeck || {
      id: item.assetId,
      number: item.number,
      style: item.style || 'cinema',
      toneLabel: item.toneLabel || '한줄점괘',
      image: item.image,
      headline: item.headline,
    };
    activeQuestion = item.question || '';
    includeQuestionOnCard = Boolean(item.includeQuestion);
    activeDateLabel = item.dateLabel || formatDateStamp();

    if (!containerEl.querySelector('#oracle-card-frame')) {
      mount();
    }

    await developAndStorePrintCard(
      activeCard,
      activeQuestion,
      includeQuestionOnCard,
      activeDateLabel,
      true
    );
  }

  function resetToFreshIdle() {
    revokeCurrentUrl();
    activeCard = null;
    activeQuestion = '';
    includeQuestionOnCard = false;
    renderMode = 'native';
    viewState = 'idle';
    mount();
  }

  return {
    mount,
    openArchivedCard,
    resetToFreshIdle,
  };
}
