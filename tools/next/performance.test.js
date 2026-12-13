'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const { JSDOM } = require('jsdom');
const optimizePage = require('./page-assets');

const bodyEnd = fs.readFileSync(path.resolve(__dirname, '../../source/_data/body-end.njk'), 'utf8');
const gallery = 'https://cdnjs.cloudflare.com/ajax/libs/fancyapps-ui/5.0.31/fancybox/fancybox';
const math = '<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.18.1/dist/katex.min.css">';
function fixture(root, content = '') {
  return '<!DOCTYPE html><html><head>' + math +
    '<script class="next-config" data-name="enableMath" type="application/json">false</script>' +
    '<link rel="stylesheet" href="' + gallery + '.css">' +
    '<script src="' + gallery + '.umd.js"></script>' +
    '<script src="' + root + 'js/third-party/fancybox.js"></script>' +
    '<script src="' + root + 'js/config.js"></script></head><body>' +
    '<img class="site-author-image" src="avatar.webp">' + content + bodyEnd + '</body></html>';
}

for (const root of ['/', '/klee/']) {
  test('only omit proven unused assets at ' + root, async () => {
    const render = content => optimizePage(fixture(root, content), { root });
    const plain = await render('<p>正文 &amp; 中文</p>');
    assert.doesNotMatch(plain, /katex\.min\.css|fancybox|Fancybox/);
    assert.match(plain, /正文 &amp; 中文/);
    assert.match(plain, /site-nav-ready/);
    for (const content of ['<span class="katex-display"></span>', '<math></math>', '<i data-math></i>']) {
      assert.ok((await render(content)).includes(math));
    }
    for (const content of ['<img src="x">', '<picture></picture>', '<a data-fancybox></a>', '<div class="post-gallery"></div>']) {
      const html = await render(content);
      assert.ok(html.includes(gallery + '.css') && html.includes(gallery + '.umd.js'));
      assert.ok(html.includes(root + 'js/third-party/fancybox.js') && html.includes('关闭'));
      assert.ok(!html.includes(math));
    }
    for (const content of ['<script>custom()</script>', '<script src="/extra.js"></script>',
      '<template></template>', '<div data-keep-assets></div>', '<button onclick="custom()"></button>']) {
      assert.equal(await render(content), fixture(root, content));
    }
    const enabled = fixture(root).replace('>false</script>', '>true</script>');
    assert.ok((await optimizePage(enabled, { root })).includes(math));
    const changed = fixture(root).replace('Fancybox.unbind', 'custom(); Fancybox.unbind');
    assert.equal(await optimizePage(changed, { root }), changed);
  });
}

test('mobile navigation works independently of deferred theme scripts', () => {
  const { window } = new JSDOM('<div class="site-nav-toggle"><div class="toggle"></div></div>' +
    '<nav class="site-nav"></nav>' + bodyEnd, { runScripts: 'outside-only' });
  try {
    window.eval(window.document.scripts[0].textContent);
    const toggle = window.document.querySelector('.toggle');
    assert.equal(toggle.tabIndex, 0);
    assert.equal(toggle.getAttribute('aria-controls'), window.document.querySelector('nav').id);
    for (const [key, expected] of [['Enter', 'true'], [' ', 'false']]) {
      toggle.dispatchEvent(new window.KeyboardEvent('keydown', { key }));
      assert.equal(toggle.getAttribute('aria-expanded'), expected);
      assert.equal(window.document.body.classList.contains('site-nav-on'), expected === 'true');
    }
  } finally {
    window.close();
  }
});

test('focus is synchronous and queries wait for the index and IME', () => {
  const { window } = new JSDOM('<div class="popup-trigger"></div><div class="search-pop-overlay">' +
    '<input class="search-input"><span class="popup-btn-close"></span><div class="search-result-container"></div></div>',
    { runScripts: 'outside-only' });
  try {
    let fetches = 0;
    const queries = [];
    const doc = window.document;
    const button = doc.querySelector('.popup-trigger');
    const input = doc.querySelector('input');
    window.CONFIG = { path: '/klee/search.xml', localsearch: {} };
    window.NexT = { utils: { setGutter() {} } };
    window.LocalSearch = class {
      highlightSearchWords() {}
      fetchData() { fetches++; }
      getResultItems(words) { queries.push(words.join(' ')); return []; }
    };
    window.eval(fs.readFileSync(path.join(__dirname, 'local-search.js'), 'utf8'));
    doc.dispatchEvent(new window.Event('DOMContentLoaded'));
    assert.equal(fetches, 0);
    button.click();
    assert.equal(doc.activeElement, input);
    assert.equal(fetches, 1);
    input.value = '春山';
    input.dispatchEvent(new window.Event('input'));
    assert.deepEqual(queries, []);
    window.LocalSearch.prototype.isfetched = true;
    window.dispatchEvent(new window.Event('search:loaded'));
    assert.deepEqual(queries, ['春山']);
    input.dispatchEvent(new window.Event('compositionstart'));
    input.value = 'nan';
    input.dispatchEvent(new window.Event('input'));
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', isComposing: true }));
    assert.equal(doc.activeElement, input);
    input.value = '南山';
    input.dispatchEvent(new window.Event('compositionend'));
    assert.deepEqual(queries, ['春山', '南山']);
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape' }));
    assert.equal(doc.activeElement, button);
    window.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
    assert.equal(doc.activeElement, input);
    assert.equal(fetches, 1);
  } finally {
    window.close();
  }
});

test('generated scroll and motion handlers avoid redundant work', () => {
  const { window } = new JSDOM('<main class="main"><article class="post-block"></article></main>' +
    '<footer class="footer"></footer><div class="back-to-top"><span></span></div>',
    { runScripts: 'outside-only' });
  try {
    const doc = window.document;
    window.NexT = {};
    window.CONFIG = { scheme: 'Muse', motion: { enable: true, transition: { post_block: 'fadeIn' } } };
    let reduced = true;
    window.matchMedia = () => ({ matches: reduced });
    window.anime = { timeline: () => ({ add() {} }) };
    for (const file of ['utils.js', 'motion.js', 'next-boot.js']) {
      window.eval(fs.readFileSync(path.resolve(__dirname, '../../public/js', file), 'utf8'));
    }
    let reads = 0;
    let notify;
    const watched = [];
    window.ResizeObserver = class {
      constructor(callback) { notify = callback; }
      observe(element) { watched.push(element); }
    };
    for (const element of doc.querySelectorAll('.main, .footer')) {
      Object.defineProperty(element, 'offsetHeight', { get() { reads++; return 100; } });
    }
    const label = doc.querySelector('.back-to-top span');
    const observer = new window.MutationObserver(() => {});
    observer.observe(label, { childList: true });
    window.NexT.utils.updateFooterPosition();
    window.NexT.utils.registerScrollPercent();
    assert.equal(watched.length, 2);
    for (let i = 0; i < 100; i++) window.dispatchEvent(new window.Event('scroll'));
    assert.equal(reads, 2);
    assert.equal(observer.takeRecords().length, 1);
    notify();
    assert.equal(reads, 4);
    const post = doc.querySelector('.post-block');
    window.NexT.boot.motion();
    assert.ok(!post.classList.contains('animated'));
    reduced = false;
    window.NexT.boot.motion();
    assert.ok(post.classList.contains('fadeIn'));
  } finally {
    window.close();
  }
});
