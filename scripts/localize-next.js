/* global hexo */
'use strict';

// 沿用 hexo-symbols-count-time 的计数方式，避免把字数四舍五入成 k 或 m。
hexo.extend.filter.register('before_generate', () => {
  hexo.extend.helper.register('symbolsCount', post => post.length);
  hexo.extend.helper.register('symbolsCountTotal', site => {
    let total = 0;
    site.posts.forEach(post => { total += post.length; });
    return total + ' 字';
  });
});

// NexT 的无脚本提示和归档标点写在模板里，没有对应的语言选项。
hexo.extend.filter.register('after_render:html', html => html
  .replace('<div class="noscript-warning">Theme NexT works best with JavaScript enabled</div>',
    '<div class="noscript-warning">请启用 JavaScript 以使用本站的完整功能。</div>')
  .replace(/(<span class="collection-header">[^<]*?)! (目前共发表了 \d+ 篇文章，) /,
    '$1！$2'));
