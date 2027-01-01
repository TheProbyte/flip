// Installs the app on a connected device or emulator, plays it, and updates it from inside the game.
// Usage: node scripts/device-test.mjs v1.apk v2.apk release.apk out-dir
// v1 and v2 are debug builds that look for updates at http://10.0.2.2:8000/releases/.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';

const [v1, v2, release, out] = process.argv.slice(2);
const PKG = 'com.theprobyte.flip.debug';
mkdirSync(out, { recursive: true });
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1 << 26, timeout: 90000 });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (name) => {
  const png = execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1 << 26, timeout: 90000 });
  writeFileSync(`${out}/${name}.png`, png);
  return png.length;
};
const ok = (what) => console.log(`ok  ${what}`);
async function until(what, test, seconds = 40) {
  let last;
  for (const end = Date.now() + seconds * 1000; Date.now() < end; await sleep(500)) {
    try { if ((last = await test())) return ok(what), last; } catch (e) { last = e.message; }
  }
  shot('failed');
  throw new Error(`Timed out: ${what} (${last})`);
}

const apk = readFileSync(v2);
const manifest = {
  versionCode: 2, versionName: '9.9.9', url: 'http://10.0.2.2:8000/releases/download/v2/flip.apk',
  sha256: createHash('sha256').update(apk).digest('hex'), size: apk.length, notes: ['Test note'],
};
let checks = 0;
const server = createServer((q, r) => {
  if (q.url.endsWith('/update.json')) checks++, r.end(JSON.stringify(manifest));
  else if (q.url.endsWith('/flip.apk')) r.end(apk);
  else r.writeHead(404).end();
}).listen(8000);

