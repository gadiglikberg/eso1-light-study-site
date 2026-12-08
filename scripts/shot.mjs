// Usage: node scripts/shot.mjs '<hash route>' out.png [width height] [--click 'css selector']...
// Builds nothing: run `npx vite build` first. Opens dist/index.html (single file) in headless Chrome,
// prints console errors, saves a screenshot. Example: node scripts/shot.mjs '#/sim/mirror' /tmp/mirror.png 1280 800
import { chromium } from 'playwright';
import path from 'node:path';
const args = process.argv.slice(2);
const route = args[0] || '#/', out = args[1] || '/tmp/shot.png';
const w = Number(args[2]) || 1280, h = Number(args[3]) || 800;
const clicks = []; for (let i = 0; i < args.length; i++) if (args[i] === '--click') clicks.push(args[i + 1]);
const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--allow-file-access-from-files'] });
const page = await browser.newPage({ viewport: { width: w, height: h } });
let errors = 0;
page.on('console', m => { if (m.type() === 'error') { errors++; console.log('CONSOLE ERROR:', m.text()); } });
page.on('pageerror', e => { errors++; console.log('PAGE ERROR:', e.message); });
await page.goto('file://' + path.resolve('dist/index.html') + route);
await page.waitForTimeout(1200);
for (const c of clicks) { await page.click(c); await page.waitForTimeout(500); }
await page.screenshot({ path: out, fullPage: args.includes('--full') });
console.log(`saved ${out} (${w}x${h}), errors: ${errors}`);
await browser.close();
process.exit(errors ? 1 : 0);
