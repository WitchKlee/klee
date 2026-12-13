// Adapted from NexT 8.28.0, copyright © 2017 NexT (AGPL-3.0).
// https://github.com/next-theme/hexo-theme-next/blob/v8.28.0/LICENSE.md
/* global CONFIG, NexT, pjax, LocalSearch */

document.addEventListener('DOMContentLoaded', () => {
  if (!CONFIG.path) {
    // Search DB path
    console.warn('`hexo-generator-searchdb` plugin is not installed!');
    return;
  }
  if (typeof LocalSearch !== 'function') return;
  const localSearch = new LocalSearch({
    path             : CONFIG.path,
    top_n_per_article: CONFIG.localsearch.top_n_per_article,
    unescape         : CONFIG.localsearch.unescape
  });

  const input = document.querySelector('.search-input');
  const container = document.querySelector('.search-result-container');

  const overlay = document.querySelector('.search-pop-overlay');
  const close = document.querySelector('.popup-btn-close');
  if (!input || !container || !overlay || !close) return;
  const isOpen = () => document.body.classList.contains('search-active');
  let opener;
  let composing = false;

  const render = () => {
    if (!localSearch.isfetched || composing || !isOpen()) return;
    const searchText = input.value.trim().toLowerCase();
    const keywords = searchText.split(/[-\s]+/);
    let resultItems = [];
    if (searchText.length > 0) {
      // Perform local searching
      resultItems = localSearch.getResultItems(keywords);
    }
    if (keywords.length === 1 && keywords[0] === '') {
      container.innerHTML = '<div class="search-result-icon"><i class="fa fa-search fa-5x"></i></div>';
    } else if (resultItems.length === 0) {
      container.innerHTML = '<div class="search-result-icon"><i class="far fa-frown fa-5x"></i></div>';
    } else {
      resultItems.sort((left, right) => {
        if (left.includedCount !== right.includedCount) {
          return right.includedCount - left.includedCount;
        } else if (left.hitCount !== right.hitCount) {
          return right.hitCount - left.hitCount;
        }
        return right.id - left.id;
      });
      const stats = CONFIG.i18n.hits.replace('${hits}', resultItems.length);

      container.innerHTML = `<div class="search-stats">${stats}</div>
        <hr>
        <ul class="search-result-list">${resultItems.map(result => result.item).join('')}</ul>`;
      if (typeof pjax === 'object') pjax.refresh(container);
    }
  };

  localSearch.highlightSearchWords(document.querySelector('.post-body'));
  if (CONFIG.localsearch.preload) {
    localSearch.fetchData();
  }

  input.addEventListener('compositionstart', () => { composing = true; });
  input.addEventListener('compositionend', () => {
    composing = false;
    render();
  });
  input.addEventListener('input', event => {
    if (!event.isComposing) render();
  });
  window.addEventListener('search:loaded', render);

  // Focus during the user gesture, independently of the transition and index.
  const openSearch = trigger => {
    const opening = !isOpen();
    if (opening) {
      opener = trigger;
      NexT.utils.setGutter();
      document.body.classList.add('search-active');
      overlay.inert = false;
    }
    input.focus({ preventScroll: true });
    if (!opening) return;
    if (localSearch.isfetched) render();
    else localSearch.fetchData();
  };

  const closeSearch = () => {
    if (!isOpen()) return;
    NexT.utils.setGutter('0');
    document.body.classList.remove('search-active');
    overlay.inert = true;
    composing = false;
    if (opener?.isConnected) opener.focus({ preventScroll: true });
    opener = null;
  };

  overlay.inert = true;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', '站内搜索');
  input.setAttribute('aria-label', '搜索关键词');
  close.setAttribute('aria-label', '关闭搜索');
  document.querySelectorAll('.popup-trigger, .popup-btn-close').forEach(button => {
    button.tabIndex = 0;
    button.addEventListener('click', button === close ? closeSearch : () => openSearch(button));
    button.addEventListener('keydown', event => {
      if (event.isComposing || event.keyCode === 229) return;
      if (event.key === ' ') event.preventDefault();
      if (event.key === 'Enter') button.click();
    });
    button.addEventListener('keyup', event => {
      if (event.key === ' ' && !event.isComposing) button.click();
    });
  });
  overlay.addEventListener('click', event => {
    if (event.target === overlay) closeSearch();
  });
  document.addEventListener('pjax:success', () => {
    localSearch.highlightSearchWords(document.querySelector('.post-body'));
    closeSearch();
  });
  window.addEventListener('keydown', event => {
    if (composing || event.isComposing || event.keyCode === 229) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openSearch(document.activeElement);
    } else if (event.key === 'Escape' && isOpen()) {
      event.preventDefault();
      closeSearch();
    }
  });
});
