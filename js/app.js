/**
 * Mini MOLLA — Platform Shell Bootstrap
 * 멀티 모듈 탭 전환, 통합 보관함(Archive), 미니몰라 빌더 브리지 관리
 */

import { PLATFORM_MODULES } from './data/modules.js';
import {
  loadState,
  toggleModuleInterest,
  markBuilderInterest,
  resetPilotState,
} from './core/storage.js';
import { createPaymentController } from './core/payment.js';
import { createOracleModule } from './modules/oracle-module.js';

function escapeHtml(text) {
  return String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function initApp() {
  const appShellEl = document.getElementById('app-shell');
  const moduleNavEl = document.getElementById('module-nav');
  const mainStageEl = document.getElementById('main-stage');
  const archiveCountEl = document.getElementById('archive-count');
  const archiveTriggerBtn = document.getElementById('archive-trigger-btn');
  const builderBridgeBtn = document.getElementById('builder-bridge-btn');
  const toastEl = document.getElementById('app-toast');

  // Bottom Sheets
  const paymentSheetEl = document.getElementById('payment-sheet');
  const archiveSheetEl = document.getElementById('archive-sheet');
  const builderSheetEl = document.getElementById('builder-sheet');

  let activeModuleId = 'oracle';
  let toastTimer = null;

  function showToast(message) {
    if (toastTimer) clearTimeout(toastTimer);
    toastEl.textContent = message;
    toastEl.classList.add('is-visible');
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('is-visible');
    }, 2400);
  }

  function openSheet(sheetEl) {
    sheetEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('sheet-open');
    requestAnimationFrame(() => {
      sheetEl.classList.add('is-open');
    });
  }

  function closeSheet(sheetEl) {
    sheetEl.classList.remove('is-open');
    sheetEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('sheet-open');
  }

  function updateArchiveBadge() {
    const state = loadState();
    const count = state.inventory.length;
    archiveCountEl.textContent = String(count);
    archiveCountEl.dataset.empty = count === 0 ? 'true' : 'false';
  }

  // Initialize Payment Adapter
  const payment = createPaymentController(paymentSheetEl);

  // Initialize Module 1: 한줄점괘
  const oracleModule = createOracleModule({
    containerEl: mainStageEl,
    appShellEl,
    payment,
    onInventoryChange: () => {
      updateArchiveBadge();
    },
    onOpenBuilderBridge: (card) => {
      renderBuilderSheet(card);
      openSheet(builderSheetEl);
    },
    showToast,
  });

  /**
   * Render Multi-Module Horizontal Navigation Tabs
   */
  function renderModuleNav() {
    moduleNavEl.innerHTML = PLATFORM_MODULES.map((mod) => {
      const selected = mod.id === activeModuleId;
      const soonTag =
        mod.status === 'upcoming' ? '<span class="module-tab-soon">예정</span>' : '';
      return `
        <button
          type="button"
          class="module-tab"
          role="tab"
          aria-selected="${selected ? 'true' : 'false'}"
          data-module-id="${mod.id}"
        >
          <span>${mod.name}</span>
          ${soonTag}
        </button>
      `;
    }).join('');
  }

  /**
   * Render Upcoming Module Preview (Module 2 & 3)
   */
  function renderUpcomingModule(mod) {
    const state = loadState();
    const isInterested = (state.waitlist.interestedModules || []).includes(mod.id);

    mainStageEl.innerHTML = `
      <section class="upcoming-panel">
        <article class="upcoming-card">
          <p class="upcoming-code">${mod.eyebrow}</p>
          <h1 class="upcoming-title">${mod.title}</h1>
          <p class="upcoming-desc">${mod.description}</p>
          <ul class="upcoming-list">
            ${mod.highlights.map((item) => `<li><span>${item}</span></li>`).join('')}
          </ul>
          <button type="button" class="btn-primary" id="upcoming-interest-btn">
            ${isInterested ? '오픈 알림을 신청해 두었어요' : '이 모듈 오픈 소식 먼저 받기'}
          </button>
          <button type="button" class="btn-ghost-link" id="back-to-oracle-btn" style="width:100%;margin-top:8px;">
            한줄점괘 먼저 체험하기
          </button>
        </article>
      </section>
    `;

    mainStageEl.querySelector('#upcoming-interest-btn').addEventListener('click', () => {
      const next = toggleModuleInterest(mod.id);
      const nowInterested = next.waitlist.interestedModules.includes(mod.id);
      renderUpcomingModule(mod);
      showToast(
        nowInterested
          ? `${mod.name} 오픈 관심 목록에 기록했어요`
          : '알림 신청을 취소했어요'
      );
    });

    mainStageEl.querySelector('#back-to-oracle-btn').addEventListener('click', () => {
      switchModule('oracle');
    });
  }

  function switchModule(moduleId) {
    activeModuleId = moduleId;
    renderModuleNav();
    const mod = PLATFORM_MODULES.find((m) => m.id === moduleId);
    if (!mod) return;

    if (mod.id === 'oracle') {
      oracleModule.mount();
    } else {
      renderUpcomingModule(mod);
    }
  }

  moduleNavEl.addEventListener('click', (event) => {
    const tab = event.target.closest('.module-tab');
    if (!tab) return;
    const id = tab.dataset.moduleId;
    if (id && id !== activeModuleId) {
      switchModule(id);
    }
  });

  /**
   * Render Archive Drawer (Unified Inventory for Mini MOLLA Builder)
   */
  function renderArchiveSheet() {
    const state = loadState();
    const bodyEl = archiveSheetEl.querySelector('#archive-sheet-body');
    const items = state.inventory;

    if (items.length === 0) {
      bodyEl.innerHTML = `
        <div class="archive-empty">
          아직 인화한 카드가 없어요.<br />
          한줄점괘 카드를 인화하면 이곳에 차곡차곡 모입니다.
        </div>
        <div class="archive-footer-tools">
          <span class="archive-storage-note">브라우저 기기 내 자동 보관</span>
          <button type="button" class="reset-test-btn" id="reset-pilot-btn">시범 테스트 초기화</button>
        </div>
      `;
    } else {
      bodyEl.innerHTML = `
        <div class="archive-grid">
          ${items
            .map(
              (item) => `
              <button type="button" class="archive-item" data-uid="${escapeHtml(item.uid)}">
                <div class="archive-thumb-wrap">
                  <img
                    src="${escapeHtml(item.image)}"
                    alt="카드 ${escapeHtml(item.number)}"
                    class="archive-thumb"
                    loading="lazy"
                  />
                  <div class="archive-thumb-caption">
                    <span class="archive-thumb-caption-text">${escapeHtml(item.headline.replace(/\n/g, ' '))}</span>
                  </div>
                </div>
                <div class="archive-meta">
                  <span>NO. ${escapeHtml(item.number)}</span>
                  <span>${escapeHtml(item.dateLabel)}</span>
                </div>
              </button>
            `
            )
            .join('')}
        </div>

        <button type="button" class="builder-bridge" id="archive-builder-cta" style="margin-bottom:4px;">
          <div>
            <div class="builder-bridge-title">소장한 ${items.length}개의 카드로 내 페이지 꾸미기</div>
            <div class="builder-bridge-sub">미니몰라 빌더 오픈 시 보관함이 그대로 연동됩니다</div>
          </div>
          <span class="builder-bridge-arrow" aria-hidden="true">→</span>
        </button>

        <div class="archive-footer-tools">
          <span class="archive-storage-note">카드를 눌러 1080px PNG로 다시 저장</span>
          <button type="button" class="reset-test-btn" id="reset-pilot-btn">시범 테스트 초기화</button>
        </div>
      `;

      bodyEl.querySelectorAll('.archive-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const uid = btn.dataset.uid;
          const found = items.find((x) => x.uid === uid);
          if (!found) return;
          closeSheet(archiveSheetEl);
          if (activeModuleId !== 'oracle') {
            activeModuleId = 'oracle';
            renderModuleNav();
          }
          oracleModule.openArchivedCard(found);
        });
      });

      const archiveBuilderBtn = bodyEl.querySelector('#archive-builder-cta');
      if (archiveBuilderBtn) {
        archiveBuilderBtn.addEventListener('click', () => {
          closeSheet(archiveSheetEl);
          renderBuilderSheet(items[0]);
          openSheet(builderSheetEl);
        });
      }
    }

    const resetBtn = bodyEl.querySelector('#reset-pilot-btn');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        resetPilotState();
        updateArchiveBadge();
        closeSheet(archiveSheetEl);
        activeModuleId = 'oracle';
        renderModuleNav();
        oracleModule.resetToFreshIdle();
        showToast('초기화 완료 · 무료 1회 맛보기부터 다시 테스트할 수 있어요');
      });
    }
  }

  /**
   * Render Mini MOLLA Main Builder Bridge Sheet
   */
  function renderBuilderSheet(highlightCard) {
    const state = loadState();
    const bodyEl = builderSheetEl.querySelector('#builder-sheet-body');
    const savedCount = state.inventory.length;
    const notified = state.waitlist.builderNotified;

    const previewCopy = highlightCard
      ? `방금 소장한 NO. ${highlightCard.number} 카드처럼, 뽑기로 모은 이미지 카드와 다이컷 스티커를`
      : '한줄점괘 카드와 추후 추가될 다이컷 스티커를';

    bodyEl.innerHTML = `
      <p class="upcoming-code" style="margin-bottom:10px;">MINI MOLLA BUILDER · COMING SOON</p>
      <p style="font-size:15px;line-height:1.65;color:var(--ink-secondary);margin-bottom:16px;">
        미니몰라는 단순 링크 나열을 넘어, 다이어리를 꾸미듯 그래픽 프레임·사진·스티커·절제된 드로잉을 조합해 나만의 미니 페이지와 미니샵을 만드는 빌더입니다.
      </p>
      <p style="font-size:13.5px;line-height:1.62;color:var(--ink-secondary);margin-bottom:20px;padding:14px 16px;background:var(--bg-subtle);border-radius:var(--radius-sm);">
        ${previewCopy} 내 미니몰라 페이지에 자유롭게 붙이고 전시할 수 있도록 준비 중입니다. (현재 보관함 소장품 ${savedCount}개)
      </p>
      <button type="button" class="btn-primary" id="builder-notify-btn">
        ${notified ? '빌더 오픈 우선 알림을 예약했어요' : '미니몰라 빌더 오픈 소식 먼저 받기'}
      </button>
    `;

    bodyEl.querySelector('#builder-notify-btn').addEventListener('click', () => {
      markBuilderInterest();
      renderBuilderSheet(highlightCard);
      showToast('미니몰라 빌더 우선 안내가 예약되었어요');
    });
  }

  // Sheet open / close bindings
  archiveTriggerBtn.addEventListener('click', () => {
    renderArchiveSheet();
    openSheet(archiveSheetEl);
  });

  builderBridgeBtn.addEventListener('click', () => {
    renderBuilderSheet();
    openSheet(builderSheetEl);
  });

  [archiveSheetEl, builderSheetEl].forEach((sheetEl) => {
    const closeBtn = sheetEl.querySelector('.sheet-close');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => closeSheet(sheetEl));
    }
    sheetEl.addEventListener('click', (event) => {
      if (event.target === sheetEl) closeSheet(sheetEl);
    });
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      if (archiveSheetEl.classList.contains('is-open')) closeSheet(archiveSheetEl);
      if (builderSheetEl.classList.contains('is-open')) closeSheet(builderSheetEl);
    }
  });

  // Initial mount
  updateArchiveBadge();
  renderModuleNav();
  oracleModule.mount();
}

document.addEventListener('DOMContentLoaded', initApp);
