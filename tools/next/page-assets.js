'use strict';

const { createHash } = require('node:crypto');
const path = require('node:path');
const { parse } = require('parse5');
const sharp = require('sharp');

const cdn = 'https://cdnjs.cloudflare.com/ajax/libs/';
const fancy = cdn + 'fancyapps-ui/5.0.31/fancybox/fancybox';
const katex = 'https://cdn.jsdelivr.net/npm/katex@0.18.1/dist/katex.min.css';
const gallery = ['style', 'library', 'adapter', 'locale'];
const staticScripts = new Set([
  cdn + 'pace/1.2.4/pace.min.js', cdn + 'animejs/3.2.1/anime.min.js',
  cdn + 'hexo-generator-searchdb/1.5.0/search.js'
]);
const localScripts = new Set([
  'js/config.js', 'js/utils.js', 'js/motion.js', 'js/sidebar.js', 'js/next-boot.js',
  'js/third-party/search/local-search.js', 'js/third-party/pace.js'
]);
// Only the reviewed standalone blocks in body-end.njk are safe to classify.
// If either gains other logic, preserve everything until it has been reviewed.
const navigation = '5b6774850c995136f29975bf2f171524f06ddb0111872396fdcc4e54f4e8156c';
const locale = '952d092b68b8ea730c2ae34d2c5385436c2d16b2c2565550cee779b5331c729b';

async function imageSize(src, { url, images }) {
  // Read only flat, local WebP files, never remote content or arbitrary paths.
  if (!images || !src || (!src.startsWith('/') && !/^https?:\/\//.test(src))) return;
  const base = new URL(url.replace(/\/?$/, '/') + 'images/');
  const target = URL.parse(src, base);
  if (!target || target.origin !== base.origin || !target.pathname.startsWith(base.pathname)) return;
  const name = target.pathname.slice(base.pathname.length);
  if (!/^[\w.-]+\.webp$/i.test(name)) return;
  try {
    const { width, height, orientation } = await sharp(path.join(images, name)).metadata();
    if (width && height && (!orientation || orientation === 1)) return { width, height };
  } catch {
    // Generated assets may not have a source file; leave the original tag alone.
  }
}

module.exports = async function optimizePage(html, options) {
  if (!/^\s*<!doctype html>/i.test(html)) return html;
  const { root } = options;
  const assets = new Map();
  const flags = [];
  const edits = [];
  const sizes = [];
  let dynamic = false;
  let math = false;
  let images = false;
  function mark(key, location) {
    if (assets.has(key) || !location) dynamic = true;
    else assets.set(key, location);
  }

  // Preserve every byte outside the selected tags, including SRI, URLs and
  // post markup. Do not reserialize the document or parse scripts as HTML.
  function inspect(node) {
    const tag = node.tagName;
    if (tag) {
      const loc = node.sourceCodeLocation;
      const a = Object.fromEntries(node.attrs.map(attr => [attr.name, attr.value]));
      const classes = (a.class || '').toLowerCase().split(/\s+/);
      if (tag === 'template' || 'data-keep-assets' in a || Object.keys(a).some(k => k.startsWith('on'))) {
        dynamic = true;
      }
      if (tag === 'math' || 'data-math' in a || classes.some(c => /^(katex|math|mjx-)/.test(c))) math = true;
      if (tag === 'picture' || 'data-fancybox' in a || 'data-fancybox-trigger' in a ||
          classes.some(c => c.includes('gallery') || c === 'fancybox' || c === 'group-picture')) images = true;
      if (tag === 'img' && !classes.includes('site-author-image')) {
        images = true;
        if (loc?.attrs?.src && !('width' in a || 'height' in a || 'srcset' in a || 'data-src' in a)) {
          const at = loc.attrs.src.endOffset;
          sizes.push(imageSize(a.src, options).then(size => {
            if (size) edits.push([at, at, ' width="' + size.width + '" height="' + size.height + '"']);
          }));
        }
      }
      if (tag === 'link' && a.rel === 'stylesheet') {
        if (a.href === katex) mark('math', loc);
        if (a.href === fancy + '.css') mark('style', loc);
      }
      if (tag === 'script') {
        if (!loc?.endTag) dynamic = true;
        else if (a.src === fancy + '.umd.js') mark('library', loc);
        else if (a.src === root + 'js/third-party/fancybox.js') mark('adapter', loc);
        else if (a.src) {
          if (!staticScripts.has(a.src) && !(a.src.startsWith(root) && localScripts.has(a.src.slice(root.length)))) {
            dynamic = true;
          }
        } else if (a.type === 'application/json' && classes.includes('next-config')) {
          if (a['data-name'] === 'enableMath') flags.push(html.slice(loc.startTag.endOffset, loc.endTag.startOffset).trim());
        } else {
          const script = html.slice(loc.startOffset, loc.endOffset).replaceAll('\r\n', '\n');
          const hash = createHash('sha256').update(script).digest('hex');
          if (hash === locale) mark('locale', loc);
          else if (hash !== navigation) dynamic = true;
        }
      }
    }
    for (const child of node.childNodes || []) inspect(child);
  }
  inspect(parse(html, { sourceCodeLocationInfo: true }));
  await Promise.all(sizes);
  if (!dynamic) {
    const drop = [];
    if (!math && flags.length === 1 && flags[0] === 'false' && assets.has('math')) drop.push('math');
    if (!images && gallery.every(key => assets.has(key))) drop.push(...gallery);
    for (const key of drop) {
      const { startOffset, endOffset } = assets.get(key);
      edits.push([startOffset, endOffset, '']);
    }
  }
  for (const [start, end, value] of edits.sort((a, b) => b[0] - a[0])) {
    html = html.slice(0, start) + value + html.slice(end);
  }
  return html;
};
