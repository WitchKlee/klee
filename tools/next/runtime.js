// Adapted from NexT 8.28.0, copyright © 2017 NexT (AGPL-3.0).
// https://github.com/next-theme/hexo-theme-next/blob/v8.28.0/LICENSE.md
/* global CONFIG, NexT */
'use strict';

// Browser methods inserted into NexT's existing local scripts at generation.
// Keep them self-contained: there is no extra script, request or module loader.
module.exports = {
  bootstrap() {
    const sequences = CONFIG.motion.async ? this.queue : [this.queue.flat()];
    sequences.filter(sequence => sequence.length).forEach(sequence => {
      const timeline = window.anime.timeline({
        duration: CONFIG.motion?.duration ?? 200,
        easing  : 'linear'
      });
      sequence.forEach(item => {
        if (item.deltaT) timeline.add(item, item.deltaT);
        else timeline.add(item);
      });
    });
  },

  header() {
    const sequence = [];

    function getMistLineSettings(targets) {
      targets = document.querySelectorAll(targets);
      if (!targets.length) return;
      sequence.push({
        targets,
        scaleX  : [0, 1],
        duration: 500,
        deltaT  : '-=200'
      });
    }

    function pushToSequence(selector, lift = false) {
      const targets = document.querySelectorAll(selector);
      if (!targets.length) return;
      sequence.push({
        targets,
        opacity: [0.98, 1],
        ...(lift ? { translateY: [-3, 0] } : {}),
        deltaT: '-=200'
      });
    }

    CONFIG.scheme === 'Mist' && getMistLineSettings('.logo-line');
    pushToSequence('.site-title, .site-subtitle, .custom-logo-image', true);
    pushToSequence('.site-brand-container .toggle');

    const menuItemTransition = CONFIG.motion.transition.menu_item;
    if (menuItemTransition) {
      document.querySelectorAll('.menu-item').forEach(targets => {
        sequence.push({
          targets,
          complete: () => targets.classList.add('animated', menuItemTransition),
          deltaT  : '-=200'
        });
      });
    }

    return sequence;
  },

  postList() {
    const { post_block, post_header, post_body, coll_header } = CONFIG.motion.transition;
    const regions = [
      [post_block, '.post-block, .pagination, .comments'],
      [post_header, '.post-block .post-header'],
      [post_body, '.post-block .post-body'],
      [coll_header, '.post-block .collection-header']
    ];
    regions.forEach(([animation, selector]) => {
      if (!animation) return;
      document.querySelectorAll(selector).forEach(element => element.classList.add('animated', animation));
    });
  },

  footer() {
    const targets = document.querySelector('.footer');
    return targets ? [{ targets, opacity: [0.98, 1] }] : [];
  },

  registerScrollPercent() {
    const backToTop = document.querySelector('.back-to-top');
    const readingProgressBar = document.querySelector('.reading-progress-bar');
    const backToTopLabel = backToTop?.querySelector('span');
    let lastLabel;
    // Initialise after restore, then avoid rewriting an unchanged label.
    const updateScroll = () => {
      if (backToTop || readingProgressBar) {
        const contentHeight = document.body.scrollHeight - window.innerHeight;
        const scrollPercent = contentHeight > 0 ? Math.min(100 * window.scrollY / contentHeight, 100) : 0;
        const label = Math.round(scrollPercent);
        if (backToTop && label !== lastLabel) {
          backToTop.classList.toggle('back-to-top-on', label >= 5);
          if (backToTopLabel) backToTopLabel.textContent = label + '%';
          lastLabel = label;
        }
        if (readingProgressBar) {
          readingProgressBar.style.setProperty('--progress', scrollPercent.toFixed(2) + '%');
        }
      }
      this.updateActiveNav();
    };
    window.addEventListener('scroll', updateScroll, { passive: true });
    window.addEventListener('pageshow', updateScroll);

    backToTop?.addEventListener('click', () => {
      if (!window.anime || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        window.scrollTo(0, 0);
        return;
      }
      window.anime({
        targets  : document.scrollingElement,
        duration : 500,
        easing   : 'linear',
        scrollTop: 0
      });
    });
  },

  updateFooterPosition() {
    if (CONFIG.scheme === 'Pisces' || CONFIG.scheme === 'Gemini') return;
    const footer = document.querySelector('.footer');
    const main = document.querySelector('.main');
    if (!main || !footer) return;
    function updateFooterPosition() {
      const containerHeight = main.offsetHeight + footer.offsetHeight;
      footer.classList.toggle('footer-fixed', containerHeight <= window.innerHeight);
    }

    updateFooterPosition();
    window.addEventListener('resize', updateFooterPosition);
    if ('ResizeObserver' in window) {
      // Scroll position never enters the calculation. Watch the two actual inputs.
      const observer = new ResizeObserver(updateFooterPosition);
      observer.observe(main, { box: 'border-box' });
      observer.observe(footer, { box: 'border-box' });
    } else {
      window.addEventListener('scroll', updateFooterPosition, { passive: true });
    }
  },

  motion: function() {
    // Define Motion Sequence & Bootstrap Motion.
    if (CONFIG.motion.enable && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      try {
        NexT.motion.middleWares.postList();
        NexT.motion.integrator.init()
          .add(NexT.motion.middleWares.header)
          .add(NexT.motion.middleWares.sidebar)
          .add(NexT.motion.middleWares.footer)
          .bootstrap();
      } catch (error) {
        console.warn('NexT Motion Error, fallback to static mode', error);
        document.body.classList.remove('use-motion');
        CONFIG.motion.enable = false;
      }
    }
    NexT.utils.updateSidebarPosition();
  }
};
