/**
 * Mini MOLLA — Unified LocalStorage State Manager
 *
 * 설계 포인트:
 * 추후 [모듈 2: 디지털 스티커], [모듈 3: 디저트 처방전] 및 본체 [미니몰라 페이지 빌더]가
 * 동일한 inventory 배열에서 유저가 소장한 카드·스티커를 바로 불러와 배치할 수 있도록
 * 확장 가능한 스키마(miniMolla.v1)를 사용합니다.
 */

const STORAGE_KEY = 'miniMolla.v1';

const DEFAULT_STATE = {
  schemaVersion: 1,
  oracle: {
    freeTasteUsed: false,
    lastDrawnIds: [],
    totalPaidPrints: 0,
  },
  /**
   * 통합 소장품 인벤토리 (미니몰라 페이지 빌더 연동용)
   * Item shape:
   * {
   *   uid: string,
   *   module: 'oracle' | 'stickers' | 'dessert',
   *   itemType: 'oracle_card' | 'sticker_diecut' | 'dessert_card',
   *   assetId: string,
   *   number: string,
   *   styleLabel: string,
   *   image: string,
   *   headline: string,
   *   note: string,
   *   question: string,
   *   includeQuestion: boolean,
   *   createdAt: string (ISO),
   *   dateLabel: string (YYYY.MM.DD),
   *   pinnedToPage: boolean
   * }
   */
  inventory: [],
  waitlist: {
    builderNotified: false,
    interestedModules: [],
  },
};

function safeClone(obj) {
  return JSON.parse(JSON.stringify(obj));
}

export function loadState() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return safeClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    return {
      ...safeClone(DEFAULT_STATE),
      ...parsed,
      oracle: {
        ...DEFAULT_STATE.oracle,
        ...(parsed.oracle || {}),
      },
      waitlist: {
        ...DEFAULT_STATE.waitlist,
        ...(parsed.waitlist || {}),
      },
      inventory: Array.isArray(parsed.inventory) ? parsed.inventory : [],
    };
  } catch {
    return safeClone(DEFAULT_STATE);
  }
}

export function saveState(nextState) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextState));
  } catch {
    // Private browsing or quota full — fail silently without blocking UX
  }
  return nextState;
}

export function updateState(updater) {
  const current = loadState();
  const next = updater(current) || current;
  return saveState(next);
}

export function addInventoryItem(item) {
  return updateState((state) => {
    // Avoid exact duplicate uid
    const exists = state.inventory.some((entry) => entry.uid === item.uid);
    if (!exists) {
      state.inventory.unshift(item);
    }
    return state;
  });
}

export function toggleModuleInterest(moduleId) {
  return updateState((state) => {
    const list = new Set(state.waitlist.interestedModules || []);
    if (list.has(moduleId)) {
      list.delete(moduleId);
    } else {
      list.add(moduleId);
    }
    state.waitlist.interestedModules = Array.from(list);
    return state;
  });
}

export function markBuilderInterest() {
  return updateState((state) => {
    state.waitlist.builderNotified = true;
    return state;
  });
}

export function resetPilotState() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
  return safeClone(DEFAULT_STATE);
}

export function formatDateStamp(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}.${m}.${d}`;
}
