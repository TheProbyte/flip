import './style.css';
import { Sound } from './audio';
import { Book, lineText } from './book';
import { makeLine, progress, today } from './daily';
import { Input } from './input';
import { newLooks, wear } from './looks';
import { appVersion, bridge } from './native';
import { Scene } from './render/scene';
import { load, store, tuningOf } from './save';
import { Settings } from './settings';
import { STEP, Trampoline, type GameEvent, type Timing } from './sim/trampoline';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;

const save = load();
const canvas = $<HTMLCanvasElement>('#stage');
const sim = new Trampoline(tuningOf(save));
const scene = new Scene(canvas);
const input = new Input(canvas);
const sound = new Sound();
const settings = new Settings($('#settings'), save, () => { applySettings(); showHint(); });
const book = new Book($('#book'), save, () => { $('#book-dot').hidden = true; applySettings(); showHint(); });
const panelOpen = () => settings.isOpen || book.isOpen;
const heightNow = $('#height b'), heightBest = $('#height span');
const callout = $('#callout'), hint = $('#hint'), timing = $('#timing'), comboLine = $('#combo');

let playing = false;
let combo: string[] = [];
let hidden = false;
let timingShown = -1e9;

/** First-play lessons, one at a time. Each is ticked off by doing it. */
const LESSONS: { text: string; done: (e: GameEvent) => boolean }[] = [
  { text: 'Hold before you land. Let go when the two lights meet', done: (e) => e.type === 'timing' && e.call === 'perfect' },
  { text: 'Now swipe sideways when the lights meet. Your arms throw the flip', done: (e) => e.type === 'launch' && e.lean !== 0 && !e.dropping },
  { text: 'Keep holding to tuck. Let go at Single, or hold on for a Double', done: (e) => e.type === 'land' && e.flips > 0 && e.grade !== 'flop' },
  { text: 'Slide sideways in the air to twist. Slide further to twist faster', done: (e) => e.type === 'land' && e.halfTwists > 0 && e.grade !== 'flop' },
  { text: 'Slide down in the air to pike', done: (e) => e.type === 'land' && /pike|seat/i.test(e.trick) },
  { text: 'Hold, slide just a little, and let go to drop onto your back or front', done: (e) => e.type === 'land' && (e.surface === 'back' || e.surface === 'front') },
  { text: 'Swipe back and down at a slant to throw a cork', done: (e) => e.type === 'land' && /cork|b-twist/i.test(e.trick) },
  { text: 'Now slant it up instead: a gainer', done: (e) => e.type === 'land' && /gainer|webster/i.test(e.trick) },
  { text: 'Too high? Swipe straight down as you land to stay low', done: (e) => e.type === 'timing' && e.call === 'soft' },
];

function applySettings(): void {
  Object.assign(sim.tuning, tuningOf(save));
  sound.setEnabled(save.sound);
  if (panelOpen()) input.release();
  sound.pause(panelOpen() || hidden);
}

function buzz(ms: number): void {
  if (save.vibration) navigator.vibrate?.(ms);
}

/** One line of help at the bottom: news first, then a lesson, then the line of the day. */
function showHint(): void {
  const lesson = LESSONS[save.lessons]?.text;
  const line = playing && !news && !lesson && save.showLine && !save.day!.done;
  hint.classList.toggle('line', line);
  if (!line) hint.textContent = !playing ? 'Touch to bounce' : news || lesson || '';
  else hint.replaceChildren(
    Object.assign(document.createElement('small'), { textContent: save.day!.n ? 'Extra line' : "Today's line" }),
    lineText(save.day!, progress(save.day!.tricks, combo)),
  );
}

let news = '', newsTimer = 0;
function tell(text: string): void {
  news = text;
  clearTimeout(newsTimer);
  newsTimer = window.setTimeout(() => { news = ''; showHint(); }, 5000);
  showHint();
}

/** A new line each day. Landing one already begun past midnight still counts. */
function freshDay(): void {
  const day = today();
  if (save.day?.day === day) return;
  save.day = makeLine(day, 0, save.best, save.tricks, save.twoHands);
  store(save);
}

function checkLooks(): void {
  const names = newLooks(save);
  if (!names.length) return;
  $('#book-dot').hidden = false;
  tell(names.length > 1 ? `${names.length} new looks in the book: ${names.join(', ')}` : `New look in the book: ${names[0]}`);
}

