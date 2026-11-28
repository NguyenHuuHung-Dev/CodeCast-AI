/**
 * StageUtils — Tiện ích dùng chung cho toàn bộ HTML Stage / Modular Scene của CodeCast AI.
 *
 * 1. fitText(rootEl): Tự động co font-size (binary search) khi scrollWidth > clientWidth
 *    hoặc scrollHeight > clientHeight, triệt tiêu triệt để lỗi tràn/cắt chữ ở khung 9:16.
 * 2. freezeCssAnimations(rootEl): Chặn hoàn toàn CSS animation `infinite` hoặc tự chạy
 *    theo thời gian thực để bảo đảm Deterministic Timing 100%.
 */
(() => {
  function isOverflowing(el) {
    // Cho phép sai số làm tròn sub-pixel 1.5px
    const wOver = el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1.5;
    const hOver = el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 1.5;
    return wOver || hOver;
  }

  function fitElement(el, opts = {}) {
    if (!el || el.nodeType !== 1) return false;
    const style = window.getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    if (el.clientWidth === 0 && el.clientHeight === 0) return false;

    const minPx = Number(el.dataset.fitMin || opts.minPx || 14);
    const maxLines = Number(el.dataset.fitMaxLines || opts.maxLines || 0);
    const currentPx = parseFloat(style.fontSize);
    if (!Number.isFinite(currentPx) || currentPx <= minPx) return false;

    // Lưu kích thước gốc để có thể đo lại ổn định nếu re-render
    const basePx = el.dataset.fitBasePx ? parseFloat(el.dataset.fitBasePx) : currentPx;
    if (!el.dataset.fitBasePx) {
      el.dataset.fitBasePx = String(currentPx);
    }

    const checkOver = () => {
      if (isOverflowing(el)) return true;
      if (maxLines > 0) {
        const lh = parseFloat(window.getComputedStyle(el).lineHeight) || parseFloat(el.style.fontSize || currentPx) * 1.2;
        if (lh > 0 && el.scrollHeight > lh * maxLines + 4) return true;
      }
      return false;
    };

    if (!checkOver()) return false;

    let lo = minPx;
    let hi = basePx;
    let best = minPx;
    for (let iter = 0; iter < 9; iter += 1) {
      const mid = (lo + hi) * 0.5;
      el.style.fontSize = `${mid.toFixed(1)}px`;
      if (checkOver()) {
        hi = mid;
      } else {
        best = mid;
        lo = mid;
      }
    }
    el.style.fontSize = `${Math.max(minPx, best - 0.5).toFixed(1)}px`;
    return true;
  }

  function fitText(rootEl, opts = {}) {
    const root = rootEl || document.getElementById('stage') || document.body;
    if (!root) return 0;
    let adjusted = 0;

    // 1. Ưu tiên mọi phần tử gắn tường minh [data-fit-text]
    const explicit = root.querySelectorAll('[data-fit-text]');
    explicit.forEach((el) => {
      if (fitElement(el, opts)) adjusted += 1;
    });

    // 2. Quét dự phòng các khối text hiển thị lớn bị tràn khung ngang/dọc (h1..h4, p, div có chữ trực tiếp)
    const stageRect = root.getBoundingClientRect();
    const maxW = stageRect.width || 1080;
    const candidates = root.querySelectorAll('h1, h2, h3, h4, p, [class*="title"], [class*="headline"], [class*="sub"]');
    candidates.forEach((el) => {
      if (el.hasAttribute('data-fit-text') || el.hasAttribute('data-no-fit')) return;
      if (!el.textContent || !el.textContent.trim()) return;
      if (isOverflowing(el)) {
        if (fitElement(el, opts)) adjusted += 1;
      } else {
        // Kiểm tra phần tử text vượt mép phải của stage
        const r = el.getBoundingClientRect();
        if (r.width > maxW * 0.98 && r.right > stageRect.right + 2) {
          el.style.maxWidth = `${Math.round(maxW * 0.92)}px`;
          if (fitElement(el, opts)) adjusted += 1;
        }
      }
    });

    return adjusted;
  }

  function freezeCssAnimations(rootEl) {
    const root = rootEl || document.documentElement;
    if (!root) return;
    if (!document.getElementById('__stage_deterministic_guard')) {
      const st = document.createElement('style');
      st.id = '__stage_deterministic_guard';
      st.textContent = `
        *, *::before, *::after {
          animation-iteration-count: 1 !important;
          animation-play-state: paused !important;
          transition: none !important;
        }
      `;
      document.head.appendChild(st);
    }
  }

  window.StageUtils = {
    fitText,
    fitElement,
    freezeCssAnimations,
  };
})();
