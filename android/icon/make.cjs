// Redraws every launcher icon from foreground.svg. Run: node android/icon/make.cjs (needs Playwright).
const { chromium } = require('playwright'), fs = require('fs'), path = require('path'), res = path.join(__dirname, '../app/src/main/res');
const art = fs.readFileSync(path.join(__dirname, 'foreground.svg'), 'utf8'), BG = '#1d6fe2';
// One colour for themed icons: everything solid, with the gear and windows cut out by leaving them clear.
const mono = art.replace(/<path fill-rule="evenodd"[^>]*>/, '').replace(/#ffb224|#182230/g, '#fff');
(async () => { const b = await chromium.launch(), p = await b.newPage();
  const shot = async (svg, size, file, css = '') => { await p.setViewportSize({ width: size, height: size }); await p.setContent(`<body style="margin:0;background:transparent"><div style="width:${size}px;height:${size}px;overflow:hidden;${css}">${svg.replace('<svg ', `<svg width="${size}" height="${size}" style="display:block" `)}</div>`); fs.mkdirSync(path.dirname(file), { recursive: true }); await p.screenshot({ path: file, omitBackground: true }); };
  const zoom = art.replace('0 0 108 108', '18 18 72 72');
  for (const [d, k] of [['mdpi', 1], ['hdpi', 1.5], ['xhdpi', 2], ['xxhdpi', 3], ['xxxhdpi', 4]]) { const f = n => path.join(res, 'mipmap-' + d, n + '.png');
    await shot(art, 108 * k, f('ic_launcher_foreground')); await shot(mono, 108 * k, f('ic_launcher_monochrome'));
    await shot(zoom, 48 * k, f('ic_launcher'), `background:${BG};border-radius:22%`); await shot(zoom, 48 * k, f('ic_launcher_round'), `background:${BG};border-radius:50%`); }
  await shot(zoom, 512, path.join(__dirname, 'play-512.png'), `background:${BG}`); await b.close(); })();