/** Did that trick finish the line? */
function checkLine(): boolean {
  const line = save.day!;
  if (line.done || progress(line.tricks, combo) < line.tricks.length) return false;
  line.done = true;
  save.lines++;
  return true;
}

function say(title: string, sub: string, kind = ''): void {
  // Letters flip in one by one. Words stay whole, so a long name still breaks between them.
  let i = 0;
  const name = callout.querySelector('strong')!;
  name.setAttribute('aria-label', title);
  name.replaceChildren(...title.split(' ').flatMap((word, n) => {
    const whole = document.createElement('span');
    whole.style.animation = 'none';
    for (const ch of word) {
      const letter = Object.assign(document.createElement('span'), { textContent: ch });
      letter.style.setProperty('--i', `${i++}`);
      whole.append(letter);
    }
    return n ? [' ', whole] : [whole];
  }));
  callout.className = kind;
  callout.querySelector('em')!.textContent = sub;
  callout.classList.remove('show');
  void callout.offsetWidth; // restart the animation
  callout.classList.add('show');
}

/** The run of tricks so far, newest last: Double back × Full-in × Full-out. */
function showCombo(over: boolean): void {
  comboLine.hidden = combo.length < 2;
  comboLine.classList.toggle('over', over);
  if (over || combo.length < 2) return;
  const recent = combo.slice(-4), hidden = combo.length - recent.length;
  const cross = () => Object.assign(document.createElement('i'), { textContent: '×' });
  comboLine.replaceChildren();
  if (hidden) comboLine.append(`+${hidden}`, cross());
  recent.forEach((name, i) => {
    if (i) comboLine.append(cross(), document.createElement('wbr'));
    comboLine.append(Object.assign(document.createElement('span'), { textContent: name, className: i === recent.length - 1 ? 'new' : '' }));
  });
}

/** A plain bounce or a flop ends the run. */
function endCombo(title: string): void {
  const n = combo.length;
  if (title || n > 1) say(title || `${n} trick combo`, title && n > 1 ? `after a ${n} trick combo` : '', title ? 'flop' : '');
  if (n > 1) showCombo(true);
  combo = [];
}

/** Says how the release was, right at the trampoline where the eyes are. */
function callTiming(call: Timing, row: number): void {
  timing.textContent = { perfect: row > 1 ? `Perfect x${row}` : 'Perfect', good: 'Good', early: 'Early', late: 'Late', soft: 'Soft' }[call];
  timing.className = call;
  timingShown = performance.now();
  void timing.offsetWidth;
  timing.classList.add('show');
}

function handle(e: GameEvent): void {
  if (e.type === 'touch') {
    sound.thump(Math.min(1, e.speed / 14));
    scene.puff(Math.min(1, e.speed / 14));
  }
  if (e.type === 'launch') sound.note(e.height, e.timing < 0.5);
  if (e.type === 'kick') { sound.kick(); buzz(6); }
  if (!playing) return;

  if (e.type === 'lowest' && e.loading) buzz(8); // a tick to feel the moment by
  if (e.type === 'timing') {
    callTiming(e.call, e.row);
    scene.swing(e.call, sim.countdown, sim.x);
    if (e.call === 'perfect') {
      sound.perfect(e.row);
      buzz(16);
      save.perfects = Math.max(save.perfects, e.row);
    }
  }

  if (e.type === 'land') {
    scene.feel({ stomped: 1, clean: 0.7, sketchy: -0.3, flop: -1 }[e.grade]);
    if (e.grade === 'flop') {
      sound.flop();
      buzz(45);
      scene.bump(0.12);
      endCombo('Flop');
    } else {
      buzz(e.grade === 'stomped' ? 22 : 10);
      if (e.trick) {
        combo.push(e.trick);
        const lined = checkLine();
        say(e.trick, lined ? 'Line landed!' : { stomped: 'Stomped it', clean: 'Clean', sketchy: 'Sketchy' }[e.grade], lined ? 'line' : e.grade);
        showCombo(false);
        if (lined) {
          scene.celebrate(sim.x);
          sound.perfect(8);
        }
        save.tricks[e.trick] = (save.tricks[e.trick] ?? 0) + 1;
        save.streak = Math.max(save.streak, combo.length);
        if (combo.length > 1 && combo.length > save.combo.length) save.combo = combo.slice();
      } else endCombo('');
      if (e.height > save.best) save.best = Math.round(e.height * 10) / 10;
    }
    if (!combo.length) freshDay();
    checkLooks();
    if (!save.toldTwo && !news && save.lessons >= LESSONS.length && e.grade !== 'flop') {
      save.toldTwo = true;
      if (!save.twoHands) tell('Got a spare finger? Hold it down as you swipe for an aerial. The book has more');
    }
    showHint();
    heightBest.textContent = `best ${save.best.toFixed(1)} m`;
    store(save);
  }
  if (LESSONS[save.lessons]?.done(e)) {
    save.lessons++;
    store(save);
    showHint();
  }
}

