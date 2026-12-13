/* global hexo */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { createHash } = require('node:crypto');
const methods = require('../tools/next/runtime');
const optimizePage = require('../tools/next/page-assets');

// Modify only the generated routes, never the installed theme. Check the
// original source so an upstream change cannot silently bypass an override.
const scripts = {
  'motion.js': ['f545516f07b3824b837e864dc6f9a28d514471eb216212744e255a74d779ccba',
    'bootstrap', 'header', 'postList', 'footer'],
  'utils.js': ['a0e032e7ab63416c6ef83ce0a7ba7ccdfad2870c332f87ba385fd66a7a45c8dc',
    'registerScrollPercent', 'updateFooterPosition'],
  'next-boot.js': ['9c9dac5016b38e757c7327ba0998b2c391ddceef21e3e0522ce7d3b71a550144'],
  'third-party/search/local-search.js': ['57f3e68f8cc92b18a2a454f0d3b07e7d135f3254028b7985506d6c295c457d81']
};

hexo.extend.filter.register('after_generate', () => {
  const routes = new Set(hexo.route.list());
  for (const [file, [expected, ...names]] of Object.entries(scripts)) {
    const route = 'js/' + file;
    if (!routes.has(route)) continue; // e.g. search disabled in theme settings
    let code = fs.readFileSync(path.join(hexo.theme_dir, 'source', route), 'utf8').replaceAll('\r\n', '\n');
    if (createHash('sha256').update(code).digest('hex') !== expected) {
      throw new Error('NexT changed: review the performance overrides for ' + route);
    }
    for (const name of names) {
      // Match a top-level object method, not any of the nested functions.
      const method = new RegExp('^  ' + name + '\\(\\) \\{[\\s\\S]*?^  \\}', 'm');
      if (!method.test(code)) throw new Error('Missing NexT method: ' + name);
      code = code.replace(method, () => '  ' + methods[name].toString());
    }
    if (file === 'next-boot.js') {
      // The mobile menu is bound independently in body-end.njk.
      code = code.replace(/^    \/\/ Mobile top menu bar\.[\s\S]*?^    \}\);\n\n/m, '')
        .replace(/^NexT\.boot\.motion = function\(\) \{[\s\S]*?^\};/m,
          () => 'NexT.boot.motion = ' + methods.motion.toString() + ';');
    }
    if (file === 'third-party/search/local-search.js') {
      code = fs.readFileSync(path.join(hexo.base_dir, 'tools/next/local-search.js'), 'utf8');
    }
    hexo.route.set(route, code);
  }
}, 50);

hexo.extend.filter.register('after_render:html', html => optimizePage(html, {
  root: hexo.config.root,
  url: hexo.config.url,
  images: path.join(hexo.source_dir, 'images')
}), 50);
