/**
 * Mini MOLLA — Module 01: 한줄점괘 가챠 Controller
 *
 * 흐름:
 * 1) idle: 질문 떠올리기 (선택 1줄 입력) + 무광 암실 플레이트
 * 2) free_taste: 1회 무료 텍스트 맛보기 (안개 걷힘 연출 → 모노크롬 명조 텍스트 카드)
 * 3) paid_print: ₩300 인화 결제 → ./assets/cards/ 실사·셀·딥블랙 에셋 + Canvas 1080px+ PNG 합성
 *    → 안개 걷히듯(blur → 선명) 차분한 인화 연출 → 3:4 / 9:16 PNG 저장 & 보관함 자동 소장
 */

import { ORACLE_DECK } from '../data/oracle-deck.js';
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

export function createOracleModule({
  containerEl,
  appShellEl,
  payment,
  onInventoryChange,
  onOpenBuilderBridge,
  showToast,
}) {
  // Module local runtime state
  let viewState = 'idle'; // 'idle' | 'taste' | 'print'
  let isBusy = false;
  let activeCard = null;
  let activeQuestion = '';
  let includeQuestionOnCard = false;
  let activeDateLabel = formatDateStamp();
  let activeRatio = '3:4';
  let currentRender = null; // { blob, dataUrl, width, height, ratio }

  function revokeCurrentUrl() {
    if (currentRender && currentRender.dataUrl) {
      URL.revokeObjectURL(currentRender.dataUrl);
      currentRender = null;
    }
  }

  /**
   * Pick a fresh oracle card avoiding immediate repeats
   */
  function drawNextCard() {
    const state = loadState();
    const recent = new Set(state.oracle.lastDrawnIds || []);
    let candidates = ORACLE_DECK.filter((c) => !recent.has(c.id));

    if (candidates.length === 0) {
      candidates = [...ORACLE_DECK];
    }

    const picked = candidates[Math.floor(Math.random() * candidates.length)];

    updateState((s) => {
      const nextRecent = [...(s.oracle.lastDrawnIds || []), picked.id];
      s.oracle.lastDrawnIds =
        nextRecent.length >= ORACLE_DECK.length ? [picked.id] : nextRecent;
      return s;
    });

    return picked;
  }

  /**
   * Render module scaffold into main stage
   */
  function mount() {
    const state = loadState();
    const freeAvailable = !state.oracle.freeTasteUsed;

    containerEl.innerHTML = `
      <header class="stage-header">
        <p class="stage-eyebrow">MODULE 01 · ONE-LINE ORACLE</p>
        <h1 class="stage-title" id="oracle-stage-title">
          질문 하나를 떠올리고<br />한 줄을 꺼내보세요
        </h1>
        <p class="stage-desc" id="oracle-stage-desc">
          90년대 인디 필름 · 셀 프레임 · 딥 블랙 명조 카드
        </p>
      </header>

      <section class="card-stage" aria-live="polite">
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
    const frameEl = containerEl.querySelector('#oracle-card-frame');
    const layerEl = containerEl.querySelector('#oracle-reveal-layer');
    const reflectionEl = containerEl.querySelector('#oracle-reflection');
    const controlsEl = containerEl.querySelector('#oracle-controls');
    const titleEl = containerEl.querySelector('#oracle-stage-title');
    const descEl = containerEl.querySelector('#oracle-stage-desc');

    if (!frameEl || !layerEl || !controlsEl) return;

    frameEl.dataset.ratio = '3:4';
    reflectionEl.hidden = true;
    reflectionEl.classList.remove('is-visible');

    titleEl.innerHTML = '질문 하나를 떠올리고<br />한 줄을 꺼내보세요';
    descEl.textContent = freeAvailable
      ? '첫 1회는 텍스트로 무료 체험할 수 있어요'
      : '90년대 인디 필름 · 셀 프레임 · 딥 블랙 명조 카드';

    layerEl.className = 'reveal-layer';
    layerEl.innerHTML = `
      <button type="button" class="plate-idle" id="idle-plate-trigger" aria-label="한줄점괘 카드 뽑기">
        <div class="plate-idle-top">
          <span>UNEXPOSED</span>
          <span>MINI MOLLA</span>
        </div>
        <div class="plate-idle-center">
          <span class="plate-rule" aria-hidden="true"></span>
          <p class="plate-prompt">지금 마음에 걸린 질문 하나를<br />조용히 떠올려 보세요</p>
          <span class="plate-hint">화면을 눌러 인화 시작</span>
        </div>
        <div class="plate-idle-bottom">
          <span class="plate-mode-tag">${freeAvailable ? 'FREE TASTE · 1/1' : '1080PX PNG PRINT'}</span>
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
          maxlength="36"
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
          <span id="question-char-count">${activeQuestion.length}/36</span>
        </div>
      </div>

      <button type="button" class="btn-primary" id="primary-draw-btn">
        ${freeAvailable ? '무료로 한 줄 먼저 보기' : '새 이미지 카드 인화하기 · ₩300'}
      </button>

      <p class="helper-caption">
        ${
          freeAvailable
            ? '첫 1회 텍스트 무료 맛보기 · 1080px 고화질 이미지 카드 ₩300'
            : '1080px 고화질 PNG 저장 · 내 보관함에 자동 소장'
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
      charCountEl.textContent = `${activeQuestion.length}/36`;
    });

    toggleEl.addEventListener('change', () => {
      includeQuestionOnCard = toggleEl.checked;
    });

    const triggerDraw = () => {
      if (isBusy) return;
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
   * Calm Darkroom Mist-Clearing Choreography (blur -> sharp)
   * No toy capsules or bouncy gimmicks.
   */
  async function runDarkroomDevelop(statusMessage, asyncPrepareWork) {
    isBusy = true;
    const frameEl = containerEl.querySelector('#oracle-card-frame');
    const statusEl = containerEl.querySelector('#develop-status-text');
    const layerEl = containerEl.querySelector('#oracle-reveal-layer');
    const reflectionEl = containerEl.querySelector('#oracle-reflection');

    reflectionEl.classList.remove('is-visible');
    statusEl.textContent = statusMessage;

    // 1. Gently blur the surrounding screen and enter darkroom focus
    appShellEl.classList.add('is-developing');
    frameEl.classList.add('state-developing');

    // 2. Run actual render / draw work alongside a quiet minimum breathing beat (580ms)
    const [workResult] = await Promise.all([
      asyncPrepareWork(),
      sleep(580),
    ]);

    // 3. Place new content inside reveal layer in blurred mist state
    layerEl.className = 'reveal-layer is-mist';
    workResult.applyContent(layerEl);

    // Force browser style flush so transition from blur(22px) -> blur(0px) always fires cleanly
    void layerEl.offsetWidth;

    // 4. Dissolve darkroom veil & clear the mist smoothly into crisp focus
    frameEl.classList.remove('state-developing');
    requestAnimationFrame(() => {
      layerEl.classList.remove('is-mist');
      layerEl.classList.add('is-clearing');
    });

    // 5. Gently unblur surrounding chrome halfway through the print clearing
    await sleep(620);
    appShellEl.classList.remove('is-developing');

    await sleep(360);
    if (typeof workResult.afterReveal === 'function') {
      workResult.afterReveal();
    }

    isBusy = false;
  }

  /**
   * Flow A: 1회 무료 텍스트 맛보기
   */
  async function startFreeTasteFlow() {
    const picked = drawNextCard();
    activeCard = picked;
    activeDateLabel = formatDateStamp();
    viewState = 'taste';

    updateState((s) => {
      s.oracle.freeTasteUsed = true;
      return s;
    });

    await runDarkroomDevelop('한 줄을 고르는 중', async () => ({
      applyContent(layerEl) {
        layerEl.innerHTML = buildTasteCardHtml(picked, activeQuestion);
      },
      afterReveal() {
        renderTasteContent(true);
      },
    }));
  }

  function buildTasteCardHtml(card, question) {
    const qHtml = question
      ? `<p class="taste-question-echo">“${escapeHtml(question)}”</p>`
      : '';

    return `
      <article class="taste-card" aria-label="무료 텍스트 맛보기 카드">
        <div class="taste-top">
          <span>NO. ${card.number}</span>
          <span class="taste-badge">텍스트 맛보기</span>
        </div>

        <div class="taste-body">
          <p class="taste-quote">${escapeHtml(card.headline)}</p>
          ${qHtml}
        </div>

        <div class="taste-footer">
          <p class="taste-lock-copy">
            <strong>${escapeHtml(card.styleLabel)}</strong> 배경이 잠겨 있어요.<br />
            1080px 고화질 카드로 인화해 소장할 수 있습니다.
          </p>
        </div>
      </article>
    `;
  }

  function renderTasteContent(alreadyInDom) {
    viewState = 'taste';
    const frameEl = containerEl.querySelector('#oracle-card-frame');
    const layerEl = containerEl.querySelector('#oracle-reveal-layer');
    const reflectionEl = containerEl.querySelector('#oracle-reflection');
    const controlsEl = containerEl.querySelector('#oracle-controls');
    const titleEl = containerEl.querySelector('#oracle-stage-title');
    const descEl = containerEl.querySelector('#oracle-stage-desc');

    frameEl.dataset.ratio = '3:4';
    if (!alreadyInDom) {
      layerEl.className = 'reveal-layer';
      layerEl.innerHTML = buildTasteCardHtml(activeCard, activeQuestion);
    }

    titleEl.innerHTML = '오늘의 한 줄이<br />도착했어요';
    descEl.textContent = '마음에 남는다면 고화질 이미지 카드로 인화해 보세요';

    containerEl.querySelector('#reflection-style-label').textContent =
      `예정 프레임 · ${activeCard.styleLabel}`;
    containerEl.querySelector('#reflection-number-label').textContent =
      `NO. ${activeCard.number}`;
    containerEl.querySelector('#reflection-note-text').textContent = activeCard.note;
    reflectionEl.hidden = false;
    requestAnimationFrame(() => reflectionEl.classList.add('is-visible'));

    controlsEl.innerHTML = `
      <button type="button" class="btn-primary" id="upgrade-taste-btn">
        이 문장으로 이미지 카드 인화하기 · ₩300
      </button>
      <div class="btn-row-split">
        <button type="button" class="btn-secondary" id="taste-redraw-btn">
          새 질문으로 뽑기
        </button>
        <button type="button" class="btn-secondary" id="taste-builder-btn">
          미니몰라 미리보기
        </button>
      </div>
      <p class="helper-caption">무료 맛보기를 사용했어요 · 인화 시 1080px PNG 저장 &amp; 보관함 영구 소장</p>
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

  /**
   * Flow B: Upgrade the exact free-taste oracle into a ₩300 high-res image card
   */
  async function upgradeCurrentCardToPrint() {
    const payResult = await payment.requestMicroPayment({
      itemName: `한줄점괘 이미지 카드 인화 (NO. ${activeCard.number})`,
      itemSub: `${activeCard.styleLabel} · 1080px 고화질 PNG + 보관함 소장`,
      amountKRW: 300,
    });

    if (!payResult.approved) return;

    await developAndStorePrintCard(activeCard, activeQuestion, includeQuestionOnCard, activeDateLabel);
  }

  /**
   * Flow C: Draw a brand-new ₩300 high-res image card directly
   */
  async function startNewPaidPrintFlow() {
    const payResult = await payment.requestMicroPayment({
      itemName: '한줄점괘 이미지 카드 인화',
      itemSub: '90s 인디 필름·셀 프레임·딥 블랙 명조 · 1080px PNG',
      amountKRW: 300,
    });

    if (!payResult.approved) return;

    const picked = drawNextCard();
    activeCard = picked;
    activeDateLabel = formatDateStamp();
    await developAndStorePrintCard(picked, activeQuestion, includeQuestionOnCard, activeDateLabel);
  }

  /**
   * Composite high-res 1080px PNG, animate blur -> sharp reveal, and persist to Archive
   */
  async function developAndStorePrintCard(card, question, includeQ, dateLabel, skipSave = false) {
    activeRatio = '3:4';
    viewState = 'print';

    await runDarkroomDevelop('장면을 인화하는 중', async () => {
      revokeCurrentUrl();
      const rendered = await renderOracleCardPng(card, {
        ratio: activeRatio,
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
          styleLabel: card.styleLabel,
          layout: card.layout,
          scrimStrength: card.scrimStrength,
          image: card.image,
          headline: card.headline,
          note: card.note,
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
          alt="미니몰라 한줄점괘 카드 ${card.number}: ${escapeHtml(card.headline.replace(/\n/g, ' '))}"
          class="print-image"
          id="rendered-print-img"
        />
      </div>
    `;
  }

  function renderPrintContent(alreadyInDom) {
    viewState = 'print';
    const frameEl = containerEl.querySelector('#oracle-card-frame');
    const layerEl = containerEl.querySelector('#oracle-reveal-layer');
    const reflectionEl = containerEl.querySelector('#oracle-reflection');
    const controlsEl = containerEl.querySelector('#oracle-controls');
    const titleEl = containerEl.querySelector('#oracle-stage-title');
    const descEl = containerEl.querySelector('#oracle-stage-desc');

    frameEl.dataset.ratio = activeRatio;

    if (!alreadyInDom && currentRender) {
      layerEl.className = 'reveal-layer';
      layerEl.innerHTML = buildPrintImageHtml(currentRender.dataUrl, activeCard);
    }

    titleEl.innerHTML = '카드가 선명하게<br />인화되었어요';
    descEl.textContent = `${activeCard.styleLabel} · 1080px 고화질 PNG 저장 준비 완료`;

    containerEl.querySelector('#reflection-style-label').textContent = activeCard.styleLabel;
    containerEl.querySelector('#reflection-number-label').textContent =
      `NO. ${activeCard.number} · ${activeDateLabel}`;
    containerEl.querySelector('#reflection-note-text').textContent = activeCard.note;
    reflectionEl.hidden = false;
    requestAnimationFrame(() => reflectionEl.classList.add('is-visible'));

    controlsEl.innerHTML = `
      <div class="ratio-switcher" role="group" aria-label="저장 비율 선택">
        <button
          type="button"
          class="ratio-btn"
          data-ratio="3:4"
          aria-pressed="${activeRatio === '3:4' ? 'true' : 'false'}"
        >
          3:4 카드 (1080×1440)
        </button>
        <button
          type="button"
          class="ratio-btn"
          data-ratio="9:16"
          aria-pressed="${activeRatio === '9:16' ? 'true' : 'false'}"
        >
          9:16 스토리 (1080×1920)
        </button>
      </div>

      <button type="button" class="btn-primary" id="save-png-btn">
        1080px PNG 저장하기
      </button>

      <div class="btn-row-split">
        <button type="button" class="btn-secondary" id="print-again-btn">
          다시 뽑기 · ₩300
        </button>
        <button type="button" class="btn-secondary" id="pin-to-molla-btn">
          미니몰라에 붙이기
        </button>
      </div>

      <p class="ios-save-tip">
        아이폰 사파리에서는 카드를 길게 눌러 바로 사진 앱에 저장할 수도 있어요
      </p>
    `;

    // Ratio switch handler (re-composites 1080px PNG cleanly)
    controlsEl.querySelectorAll('.ratio-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextRatio = btn.dataset.ratio;
        if (isBusy || nextRatio === activeRatio) return;
        isBusy = true;
        activeRatio = nextRatio;
        frameEl.dataset.ratio = nextRatio;

        controlsEl.querySelectorAll('.ratio-btn').forEach((b) => {
          b.setAttribute('aria-pressed', b.dataset.ratio === nextRatio ? 'true' : 'false');
        });

        try {
          revokeCurrentUrl();
          const rendered = await renderOracleCardPng(activeCard, {
            ratio: activeRatio,
            question: activeQuestion,
            includeQuestion: includeQuestionOnCard,
            dateLabel: activeDateLabel,
          });
          currentRender = rendered;
          const imgEl = containerEl.querySelector('#rendered-print-img');
          if (imgEl) {
            imgEl.src = rendered.dataUrl;
          }
          showToast(
            nextRatio === '9:16'
              ? '9:16 스토리 규격(1080×1920)으로 인화했어요'
              : '3:4 카드 규격(1080×1440)으로 인화했어요'
          );
        } finally {
          isBusy = false;
        }
      });
    });

    // Save 1080px+ PNG
    controlsEl.querySelector('#save-png-btn').addEventListener('click', async () => {
      if (!currentRender || isBusy) return;
      const ratioSlug = activeRatio === '9:16' ? 'story' : 'card';
      const filename = `mini-molla-oracle-${activeCard.number}-${ratioSlug}.png`;
      const result = await saveRenderedPng(currentRender.blob, filename);
      if (result.method === 'download') {
        showToast('1080px 고화질 PNG 저장을 시작했어요');
      } else if (result.method === 'share') {
        showToast('공유 시트에서 이미지 저장을 완료했어요');
      }
    });

    // Draw another card
    controlsEl.querySelector('#print-again-btn').addEventListener('click', () => {
      if (isBusy) return;
      activeQuestion = '';
      renderIdleView(false);
    });

    // Connect to upcoming Mini MOLLA Builder
    controlsEl.querySelector('#pin-to-molla-btn').addEventListener('click', () => {
      onOpenBuilderBridge(activeCard);
    });
  }

  /**
   * Re-open any collected card from Archive Drawer (no extra payment!)
   */
  async function openArchivedCard(item) {
    if (isBusy) return;
    activeCard = {
      id: item.assetId,
      number: item.number,
      styleLabel: item.styleLabel,
      layout: item.layout || 'subtitle',
      scrimStrength: typeof item.scrimStrength === 'number' ? item.scrimStrength : 0.78,
      image: item.image,
      headline: item.headline,
      note: item.note,
    };
    activeQuestion = item.question || '';
    includeQuestionOnCard = Boolean(item.includeQuestion);
    activeDateLabel = item.dateLabel || formatDateStamp();

    // Ensure oracle module DOM is mounted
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
    activeRatio = '3:4';
    viewState = 'idle';
    mount();
  }

  return {
    mount,
    openArchivedCard,
    resetToFreshIdle,
  };
}