input.twoHands = () => save.twoHands;
input.flying = () => sim.phase === 'air' && !sim.nearBed;
input.onSecond = () => { save.twoHands = true; };
input.onFirstTouch = () => {
  sound.unlock();
  if (playing) return;
  playing = true;
  document.body.classList.add('playing');
  showHint();
};

$('#open-book').onclick = () => {
  freshDay();
  book.openAt($('#book-dot').hidden ? 'tricks' : 'looks');
};
$('#open-settings').onclick = () => settings.open();
window.flipBack = () => {
  if (!panelOpen()) return false;
  (book.isOpen ? book : settings).close();
  return true;
};
window.flipInsets = (top, bottom) => {
  document.documentElement.style.setProperty('--inset-top', `${top}px`);
  document.documentElement.style.setProperty('--inset-bottom', `${bottom}px`);
};
window.flipPause = (paused) => {
  hidden = paused;
  input.release();
  sound.pause(paused || panelOpen());
};
window.flipUpdate = (s) => {
  settings.setUpdate(s);
  if (s.state === 'available') $('#update-dot').hidden = false;
  if (s.state === 'current') $('#update-dot').hidden = true;
  // Remember only checks that got an answer, so being offline doesn't use up the day.
  if (s.state === 'available' || s.state === 'current') {
    save.lastCheck = Date.now();
    store(save);
  }
};
document.addEventListener('visibilitychange', () => window.flipPause!(document.hidden));
addEventListener('resize', () => scene.resize());
addEventListener('contextmenu', (e) => e.preventDefault());

// Print grain: one small noise tile, repeated by the browser, so it costs nothing per frame.
{
  const t = document.createElement('canvas');
  t.width = t.height = 192;
  const c = t.getContext('2d')!, d = c.createImageData(192, 192);
  for (let i = 0; i < d.data.length; i += 4) {
    d.data[i] = d.data[i + 1] = d.data[i + 2] = Math.random() < 0.5 ? 0 : 255;
    d.data[i + 3] = Math.random() * 12;
  }
  c.putImageData(d, 0, 0);
  const grain = $('#grain');
  grain.style.backgroundImage = `url(${t.toDataURL()})`;
  grain.style.backgroundSize = '96px';
}

const version = appVersion();
if (version && save.lastVersion && save.lastVersion !== version) say(`Now on ${version}`, 'Update installed');
if (version && save.lastVersion !== version) {
  save.lastVersion = version;
  store(save);
}
if (bridge() && save.autoCheck && Date.now() - save.lastCheck > 864e5) bridge()!.checkForUpdate();

heightBest.textContent = `best ${save.best.toFixed(1)} m`;
freshDay();
wear(save.fit, save.bed);
showHint();
applySettings();
checkLooks();

let last = performance.now();
let owed = 0;
let shown = '';
function frame(now: number): void {
  requestAnimationFrame(frame);
  // The first frame can be stamped slightly before `last` was read, so never go backwards.
  const real = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  if (panelOpen() || hidden) return;
  owed += real;
  while (owed >= STEP) {
    owed -= STEP;
    sim.step(input.state);
    scene.trace(sim);
    for (const e of sim.events.splice(0)) handle(e);
  }
  sound.air(Math.abs(sim.spinRate), Math.abs(sim.vy));
  if (import.meta.env.PROD && sim.phase === 'bed') scene.pace(real);
  scene.draw(sim, real, { glow: save.glow, calm: save.calm, title: !playing }, owed / STEP);
  if (now - timingShown < 1200) timing.style.top = `${Math.min(scene.bedOnScreen() + 50, innerHeight - 90)}px`;
  const text = sim.height.toFixed(1);
  if (text !== shown) heightNow.textContent = shown = text;
}
requestAnimationFrame(frame);

// Lets automated checks read the running game during development only.
if (import.meta.env.DEV) Object.assign(window, { __flip: { sim, scene, save, input } });
