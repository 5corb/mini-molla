/**
 * Mini MOLLA — Payment Adapter (₩300 소액 결제 시범 테스트 어댑터)
 *
 * 구조 설계:
 * 현재는 백엔드 없이 수익성·전환 UX를 검증하는 정적 시범 테스트 모드입니다.
 * 실제 결제(토스페이먼츠 / 포트원) 연동 시 `requestMicroPayment` 내부의
 * 어댑터 구현만 교체하면 모든 모듈(한줄점괘·스티커·디저트 처방전)에 그대로 적용됩니다.
 */

const PAYMENT_METHODS = [
  { id: 'tosspay', label: '토스페이' },
  { id: 'kakaopay', label: '카카오페이' },
  { id: 'applepay', label: '애플페이 · 카드' },
];

export function createPaymentController(sheetRootEl) {
  let selectedMethod = 'tosspay';
  let activeResolver = null;
  let isProcessing = false;

  const titleEl = sheetRootEl.querySelector('#pay-item-name');
  const subEl = sheetRootEl.querySelector('#pay-item-sub');
  const priceEl = sheetRootEl.querySelector('#pay-item-price');
  const methodsEl = sheetRootEl.querySelector('#pay-methods-list');
  const confirmBtn = sheetRootEl.querySelector('#pay-confirm-btn');
  const closeBtn = sheetRootEl.querySelector('#pay-close-btn');

  function renderMethods() {
    methodsEl.innerHTML = PAYMENT_METHODS.map(
      (m) => `
        <button
          type="button"
          class="pay-method-option"
          data-method="${m.id}"
          data-selected="${m.id === selectedMethod ? 'true' : 'false'}"
          role="radio"
          aria-checked="${m.id === selectedMethod ? 'true' : 'false'}"
        >
          <span class="pay-method-name">${m.label}</span>
          <span class="pay-radio-dot" aria-hidden="true"></span>
        </button>
      `
    ).join('');
  }

  function closeSheet(result) {
    sheetRootEl.classList.remove('is-open');
    sheetRootEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('sheet-open');
    isProcessing = false;
    confirmBtn.disabled = false;

    if (activeResolver) {
      const resolve = activeResolver;
      activeResolver = null;
      resolve(result);
    }
  }

  methodsEl.addEventListener('click', (event) => {
    const option = event.target.closest('.pay-method-option');
    if (!option || isProcessing) return;
    selectedMethod = option.dataset.method;
    renderMethods();
  });

  closeBtn.addEventListener('click', () => {
    if (!isProcessing) closeSheet({ approved: false, reason: 'cancelled' });
  });

  sheetRootEl.addEventListener('click', (event) => {
    if (event.target === sheetRootEl && !isProcessing) {
      closeSheet({ approved: false, reason: 'cancelled' });
    }
  });

  confirmBtn.addEventListener('click', () => {
    if (isProcessing) return;
    isProcessing = true;
    confirmBtn.disabled = true;
    confirmBtn.textContent = '결제 확인 중…';

    // Crisp Toss-style brief verification beat
    setTimeout(() => {
      closeSheet({
        approved: true,
        method: selectedMethod,
        orderId: `mm_${Date.now().toString(36)}`,
        mode: 'pilot_test',
      });
    }, 520);
  });

  return {
    requestMicroPayment({ itemName, itemSub, amountKRW = 300 }) {
      return new Promise((resolve) => {
        activeResolver = resolve;
        titleEl.textContent = itemName;
        subEl.textContent = itemSub;
        priceEl.textContent = `₩${amountKRW.toLocaleString('ko-KR')}`;
        confirmBtn.textContent = `₩${amountKRW.toLocaleString('ko-KR')} 결제하고 인화하기`;
        confirmBtn.disabled = false;
        renderMethods();

        sheetRootEl.setAttribute('aria-hidden', 'false');
        document.body.classList.add('sheet-open');
        requestAnimationFrame(() => {
          sheetRootEl.classList.add('is-open');
        });
      });
    },
  };
}