/** Runs code inside the app's page through its debugging socket. */
async function page(code) {
  const pid = adb('shell', 'pidof', PKG).trim();
  adb('forward', 'tcp:9333', `localabstract:webview_devtools_remote_${pid}`);
  const [tab] = await (await fetch('http://127.0.0.1:9333/json')).json();
  const ws = new WebSocket(tab.webSocketDebuggerUrl.replace(/ws:\/\/[^/]*/, 'ws://127.0.0.1:9333'));
  try {
    return await new Promise((done, fail) => {
      setTimeout(() => fail(new Error('page did not answer')), 20000);
      ws.onerror = () => fail(new Error('socket'));
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: code, returnByValue: true, awaitPromise: true } }));
      ws.onmessage = (m) => {
        const { result } = JSON.parse(m.data);
        if (result.exceptionDetails) fail(new Error(result.exceptionDetails.exception?.description));
        else done(result.result.value);
      };
    });
  } finally { ws.close(); }
}
const updates = () => page(`document.querySelector('.update')?.textContent ?? ''`);
const press = (label) => page(`[...document.querySelectorAll('#settings button')].find(b => b.textContent === ${JSON.stringify(label)}).click()`);
/** Taps a native Android button, such as the installer's. */
function tapNative(pattern) {
  adb('shell', 'uiautomator', 'dump', '/sdcard/ui.xml');
  const node = adb('shell', 'cat', '/sdcard/ui.xml').match(/<node [^>]*>/g)?.find((n) => pattern.test(n.match(/ text="([^"]*)"/)?.[1] ?? '') && /clickable="true"/.test(n));
  if (!node) return false;
  const [x1, y1, x2, y2] = node.match(/bounds="\[(\d+),(\d+)\]\[(\d+),(\d+)\]"/).slice(1).map(Number);
  adb('shell', 'input', 'tap', `${(x1 + x2) >> 1}`, `${(y1 + y2) >> 1}`);
  return true;
}
const open = (pkg) => adb('shell', 'am', 'start', '-W', '-n', `${pkg}/com.theprobyte.flip.MainActivity`);
const versionCode = () => adb('shell', 'dumpsys', 'package', PKG).match(/versionCode=(\d+)/)?.[1];

try {
  for (const p of [PKG, 'com.theprobyte.flip']) try { adb('uninstall', p); } catch { /* not there */ }
  adb('install', v1);
  open(PKG);
  await until('the page loads and checks for an update by itself', () => checks > 0);
  await until('the update dot shows', () => page(`!document.querySelector('#update-dot').hidden`));
  // Android explains full screen once per phone, over the app, until it is dismissed.
  await until('the full screen notice can be dismissed', () => tapNative(/^got it$/i));
  await sleep(800);
  shot('1-title');

  const [w, h] = adb('shell', 'wm', 'size').match(/(\d+)x(\d+)/).slice(1).map(Number);
  for (let i = 0; i < 6; i++) adb('shell', 'input', 'swipe', `${w / 2}`, `${h * 0.7}`, `${w / 4}`, `${h * 0.7}`, '450');
  shot('2-playing');
  await until('touches reach the game', () => page(`document.body.classList.contains('playing')`));
  const fps = await page(`new Promise(r => { let n = 0; const t = performance.now(); const f = () => ++n < 20 ? requestAnimationFrame(f) : r(Math.round(20000 / (performance.now() - t))); f(); })`);
  console.log(`    ${fps} frames a second here, ${await page('navigator.userAgent.match(/Chrome.[0-9.]+/)[0]')}`);

  // No speakers here, but the recordings, two for everywhere and one for this place, must unpack in the app and the motor must answer.
  const sounds = await page(`(async () => {
    const files = performance.getEntriesByType('resource').map((e) => e.name).filter((n) => n.endsWith('.ogg'));
    const long = await Promise.all(files.map(async (f) => Math.round((await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await (await fetch(f)).arrayBuffer())).duration)));
    return JSON.stringify({ files: files.map((f) => f.split('/').pop().split(/[-.]/)[0]).sort(), long, knock: typeof FlipNative.feel('click:0.90:0,tick:0.40:45'), wave: typeof FlipNative.feel('~60:255,40:80') });
  })()`);
  console.log(`    sounds ${sounds}`);
  const heard = JSON.parse(sounds);
  if (`${heard.files}` !== 'close,lake,wide' || heard.long.some((s) => s < 40) || heard.knock !== 'boolean' || heard.wave !== 'boolean') throw new Error('the sounds or the motor do not work in the app');

  await page(`document.querySelector('#open-cliff').click()`);
  await sleep(1500);
  shot('2-cliff');
  await until('the next bounce can go off the cliff', () => page(`(() => { const b = document.querySelector('#jump'); if (b.hidden) return false; if (!b.classList.contains('armed')) b.click(); return true; })()`));
  await until('a dive ends in the water', () => page(`/flop|smack/i.test(document.querySelector('#callout strong').textContent)`), 90);
  shot('2-water');
  await page(`document.querySelector('#open-cliff').click()`);

  await page(`document.querySelector('#open-book').click(); document.querySelector('.tricks button').click()`);
  await until('the trick book plays a trick', () => page(`document.querySelector('.demo canvas')?.width > 300`));
  await sleep(1500);
  shot('2-book');
  adb('shell', 'input', 'keyevent', 'BACK');
  await until('back closes the book', () => page(`document.querySelector('#book').hidden`));

  await page(`document.querySelector('#open-settings').click()`);
  await press('Check for updates').catch(() => {}); // the daily check may already have found it
  await until('settings offer the new version', async () => /is ready/.test(await updates()));
  await page(`document.querySelector('.update').scrollIntoView({ block: 'center' })`);
  shot('3-update');
  await press('Update');
  await until('it explains the missing permission', async () => /needs your OK/.test(await updates()));
  await press('Open Android settings');
  await until('the right Android page opens', () => /unknown|ManageExternalSources|settings/i.test(adb('shell', 'dumpsys', 'window').match(/mCurrentFocus.*/)[0]));
  shot('4-permission');
  adb('shell', 'appops', 'set', PKG, 'REQUEST_INSTALL_PACKAGES', 'allow');
  // Changing this permission may restart the app, as it does on a real phone.
  const best = `(() => { const s = JSON.parse(localStorage['flip-save']); return s.lastCheck })()`;
  open(PKG);
  await sleep(3000);
  const saved = await until('the save is there before updating', () => page(best));
  const asked = () => /packageinstaller/i.test(adb('shell', 'dumpsys', 'window').match(/mCurrentFocus.*/)[0]);
  if (!asked()) {
    await page(`document.querySelector('#settings').hidden && document.querySelector('#open-settings').click()`);
    await page(`window.FlipNative.checkForUpdate()`);
    await until('the update is offered again', async () => /is ready/.test(await updates()));
    await press('Update');
  }
  await until('it downloads, verifies and Android asks to install', asked, 60);
  shot('5-installer');
  await until('confirmed', () => tapNative(/^update$/i));
  await until('version 2 is installed over version 1', () => versionCode() === '2', 60);
  await sleep(2000);
  open(PKG);
  await until('progress survived the update', async () => (await page(best)) >= saved);
  // The save can be read before the game's own code has started, so tap until the settings really open.
  await until('the updated game starts and its settings open', () => page(`(() => {
    if (document.querySelector('#settings').hidden) document.querySelector('#open-settings').click();
    return [...document.querySelectorAll('#settings button')].some((b) => b.textContent === 'Check for updates');
  })()`));
  await press('Check for updates');
  await until('the new version knows it is the newest', async () => /newest/.test(await updates()));
  adb('shell', 'input', 'keyevent', 'BACK');
  await until('back closes settings', () => page(`document.querySelector('#settings').hidden`));

  adb('install', release);
  adb('logcat', '-c');
  open('com.theprobyte.flip');
  const started = Date.now();
  // An empty screen makes a small picture file, the game a large one.
  await until('the release build shows the game', () => shot('6-release-build') > 8e5, 60);
  console.log(`    after ${((Date.now() - started) / 1000).toFixed(0)} s`);
  const crash = adb('logcat', '-d', '-s', 'AndroidRuntime:E', 'chromium:E');
  if (/FATAL|crash detected|Uncaught/.test(crash)) throw new Error(crash);
  await until('the release build runs', () => adb('shell', 'pidof', 'com.theprobyte.flip').trim());
} catch (e) {
  console.log(`FAILED  ${e.message}`);
  try { shot('failed'); } catch { /* device gone */ }
  try { console.log(adb('logcat', '-d', '-t', '4000').split('\n').filter((l) => /flip|chromium|PackageInst|AndroidRuntime/i.test(l) && !/avc:/.test(l)).slice(-50).join('\n')); } catch { /* device gone */ }
  process.exitCode = 1;
} finally {
  server.close();
  server.closeAllConnections();
}
