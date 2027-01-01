import './style.css';
import { Sound } from './audio';
import { isAt, makeAsk, placeOf, PLACES, reward, setPlace, soFar, Tally, worth, type Ask, type Place } from './asks';
import { Book, lineText } from './book';
import { advice, Guide, isClimb, StepRow, twoThumbs, type Page } from './guide';
import { feel, FEELS } from './haptics';
import { Input } from './input';
import { costOf, earn, newLooks, nextGift, wear, type Gift } from './looks';
import { appVersion, bridge } from './native';
import { Scene } from './render/scene';
import { Replay } from './replay';
import { load, store, tuningOf } from './save';
import { DEMOS } from './sim/demos';
import { FIRST, GUIDED, School } from './school';
import { Floor, floorTuning } from './sim/floor';
import { Spot, spotTuning } from './sim/spot';
import { Wall } from './sim/wall';
import { PassScore } from './sim/score';
import { Tips } from './tips';
import { Tape, type Kind } from './sim/tape';
import { Settings } from './settings';
import { giftPicture, putOn } from './wardrobe';
import { COUNT, STEP, THROWS, Trampoline, type GameEvent, type Timing } from './sim/trampoline';

const $ = <T extends HTMLElement>(q: string) => document.querySelector<T>(q)!;

const save = load();
const canvas = $<HTMLCanvasElement>('#stage'), fade = $<HTMLCanvasElement>('#fade'), cueBox = $('#cue');
const bed = new Trampoline(tuningOf(save)), wall = new Wall(tuningOf(save)), floor = new Floor(floorTuning(tuningOf(save))), grass = new Spot(spotTuning(tuningOf(save)));
const simAt = (p: Place): Trampoline => (p === 'floor' ? floor : p === 'spot' ? grass : p === 'wall' ? wall : bed);
/** The ones with a run-up and points, and no trampoline. */
const onFoot = (p: Place) => p === 'floor' || p === 'spot';
let sim: Trampoline = simAt(placeOf(save));
const scene = new Scene(canvas);
const input = new Input(canvas);
const sound = new Sound();
const settings = new Settings($('#settings'), save, () => { applySettings(); showHint(); });
const book = new Book($('#book'), save, () => { $('#book-dot').hidden = !save.unseen.length; applySettings(); showHint(); }, (e) => practise(e), dressUp);
const tape = new Tape();
const panelOpen = () => settings.isOpen || book.isOpen;
const heightNow = $('#height b'), heightBest = $('#height span');
const callout = $('#callout'), hint = $('#hint'), timing = $('#timing'), comboLine = $('#combo');

const jump = $<HTMLButtonElement>('#jump');
const rewatch = $<HTMLButtonElement>('#rewatch');
const threw = $('#threw'), pad = $('#pad'), spot = $('#spot'), fan = $('#fan'), coach = $('#coach'), showLine = $<HTMLButtonElement>('#show-line');

let playing = false;
let combo: string[] = [];
/** How much of the run has already been paid for: by landing the combo asked for, and by anything. */
let tally = new Tally();
/** How she got into what comes next, and into everything in `combo`, at the tricking spot. */
let way = '', ways: string[] = [];
function newRun(): void {
  combo = [];
  ways = [];
  tally = new Tally();
}
let hidden = false;
let timingShown = -1e9;

/** First-play lessons, one at a time. Each is ticked off by doing it. */
const LESSONS: { text: string; done: (e: GameEvent) => boolean }[] = [
  { text: 'Hold before you land. Let go when the two lights meet', done: (e) => e.type === 'timing' && e.call === 'perfect' },
  { text: 'Now pick a flip on the way down: hold and swipe left or right', done: (e) => e.type === 'launch' && e.lean !== 0 && !e.dropping },
  { text: 'Pick a flip and keep holding to tuck. Let go at Single, or hold on for a Double', done: (e) => e.type === 'land' && e.flips > 0 && e.grade !== 'flop' },
  { text: 'Pick a flip and let go at the lights for a bigger one. Hold again in the air to tuck', done: (e) => e.type === 'launch' && e.lean !== 0 && !e.dropping && e.timing >= 0.8 },
  { text: 'Slide left or right in the air to twist, further for faster. Let go when it says what you want', done: (e) => e.type === 'land' && e.halfTwists > 0 && e.grade !== 'flop' },
  { text: 'Slide down in the air to pike', done: (e) => e.type === 'land' && /pike|seat/i.test(e.trick) },
  { text: 'Quick flick up in the air to land on your back, or down for your stomach', done: (e) => e.type === 'land' && (e.surface === 'back' || e.surface === 'front') },
  { text: 'On the way down, swipe back and down at a slant to pick a cork', done: (e) => e.type === 'land' && /cork|b-twist/i.test(e.trick) },
  { text: 'Now slant it up instead: a gainer', done: (e) => e.type === 'land' && /gainer|webster/i.test(e.trick) },
  { text: 'Too high? Swipe straight down as you land to stay low', done: (e) => e.type === 'timing' && e.call === 'soft' },
  { text: 'Coming down high, curve your swipe down and then across. The height turns into a fast flip', done: (e) => e.type === 'launch' && e.fast },
  { text: 'Tucked? Slide up while you hold to squeeze tight and spin faster', done: (e) => e.type === 'land' && e.tight && e.grade !== 'flop' },
  { text: 'Coming down high? Flick to pick your next trick early. Hold and slide still twists', done: (e) => e.type === 'pick' && e.early },
];

const CORKS = LESSONS.findIndex((l) => /cork/.test(l.text));

/** How to dive, until a few have gone in. */
function diveHint(): string {
  const n = Object.keys(save.dives).length;
  if (!save.cliff || lesson || sim.phase === 'water') return '';
  if (sim.diving) return n < 4 ? 'Stay spread out. Hold when the ring turns gold' : '';
  if (sim.armed) return n < 3 ? 'Off the edge next. Swipe on the way down for a flip, or just let go for a classic' : '';
  return n < 1 ? 'Tap Jump off when you are ready to go over the edge' : '';
}

/** Tumbling, one step at a time. */
const PASSES: { text: string; done: (e: GameEvent) => boolean }[] = [
  { text: 'Hold to run. Let go when the lights meet for a roundoff', done: (e) => e.type === 'link' },
  { text: 'Hold again as you come over. Let go at the lights for a handspring', done: (e) => e.type === 'link' && e.name === 'Handspring' },
  { text: 'Off a roundoff, hold again and swipe right for a flip', done: (e) => e.type === 'land' && !!e.trick && combo.length > 1 && e.grade !== 'flop' },
  { text: 'Speed takes you higher. Keep going to the gold pad and flip into the foam', done: (e) => e.type === 'pit' && e.flips > 0 },
  { text: 'Off the run, swipe right and up for a webster, right and down for a B-twist', done: (e) => e.type === 'land' && /webster|b-twist/i.test(e.trick) },
  { text: 'Swipe left off the run to throw it backwards: up is a gainer, down is a cork', done: (e) => e.type === 'land' && /gainer|cork/i.test(e.trick) },
  { text: 'Thumb off as you land and you stick it. New tricks score more than the same one twice', done: (e) => e.type === 'stick' && e.moves > 2 },
];
/** And what the wall is for. */
const CLIMB: { text: string; done: (e: GameEvent) => boolean }[] = [
  { text: 'You land on your back here. Hold as you come down and let go at the lights to run up the wall', done: (e) => e.type === 'off' && e.from === 'wall' },
  { text: 'Hold and swipe up, then let go at the lights, to run up and stand on top', done: (e) => e.type === 'link' && e.name === 'Wall walk' },
  { text: 'On top, touch and let go to drop back in', done: (e) => e.type === 'land' && e.trick === 'Drop in' },
  { text: 'Hold and swipe left to flip off the wall. Hold in the air to tuck', done: (e) => e.type === 'land' && /^Wall /.test(e.trick) && e.flips > 0 },
  { text: 'Hold and swipe right to flip on to the top', done: (e) => e.type === 'link' && / to top$/.test(e.name) },
  { text: 'On top, swipe left or right to flip back in', done: (e) => e.type === 'land' && !sim.springs && e.flips > 0 && e.grade !== 'flop' && !/^Wall /.test(e.trick) },
  { text: 'Want your feet instead? Quick flick down in the air', done: (e) => e.type === 'flat' && e.to === 'feet' && !e.late },
];
/** Tricking: one leg to the next. */
const TRICKS: { text: string; done: (e: GameEvent) => boolean }[] = [
  { text: 'Hold to run. Let go when the lights meet for a tornado kick', done: (e) => e.type === 'land' && /kick|cheat/i.test(e.trick) && e.grade !== 'flop' },
  { text: 'Hold to run, swipe left and down, and let go at the lights for a cork', done: (e) => e.type === 'land' && /cork/i.test(e.trick) && e.grade !== 'flop' },
  { text: 'Hold again before you land and you go straight on into the next trick', done: (e) => e.type === 'flow' && e.link !== 'J-step' },
  { text: 'Left and up is a gainer. Right and down is a B-twist, right and up a webster', done: (e) => e.type === 'land' && /gainer|b-twist|webster/i.test(e.trick) && e.grade !== 'flop' },
  { text: 'Straight left or right is a flip off two feet. Hold in the air to tuck, slide to twist', done: (e) => e.type === 'land' && !e.did.style && e.flips > 0 && e.grade !== 'flop' },
  { text: 'Cork into cork is a swingthrough: you land on one leg and the other swings past', done: (e) => e.type === 'flow' && e.link === 'Swingthrough' },
  { text: 'Slide left or right in a kick to turn a 540 into a 720 or a 900', done: (e) => e.type === 'land' && /cheat/i.test(e.trick) && e.grade !== 'flop' },
  { text: 'Thumb off as you land and you stick it', done: (e) => e.type === 'stick' && e.moves > 2 },
];
const tips = new Tips(3), floorTips = new Tips(GUIDED), wallTips = new Tips(3), spotTips = new Tips(GUIDED);
/** How far the lessons have got for the place with a run-up she is at, and which they are. */
const taught = () => (save.spot ? save.spotLessons : save.floorLessons);
const runLessons = () => (save.spot ? TRICKS : PASSES);
const runTips = () => (save.spot ? spotTips : floorTips);
const learn = () => { if (save.spot) save.spotLessons++; else save.floorLessons++; };
const pass = new PassScore();
const points = (n: number) => n.toLocaleString('en');

const school = new School();
/** The very first bounces, which come with a thumb to copy. */
const beginning = () => placeOf(save) === 'bed' && save.lessons < FIRST && !lesson;
/** Nothing but the trampoline until there is a flip or two to take to the other places. */
function unveil(): void {
  const been = placeOf(save) !== 'bed' || save.floorLessons || save.spotLessons || save.wallLessons || Object.keys(save.dives).length;
  const few = save.lessons < 4 && !been, { classList } = document.body;
  const arrived = classList.contains('few') && !few && playing;
  classList.toggle('few', few);
  classList.toggle('first', playing && beginning());
  if (arrived) tell('New places to flip: a wall, a spring floor, a tricking spot and a cliff. They are at the top');
}
/** She shows a short pass first, until the player has done one. */
function showPass(): void {
  if (taught() >= GUIDED) return;
  input.release();
  school.watch(save.spot);
  news = '';
  makeRoom();
  showHint();
}
/** The player's turn, from the start of the floor. */
function endPass(): void {
  melt();
  school.stop();
  sim.restart();
  sim.events.length = 0;
  tape.cut(sim, false, false);
  scene.cut();
  showHint();
}
/** What is on screen now stays a moment and melts into whatever comes next. */
function melt(): void {
  fade.width = canvas.width;
  fade.height = canvas.height;
  fade.getContext('2d')!.drawImage(canvas, 0, 0);
  fade.classList.remove('go');
  void fade.offsetWidth;
  fade.classList.add('go');
}
let cueWas = '', cueTall = 0;
function showCue(): void {
  const { cue } = school, now = !cue ? '' : `${cue.show} ${cue.text}`;
  document.body.classList.toggle('shown', school.watching);
  if (now) cueBox.style.top = `${Math.min(scene.bedOnScreen() + 66, hintTop() - cueTall - 8)}px`;
  if (now === cueWas) return;
  cueWas = now;
  cueBox.className = cue && now ? `on ${cue.show}` : '';
  cueBox.style.setProperty('--way', `${cue?.way ?? 0}deg`);
  if (cue && now) {
    cueBox.querySelector('b')!.textContent = cue.text;
    cueTall = cueBox.offsetHeight;
    cueBox.style.top = `${Math.min(scene.bedOnScreen() + 66, hintTop() - cueTall - 8)}px`;
  }
}

fade.onanimationend = () => { fade.width = fade.height = 0; };

let place: Place = placeOf(save);
/** To the trampoline, the cliff at the end of the meadow, the spring floor or the grass. */
function moveTo(to: Place): void {
  if (place === to) return;
  const cliff = to === 'cliff', walled = to === 'wall';
  if ((walled || place === 'wall') && !onFoot(to) && !onFoot(place)) {
    // The wall slides in or out while the bouncing goes on.
    if (sim.diving) {
      scene.rise();
      sim.restart();
    }
    wall.letGo();
    const next = walled ? wall : bed;
    next.take(sim);
    sim = next;
    newRun();
    showCombo(false);
    tape.endRun();
    tape.cut(sim, cliff, false);
    sound.slide(walled);
  } else if ([to, place].some((p) => onFoot(p) || p === 'wall')) {
    // Nothing to travel across between these, so one picture melts into the other.
    melt();
    school.stop();
    sim = simAt(to);
    input.release();
    sim.restart();
    sim.events.length = 0;
    newRun();
    pass.clear();
    showCombo(false);
    tape.endRun();
    tape.cut(sim, cliff, false);
    scene.high = cliff;
    scene.cut();
  }
  scene.walled = walled;
  place = to;
  askSeen = 0;
  if (onFoot(to) && playing) showPass();
  makeRoom();
  scene.high = cliff;
  sim.armed = false;
  if (sim.diving) {
    sim.restart();
    tape.cut(sim, cliff, false);
  }
  showBest();
  sayInto();
}
/** The first few combos that end in a dive come with how to do them. */
function sayInto(): void {
  if (!playing || place !== 'cliff' || !save.showLine || save.lineAway || Object.keys(save.dives).length < 1 || theAsk().tricks.length < 2 || (save.used.into ?? 0) > 1) return;
  use('into');
  tell('Flip on the trampoline, tap Jump off while you are in the air, and go straight into the dive');
}
function showBest(): void {
  const top = Math.max(0, ...Object.values(save.dives));
  const most = save.spot ? save.spotBest : save.passBest;
  heightBest.textContent = onFoot(place) ? (most ? `best ${points(most)}` : 'points') : save.cliff ? (top ? `best dive ${top.toFixed(1)}` : 'no dives yet') : `best ${save.best.toFixed(1)} m`;
  document.body.classList.toggle('floor', onFoot(place));
  document.body.classList.toggle('spot', place === 'spot');
  $('#open-cliff').setAttribute('aria-pressed', `${save.cliff}`);
  $('#open-floor').setAttribute('aria-pressed', `${save.floor}`);
  $('#open-spot').setAttribute('aria-pressed', `${save.spot}`);
  $('#open-wall').setAttribute('aria-pressed', `${save.atWall}`);
  $('#wall-dot').hidden = save.wallSeen ||= save.atWall;
  $('#floor-dot').hidden = save.floorSeen ||= save.floor;
  $('#spot-dot').hidden = save.spotSeen ||= save.spot;
  $('#cliff-dot').hidden = save.cliffSeen ||= save.cliff;
}
let jumpWas = '';
function showJump(): void {
  const state = !save.cliff || lesson || sim.diving || sim.phase === 'flop' ? '' : sim.armed ? 'armed' : 'ready';
  if (state === jumpWas) return;
  jumpWas = state;
  jump.hidden = !state;
  jump.className = state; // and `due` from showHint
  jump.textContent = state === 'armed' ? 'Next one' : 'Jump off';
  jump.setAttribute('aria-pressed', `${state === 'armed'}`);
  showHint();
}

function applySettings(): void {
  bridge()?.smooth?.(save.smooth);
  const on = PLACES.filter((p) => isAt(save, p));
  if (on.length > 1) setPlace(save, on.find((p) => p !== place)!); // one place at a time: the one just asked for
  moveTo(placeOf(save));
  const feel = tuningOf(save);
  if (JSON.stringify(feel) !== JSON.stringify(bed.tuning)) {
    Object.assign(bed.tuning, feel);
    Object.assign(wall.tuning, feel);
    Object.assign(floor.tuning, floorTuning(feel));
    Object.assign(grass.tuning, spotTuning(feel));
    tape.clear(); // what was done before would not come out the same
  }
  showRewatch();
  sound.setEnabled(save.sound, save.music);
  if (panelOpen()) input.release();
  sound.behind(panelOpen());
  sound.pause(hidden);
}

/** Something to feel in the hand. */
function buzz(what: ReturnType<typeof FEELS[keyof typeof FEELS]>): void {
  if (save.vibration) feel(what);
}

/** Something worth seeing again just happened. */
function keep(name: string, kind: Kind): void {
  tape.name(name, kind);
  showRewatch(true);
}
let dimmer = 0;
function showRewatch(fresh = false): void {
  rewatch.hidden = !save.replays || !playing || !tape.clips().length;
  if (!fresh) return;
  clearTimeout(dimmer);
  rewatch.classList.add('new');
  dimmer = window.setTimeout(() => rewatch.classList.remove('new'), 5000);
}

/** One line of help at the bottom: news first, then a lesson, then the line of the day. */
function showHint(): void {
  unveil();
  hint.hidden = !!lesson;
  if (lesson) return;
  // Someone who learned to swipe at the lights hears once that it is the other way round now.
  const moved = save.lessons >= LESSONS.length && !Object.keys(save.used).some((k) => k.startsWith('pick ')) ? 'New: hold and swipe on the way down to pick your trick. Then let go at the lights'
    : save.lessons >= LESSONS.length && !save.used.flat ? 'New: quick flick up in the air to land on your back, or down for your stomach' : '';
  const foot = onFoot(place), over = foot && (sim.phase === 'pit' || (sim.phase === 'stand' && pass.moves > 0));
  const tip = foot ? (taught() >= GUIDED && runTips().showing && !over && runLessons()[taught()]?.text) || '' : save.atWall ? (wallTips.showing && CLIMB[save.wallLessons]?.text) || '' : (tips.showing && !beginning() && (LESSONS[save.lessons]?.text || moved)) || '';
  const first = foot ? (school.watching ? 'Watch once. Touch to have a go' : over && (save.used.again ?? 0) < 3 ? 'Hold to run it again' : '') : diveHint();
  const text = !playing ? (foot ? 'Touch to run' : 'Touch to bounce') : sim.diving ? first : news || first || tip;
  const ask = theAsk(), done = soFar(ask, combo.slice(tally.asked)), gift = nextGift(save, place);
  // With one trick left before the dive, it is time to ask for the edge.
  jump.classList.toggle('due', !!ask.dive && ask.tricks.length > 1 && done >= ask.tricks.length - 2 && !sim.armed);
  const some = playing && !school.watching && save.showLine && (foot ? taught() >= GUIDED : save.atWall ? save.wallLessons >= 4 : save.lessons >= 4);
  const line = some && !save.lineAway && !text && !sim.diving && sim.phase !== 'water';
  showLine.hidden = !some || !save.lineAway;
  hint.classList.toggle('line', line);
  const ready = gift && save.toward[place] + worth(ask) >= costOf(gift, save); // this one unlocks it
  hint.classList.toggle('slim', line && askSeen >= 4 && !done && !ready); // a small reminder once it has been read
  if (line) hint.replaceChildren(
    Object.assign(document.createElement('small'), { textContent: gift ? (ready ? `Land it to unlock ${gift.name}` : `${ask.tricks.length > 1 ? 'Combo' : 'Dive'} for ${gift.name}`) : ask.tricks.length > 1 ? 'Combo' : 'Dive' }),
    lineText(ask, done), ...(gift ? [pips(save.toward[place], costOf(gift, save), worth(ask))] : []),
  );
  else hint.textContent = text;
  // Tips and the line can be put away. The rest of the card lets touches through, as thumbs live down there.
  const shut = line ? putLineAway : tip && text === tip ? nextTip : null;
  hint.classList.toggle('shuts', !!shut);
  if (shut) {
    const x = Object.assign(document.createElement('button'), { onclick: shut });
    x.setAttribute('aria-label', 'Put this away');
    hint.append(x);
  }
}
let askSeen = 0; // landings with it on screen
/** Off the screen, until the button that is there instead brings it back. */
function putLineAway(): void {
  save.lineAway = true;
  store(save);
  showHint();
}
showLine.onclick = () => {
  save.lineAway = false;
  askSeen = 0;
  news = '';
  runTips().away();
  wallTips.away();
  tips.away(); // it was asked for, so nothing else takes its place
  store(save);
  showHint();
};
/** The combo to land here. There always is one. */
function theAsk(): Ask {
  const ask = (save.asks[place] ??= makeAsk(place, 0, save));
  if (place === 'cliff') ask.dive = true; // ones saved before there were combos don't say
  return ask;
}
/** How far along the next unlock is, and how far this combo would take it. */
function pips(now: number, all: number, more: number): HTMLElement {
  const box = document.createElement('div');
  box.className = 'pips';
  for (let i = 0; i < all; i++) box.append(Object.assign(document.createElement('i'), { className: i < now ? 'on' : i < now + more ? 'soon' : '' }));
  return box;
}
function nextTip(): void {
  if (onFoot(place)) learn();
  else if (save.atWall) save.wallLessons++;
  else skipTip();
  (onFoot(place) ? runTips() : save.atWall ? wallTips : tips).away();
  store(save);
  showHint();
}
function skipTip(): void {
  if (LESSONS[save.lessons]) save.lessons++;
  else if (Object.keys(save.used).some((k) => k.startsWith('pick '))) save.used.flat = 1;
  else save.used['pick told'] = 1;
}

/** A trick being practised: its steps on screen, and a word on what to change after each go. */
let lesson: { entry: Page; guide: Guide; row: StepRow; note: HTMLElement; got: number } | null = null;
function practise(entry: Page | null): void {
  const needs = entry && isClimb(entry) ? 'wall' : 'bed';
  if (entry && (onFoot(placeOf(save)) || save.atWall !== (needs === 'wall'))) { // where it is done
    setPlace(save, needs);
    store(save);
    applySettings();
  }
  coach.hidden = !entry;
  lesson = null;
  sim.armed = false;
  if (entry) {
    const guide = new Guide(entry), row = new StepRow(guide), h = isClimb(entry) ? 0 : DEMOS[entry.name].h;
    const note = Object.assign(document.createElement('p'), { textContent: h > 3 ? `Bounce up to about ${Math.ceil(h)} m first` : twoThumbs(entry) ? 'One thumb on each side of the screen' : 'Follow the steps' });
    const stop = Object.assign(document.createElement('button'), { textContent: 'Stop', onclick: () => practise(null) });
    const head = document.createElement('div');
    head.append(Object.assign(document.createElement('strong'), { textContent: entry.name }), stop);
    coach.replaceChildren(head, note, row.root);
    row.show(isClimb(entry) ? 1 : sim.faces);
    lesson = { entry, guide, row, note, got: 0 };
  }
  makeRoom();
  showHint();
}

/** Lifts the trampoline so the steps never cover the lights. */
function makeRoom(): void {
  // On the floor's first lessons the thumb to copy goes under the lights.
  scene.room = lesson ? Math.max(190, coach.offsetHeight + 56) : playing && (onFoot(placeOf(save)) ? taught() < GUIDED : beginning()) ? 276 : 190;
}

/** What the last go was, against what it was meant to be. */
function review(e: Extract<GameEvent, { type: 'land' }>): void {
  if (!lesson || (!e.trick && (isClimb(lesson.entry) || lesson.entry.t.from === 'feet'))) return; // a plain bounce says nothing
  const { entry, note } = lesson;
  if (e.trick === entry.name && e.grade !== 'flop') {
    lesson.got++;
    note.textContent = lesson.got > 1 ? `That's it! ${lesson.got} landed` : "That's it!";
    note.className = 'yes';
    scene.celebrate(sim.x);
    return;
  }
  if (isClimb(entry)) {
    if (sim.springs) return; // still getting up there
    note.className = '';
    note.textContent = e.grade === 'flop' ? 'So close. Swipe near the top of the wall, and let go a little sooner' : `${e.trick}. Follow the steps and try it again`;
    makeRoom();
    return;
  }
  const { t } = entry;
  if (t.from !== 'feet' && e.did.from === 'feet') return; // still getting into place
  note.className = '';
  note.textContent = `${e.grade === 'flop' ? '' : e.trick ? `${e.trick}. ` : ''}${advice(entry, e.did, e.grade)}`;
  makeRoom();
}

let news = '', newsTimer = 0;
function tell(text: string): void {
  news = text;
  clearTimeout(newsTimer);
  newsTimer = window.setTimeout(() => { news = ''; showHint(); }, 5000);
  showHint();
}

let isNews = save.unseen.length > 0; // since the book was last open
function checkLooks(): void {
  const names = newLooks(save);
  if (!names.length) return;
  isNews = true;
  $('#book-dot').hidden = false;
  sound.gift();
  tell(names.length > 1 ? `${names.length} new looks in the book: ${names.join(', ')}` : `New look in the book: ${names[0]}`);
}

/** Did that finish a combo? Then it pays, the next one is already up, and there may be something new to wear. Says what to tell the player. */
function checkCombo(dive = '', extra = 0): string {
  const ask = theAsk(), won = dive ? reward(ask, [...combo.slice(tally.asked), dive], [dive]) : tally.pay(ask, combo);
  if (!won) return '';
  if (won.asked) {
    askSeen = 0;
    save.asks[place] = makeAsk(place, ask.n + 1, save);
  }
  save.lines++;
  const from = place === 'cliff' && !dive ? 'bed' : place; // on the trampoline still, waiting to jump off
  // The combo on the card is what unlocks things. Anything else only fills them up, unless there is no card.
  const points = won.points + extra, got = earn(save, points, from, won.asked || !save.showLine || save.lineAway ? 1 : 0), next = nextGift(save, from), what = won.asked ? (ask.tricks.length > 1 ? 'Combo landed' : 'Dive done') : 'Five different';
  scene.celebrate(sim.x);
  sound.cheer();
  buzz(FEELS.cheer());
  if (got.length) {
    save.unseen.push(...got.map((g) => g.key));
    isNews = true;
    $('#book-dot').hidden = false;
    sound.gift();
    unwrap(got);
    return `${what}! ${got[got.length - 1].name} unlocked`;
  }
  if (!next) return `${what}!`;
  const all = costOf(next, save), has = save.toward[from];
  return has < all ? `${what}! +${points}, ${all - has} to go for ${next.name}` : `${what}! ${from === place ? `Land your next ${place === 'cliff' ? 'dive' : 'combo'}` : 'Land a trampoline combo'} to unlock ${next.name}`;
}

const box = $('#gift');
let boxTimer = 0;
/** Something was unlocked: what it is, and a button to use it straight away. It goes by itself. */
function unwrap(got: Gift[]): void {
  const g = got[got.length - 1], picture = document.createElement('canvas'), text = document.createElement('div');
  const use = Object.assign(document.createElement('button'), { textContent: Object.keys(g.world).length ? 'Use it' : 'Wear it', onclick: () => {
    putOn(save, g);
    dressUp();
    save.unseen = save.unseen.filter((k) => k !== g.key);
    $('#book-dot').hidden = !save.unseen.length;
    store(save);
    use.remove();
  } });
  const pick = Object.assign(document.createElement('button'), { className: 'pick', textContent: 'Pick what to unlock next', onclick: () => { box.hidden = true; book.openAt('pick'); } });
  text.append(Object.assign(document.createElement('small'), { textContent: got.length > 1 ? `${g.what}, and ${got.length - 1} more` : g.what }), Object.assign(document.createElement('strong'), { textContent: g.name }));
  box.replaceChildren(picture, text, use, ...(nextGift(save, place) ? [pick] : []));
  box.hidden = false;
  box.classList.remove('in');
  void box.offsetWidth;
  box.classList.add('in');
  giftPicture(picture, g, save);
  clearTimeout(boxTimer);
  boxTimer = window.setTimeout(() => { box.hidden = true; }, 9000);
}
/** What is worn, and where it all happens. */
function dressUp(): void {
  if (wear(save.fit, save)) scene.repaint();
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
  callout.classList.toggle('long', name.textContent!.length > 16);
  callout.querySelector('em')!.textContent = sub;
  callout.classList.remove('show');
  const tall = callout.offsetHeight; // reading it also restarts the animation
  comboLine.style.translate = `0 ${Math.max(0, tall - 84)}px`; // a name on two lines needs the room
  callout.classList.add('show');
}

/** The run of tricks so far, newest last: Double back × Full-in × Full-out. */
function showCombo(over: boolean): void {
  const spot = place === 'spot';
  comboLine.hidden = combo.length < (spot ? 1 : 2);
  comboLine.classList.toggle('over', over);
  if (over || comboLine.hidden) return;
  const recent = combo.slice(spot ? -3 : -4), hidden = combo.length - recent.length;
  const cross = () => Object.assign(document.createElement('i'), { textContent: '×' });
  comboLine.replaceChildren();
  if (hidden) comboLine.append(`+${hidden}`, ...(spot ? [] : [cross()]));
  recent.forEach((name, i) => {
    // Written down the way trickers do it, with how each one goes into the next.
    if (spot) comboLine.append(Object.assign(document.createElement('i'), { textContent: (ways[hidden + i] || '').toLowerCase().replace('j-', 'J-').replace('through', '') || '›' }), document.createElement('wbr'));
    else if (i) comboLine.append(cross(), document.createElement('wbr'));
    comboLine.append(Object.assign(document.createElement('span'), { textContent: name, className: i === recent.length - 1 ? 'new' : '' }));
  });
}

/** A plain bounce or a flop ends the run. */
function endCombo(title: string): void {
  const n = combo.length;
  if (title || n > 1) say(title || `${n} trick combo`, title && n > 1 ? `after a ${n} trick combo` : '', title ? 'flop' : '');
  if (n > 1 || place === 'spot') showCombo(true);
  newRun();
  sound.ended();
  tape.endRun();
}

/** Says how the release was, right at the trampoline where the eyes are. */
function callTiming(call: Timing, row: number, loaded = false): void {
  timing.textContent = { perfect: row > 1 ? `Perfect x${row}` : 'Perfect', good: 'Good', early: 'Early', late: 'Late', soft: loaded ? 'Loaded' : 'Soft' }[call];
  showTiming(call);
}
function showTiming(how: string): void {
  timing.className = how;
  timingShown = performance.now();
  void timing.offsetWidth;
  timing.classList.add('show');
}

const FOLD = { perfect: 'Perfect fold', good: 'Good fold', early: 'Folded early', ball: 'Never opened up', slap: '' };
function goIn({ dive, x }: Extract<GameEvent, { type: 'dive' }>): void {
  const { entry, force, score } = dive, slap = entry === 'slap';
  const kind = slap ? 'sheet' : entry === 'perfect' ? 'column' : 'plain';
  scene.splash(x, kind, force);
  sound.splash(kind, force);
  if (!playing) return;
  scene.feel({ perfect: 1, good: 0.6, early: 0, ball: -0.2, slap: -1 }[entry]);
  if (slap) {
    buzz(FEELS.slap());
    scene.crash(force, sim.drawJoints(), sim.vx);
    lifted = false;
    slowed = 0.3 + 0.25 * force;
    frozen = 0.1;
    keep(dive.belly ? 'Belly flop' : 'Back smack', 'dive');
    say(dive.belly ? 'Belly flop' : 'Back smack', `${score.toFixed(1)}. Fold sooner`, 'flop');
  } else {
    buzz(entry === 'perfect' ? FEELS.slit() : FEELS.plunge());
    if (entry === 'perfect') scene.bump(0.12);
    const best = Math.max(0, ...Object.values(save.dives));
    keep(dive.name, 'dive');
    const won = checkCombo(dive.name, entry === 'perfect' ? 1 : 0);
    say(dive.name, `${won || FOLD[entry]}. ${score.toFixed(1)}${!won && score > best && best ? ', your best yet' : ''}`, won ? 'line' : entry === 'perfect' ? 'stomped' : entry === 'good' ? 'clean' : 'sketchy');
    if (entry === 'perfect') sound.cheer();
    else if (entry === 'good') sound.perfect(2);
    save.dives[dive.name] = Math.max(save.dives[dive.name] ?? 0, score);
  }
  newRun();
  sound.ended();
  tape.endRun();
  showCombo(false);
  sayInto();
  store(save);
  showBest();
  showHint();
}

/** What a replay shows and sounds like. It changes nothing about the game. */
function echo(e: GameEvent, ghost: Trampoline): void {
  if (e.type === 'step' || e.type === 'off') sound.foot(e.type === 'off');
  if (e.type === 'touch' && ghost.phase === 'top') return sound.foot();
  if (e.type === 'touch') { sound.touch(Math.min(1, e.speed / 14)); scene.puff(Math.min(1, e.speed / 14), ghost.hard ? ghost.x : undefined); }
  if (e.type === 'slam') { sound.slam(e.force); scene.bump(0.1 * e.force); }
  if (e.type === 'launch' && ghost.springs) sound.launch(e.height, e.timing);
  if (e.type === 'kick') sound.kick();
  if (e.type === 'pit') { sound.foam(e.force); scene.foam(e.x, e.force); }
  if (e.type === 'timing') scene.swing(e.call, ghost.countdown, ghost.x);
  if (e.type === 'land' && e.crash) { sound.crash(e.crash.force, true); scene.crash(e.crash.force, ghost.drawJoints(), ghost.vx); }
  if (e.type === 'dive') {
    const slap = e.dive.entry === 'slap', kind = slap ? 'sheet' : e.dive.entry === 'perfect' ? 'column' : 'plain';
    scene.splash(e.x, kind, e.dive.force);
    sound.splash(kind, e.dive.force);
    if (slap) scene.crash(e.dive.force, ghost.drawJoints(), ghost.vx);
  }
}
const replay = new Replay($('#replay'), save, scene, echo, () => {
  document.body.classList.remove('watching');
  scene.high = save.cliff;
  scene.walled = save.atWall;
  makeRoom();
  scene.cut();
  easing = 0.9;
  sound.cut();
});
let easing = 0; // s until the game is back at full speed after a replay
rewatch.onclick = () => {
  input.release();
  document.body.classList.add('watching');
  replay.open(tape.clips());
};

/** How it landed, and for one that was off, which way. */
function graded({ grade, over, flips, did }: Extract<GameEvent, { type: 'land' }>): string {
  if (grade === 'stomped') return 'Stomped it';
  const way = !flips || did.to !== 'feet' ? '' : over > 0 ? 'over' : 'short';
  if (grade === 'clean') return Math.abs(over) > 24 && way ? `Clean, a touch ${way}` : 'Clean';
  return way ? (way === 'over' ? 'Saved it. Turned too far' : 'Saved it. A bit short') : 'Sketchy';
}

function handle(e: GameEvent): void {
  if (e.type === 'step') { sound.foot(); if (playing) buzz(FEELS.tap()); }
  if (e.type === 'off' && e.from === 'wall') { sound.foot(true); buzz(FEELS.link()); }
  if (e.type === 'touch' && sim.phase === 'top') sound.foot();
  else if (e.type === 'touch') {
    const strength = Math.min(1, e.speed / 14);
    sound.touch(strength);
    if (playing && !tricked) buzz(FEELS.touch(strength));
    scene.puff(strength, sim.hard ? sim.x : undefined);
    if (!sim.hard) scene.ripple(sim.x, strength, false);
  }
  if (e.type === 'launch') {
    if (sim.springs) sound.launch(e.height, e.timing);
    else sound.foot(true);
    [swelled, turns] = [false, 0];
  }
  if (e.type === 'slam' && playing) {
    sound.slam(e.force);
    if (e.force > 0.1 || !sim.hard) buzz(FEELS.slam(e.force));
    else buzz(FEELS.link());
    scene.bump(0.1 * e.force);
  }
  if (e.type === 'back') scene.rise();
  if (e.type === 'dive') goIn(e);
  if (e.type === 'kick') { sound.kick(); buzz(FEELS.kick()); }
  if (!playing) return;

  if (e.type === 'flow') {
    // How she got from one to the next, along with how well: "Perfect swingthrough".
    const fresh = performance.now() - timingShown < 400 && /perfect|good/.test(timing.className);
    const how = e.link === 'J-step' ? e.link : e.link.toLowerCase(), more = pass.link(e.link);
    way = e.link;
    timing.textContent = (fresh ? `${timing.textContent} ${how}` : e.link) + (more ? ` +${more}` : '');
    if (!fresh) showTiming('soft');
  }
  if (e.type === 'go') { // a new pass
    if (e.again) { // from the start of the floor, at once
      melt();
      scene.cut();
      tape.undo();
      use('again');
    }
    newRun();
    pass.clear();
    sound.ended();
    showCombo(false);
    showHint();
    tape.endRun();
    tape.cut(sim, false, false);
  }
  if (e.type === 'link') {
    combo.push(e.name);
    if (sim.hard) pass.add(e.name);
    sound.run = combo.length;
    sound.trick(combo.length, 0.5, 0.6);
    tape.name(e.name, 'trick', true);
    buzz(FEELS.link());
    showCombo(false);
    const won = checkCombo();
    if (sim.wall) {
      save.tricks[e.name] = (save.tricks[e.name] ?? 0) + 1;
      if (!won) say(e.name, '', 'clean');
      if (lesson?.entry.name === e.name) {
        lesson.note.textContent = ++lesson.got > 1 ? `That's it! ${lesson.got} times` : "That's it!";
        lesson.note.className = 'yes';
      }
      store(save);
    }
    if (won) say(e.name, won, 'line');
    showHint();
  }
  if (e.type === 'stick') {
    // The last trick's name is still up, so only what is under it changes.
    if (e.clean) pass.total = Math.round((pass.total * 1.1) / 5) * 5;
    if (combo.length > 1) callout.querySelector('em')!.textContent = `${e.clean ? 'Stuck it' : 'Saved it'}. ${endPoints()}`;
    if (combo.length > 1 || place === 'spot') showCombo(true);
    if (e.clean && e.moves > 2) {
      scene.feel(1);
      if (place === 'spot') scene.cheer(1);
      sound.cheer();
      buzz(FEELS.cheer());
    }
    tape.endRun();
    store(save);
    showBest();
  }
  if (e.type === 'pit') {
    const name = e.trick || 'Into the foam';
    combo.push(name);
    pass.add(name, { ...e, grade: e.feet ? 'stomped' : 'clean' }, true);
    scene.foam(e.x, e.force);
    scene.feel(1);
    scene.bump(0.12 * e.force);
    sound.foam(e.force);
    sound.cheer();
    sound.ended();
    buzz(FEELS.foam());
    keep(name, 'pit');
    const won = checkCombo();
    say(name, `${won || 'Sent it'}. ${endPoints()}`, won ? 'line' : 'stomped');
    showCombo(false);
    showCombo(true);
    if (e.trick) save.tricks[e.trick] = (save.tricks[e.trick] ?? 0) + 1;
    tape.endRun();
    checkLooks();
    store(save);
    showBest();
  }
  if (e.type === 'pick') { // chosen: a small tick, so there is no need to look
    buzz(FEELS.pick());
    sound.tap(e.early ? 1 : 0, 0.5);
    use(`pick ${e.name}`);
    if (e.early) use('early');
    showHint();
  }
  if (e.type === 'flat') {
    buzz(FEELS.pick());
    sound.tap(e.late ? 0 : 1, 0.5);
    if (!e.late) use('flat');
    flatUntil = sim.airTime + 0.7;
    flatSaid = e.late ? 'Too late to change' : `To your ${e.to === 'front' ? 'stomach' : e.to}`;
    showHint();
  }
  if (e.type === 'lowest' && e.loading) buzz(FEELS.lowest()); // a tick to feel the moment by
  if (e.type === 'timing') {
    callTiming(e.call, e.row, e.loaded);
    if (e.call === 'good') buzz(FEELS.good());
    scene.swing(e.call, sim.countdown, sim.x);
    if (e.call === 'perfect') {
      sound.perfect(e.row);
      buzz(FEELS.perfect(e.row));
      if (!sim.hard) scene.ripple(sim.x, 1, true);
      save.perfects = Math.max(save.perfects, e.row);
    }
  }

  if (e.type === 'land') {
    scene.feel({ stomped: 1, clean: 0.7, sketchy: -0.3, flop: -1 }[e.grade]);
    if (e.grade === 'flop') {
      const { hit, force } = e.crash!, inFront = hit === 'front' || (hit === 'head' && !e.did.forward);
      sound.crash(force);
      buzz(FEELS.crash(force));
      scene.crash(force, sim.drawJoints(), sim.vx);
      lifted = false;
      slowed = 0.12 + 0.42 * force;
      frozen = 0.035 + 0.075 * force;
      if (sim.hard) endPoints();
      if (place === 'spot') scene.cheer(-1);
      const name = hit === 'head' ? (inFront && force > 0.6 ? 'Scorpion' : 'Lawn dart') : { front: 'Face plant', back: 'Back slap', ball: 'Cannonball', feet: 'Cased it' }[hit];
      keep(name, 'crash');
      endCombo(name);
    } else {
      const size = e.flips + e.halfTwists / 2;
      if (e.trick) {
        combo.push(e.trick);
        ways[combo.length - 1] = way;
        if (place === 'spot' && (size > 2 || combo.length % 3 === 0) && e.grade !== 'sketchy') scene.cheer(Math.min(1, 0.3 + 0.12 * size + 0.05 * combo.length));
        sound.trick(combo.length, size, { stomped: 1, clean: 0.6, sketchy: 0.15 }[e.grade]);
        buzz(e.grade === 'stomped' ? FEELS.stomp(size) : FEELS[e.grade]());
        if (e.grade === 'stomped' && !sim.hard) scene.ripple(sim.x, 0.8, true);
        keep(e.trick, 'trick');
        save.tricks[e.trick] = (save.tricks[e.trick] ?? 0) + 1;
        const won = checkCombo(), how = graded(e);
        const plus = sim.hard ? `. +${pass.add(e.trick, e)}` : '';
        say(e.trick, `${won || how}${plus}`, won ? 'line' : e.grade);
        showCombo(false);
        if (!sim.hard) save.streak = Math.max(save.streak, combo.length);
        if (!sim.hard && combo.length > 1 && combo.length > save.combo.length) save.combo = combo.slice();
      } else if (!sim.hard && sim.springs) endCombo(''); // a run up the wall and back keeps it going
      if (!sim.hard && !sim.wall && e.height > save.best) save.best = Math.round(e.height * 10) / 10;
    }
    checkLooks();
    review(e);
    if (!sim.hard && !sim.wall && !save.toldPractice && !news && !lesson && save.lessons >= LESSONS.length && e.grade !== 'flop') {
      save.toldPractice = true;
      tell('Want a new trick? Open it in the book and tap Practise this');
    }
    if (hint.classList.contains('line')) askSeen++;
    showHint();
    showBest();
    store(save);
  }
  const ended = e.type === 'pit' || e.type === 'stick' || (sim.hard && e.type === 'land' && e.grade === 'flop');
  if (sim.hard && runLessons()[taught()]?.done(e)) {
    learn();
    runTips().done();
    store(save);
    makeRoom();
    showHint();
  } else if (ended) {
    if (taught() >= GUIDED && runLessons()[taught()] && runTips().went(taught())) learn();
    showHint();
  }
  if (sim.wall) {
    if (CLIMB[save.wallLessons]?.done(e)) {
      save.wallLessons++;
      wallTips.done();
      store(save);
      showHint();
    } else if (e.type === 'land' && !lesson) {
      if (CLIMB[save.wallLessons] && wallTips.went(save.wallLessons)) save.wallLessons++;
      showHint();
    }
  } else if (!sim.hard && LESSONS[save.lessons]?.done(e)) {
    save.lessons++;
    tips.done();
    store(save);
    makeRoom();
    if (save.lessons === FIRST && !save.cliff) tell('Your first flip! Swipe left for a backflip, and try one of your own');
    showHint();
  } else if (!sim.hard && e.type === 'land' && !lesson && !sim.diving) {
    if (tips.went(save.lessons)) {
      skipTip();
      store(save);
      makeRoom();
    }
    showHint();
  }
}

/** The pass is over: what it came to, and whether that beats the best. */
function endPoints(): string {
  const was = save.spot ? save.spotBest : save.passBest, best = pass.total > was, first = !was;
  if (best && save.spot) [save.spotBest, save.spotRun] = [pass.total, combo.slice()];
  else if (best) [save.passBest, save.pass] = [pass.total, combo.slice()];
  return `${points(pass.total)} points${best && !first ? ', your best yet' : ''}`;
}

input.twoHands = () => save.twoHands;
input.flying = () => sim.phase === 'air' && !sim.nearBed;
input.onSecond = () => { save.twoHands = true; };
input.onFirstTouch = () => {
  sound.unlock();
  if (playing) return;
  playing = true;
  document.body.classList.add('playing');
  if (onFoot(place)) showPass();
  makeRoom();
  showRewatch();
  showHint();
};

$('#open-book').onclick = () => {
  const key = save.unseen[save.unseen.length - 1];
  book.openAt(isNews && key ? { key } : 'tricks');
  isNews = false;
};
for (const to of ['wall', 'floor', 'spot', 'cliff'] as const) $(`#open-${to}`).onclick = () => {
  input.onFirstTouch();
  setPlace(save, placeOf(save) === to ? 'bed' : to);
  practise(null);
  store(save);
  applySettings();
  showHint();
};
jump.onclick = () => {
  sim.armed = !sim.armed;
};
$('#open-settings').onclick = () => settings.open();
window.flipBack = () => {
  if (replay.isOpen) {
    replay.close();
    return true;
  }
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
  sound.pause(paused);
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
// Every button and switch clicks the same way, in one place. A sheet slides like paper instead.
let sheet = false;
document.addEventListener('click', (e) => {
  const on = (e.target as Element).closest<HTMLElement>('button, input[type=checkbox], [role=switch]');
  if (!on) return;
  sound.unlock();
  buzz(FEELS.tap());
  if (panelOpen() !== sheet) sound.paper((sheet = !sheet));
  else sound.tap(on.getAttribute('aria-pressed') === 'true' || (on as HTMLInputElement).checked ? 1 : 0);
});
document.addEventListener('input', (e) => {
  const r = e.target as HTMLInputElement;
  if (r.type !== 'range' || replay.isOpen) return;
  sound.tick(0.8 + (0.5 * (+r.value - +r.min)) / (+r.max - +r.min));
});
document.addEventListener('visibilitychange', () => window.flipPause!(document.hidden));
addEventListener('resize', () => scene.resize());
addEventListener('contextmenu', (e) => e.preventDefault());

const version = appVersion();
if (version && save.lastVersion && save.lastVersion !== version) say(`Now on ${version}`, 'Update installed');
if (version && save.lastVersion !== version) {
  save.lastVersion = version;
  store(save);
}
if (bridge() && save.autoCheck && Date.now() - save.lastCheck > 864e5) bridge()!.checkForUpdate();

scene.high = save.cliff;
scene.walled = save.atWall;
showBest();
dressUp();
if (save.unseen.length) $('#book-dot').hidden = false;
showHint();
applySettings();
checkLooks();

const LEARNED = 6; // times something is spelled out before it is taken as known
const knows = (what: string) => (save.used[what] ?? 0) >= LEARNED;
const use = (what: string) => { save.used[what] = (save.used[what] ?? 0) + 1; };
const WAYS = ['tuck', 'twist', 'pike', 'tight'] as const;

let spotWas = '', wayWas = '';
/** Marks the thumb's middle, the place to slide back to for a tuck, and what each way from it does. */
function showSpot(): void {
  const from = save.guides ? input.origin : null, t = from && sim.thumb;
  const now = t ? t.now : '';
  if (now && now !== wayWas) use(now); // only what is really done counts as learned
  wayWas = now;
  // Once every way is known the ring stays out of it, but for the way back to a tuck.
  const quiet = knows('tuck') && knows('twist') && knows('pike') && now !== 'twist' && now !== 'pike' && now !== 'low';
  const kind = !t || quiet ? '' : (now || 'still') + (t.spent ? ' spent' : '');
  if (t) spot.style.transform = `translate(${from!.x + t.x}px, ${from!.y + t.y}px)`;
  if (kind === spotWas) return;
  spotWas = kind;
  spot.className = kind && `show ${kind} ${WAYS.filter(knows).map((w) => `knows-${w}`).join(' ')}`;
}

let fanWas = '';
/** Which way throws what, while a thumb is choosing on the way down. Each name goes once it has been picked a few times. */
function showFan(): void {
  const all = save.guides && input.origin ? sim.choices : null, from = input.origin;
  // The trick being practised, and otherwise only what the lessons have got to.
  const entry = lesson?.entry, t = entry && !isClimb(entry) ? entry.t : null, wanted = t && t.quarters > 1 ? THROWS[t.style ?? 'plain'][t.forward ? 1 : 0] : '';
  const known = (name: string) => (save.used[`pick ${name}`] ?? 0) >= 4;
  const upTo = save.atWall ? [0, 0, 0] : save.spot ? [1, 2, 1] : save.floor ? [4, 2, 4] : [CORKS + 1, 1, CORKS], far = onFoot(place) ? taught() : save.lessons;
  const names = !all ? [] : all.names.map((name, i) => (entry && isClimb(entry) ? true : lesson ? name === wanted : far >= upTo[i % 3] && (!known(name) || i === all.now && !all.names.every(known))) ? name : '');
  const state = names.some(Boolean) ? `${names}|${all!.now}` : '';
  if (state === fanWas) return;
  if (state && !fanWas) fan.style.transform = `translate(${Math.max(142, Math.min(innerWidth - 142, from!.x))}px, ${Math.max(300, from!.y)}px)`;
  fanWas = state;
  fan.className = state && `show ${all!.now >= 0 ? 'chosen' : ''}`;
  if (state) names.forEach((name, i) => {
    const b = fan.children[(i % 3) * 2 + (i > 2 ? 1 : 0)];
    const arrow = Object.assign(document.createElement('i'), { textContent: '→' }); // turned to point the way, as some fonts mix up the slanted ones
    arrow.style.rotate = `${save.atWall && name === 'Up on top' ? -90 : i > 2 ? (i - 4) * 42 : 180 - (i - 1) * 42}deg`;
    b.replaceChildren(...(i > 2 ? [name, arrow] : [arrow, name]));
    b.className = `${name ? '' : 'off'} ${i === all!.now ? 'on' : ''}`;
  });
}

let flatSaid = '', flatUntil = 0; // what was asked for in the air, and until when that is up
let naming = ''; // + or - by whether it is shown, then the move
let hintAt = innerHeight, hintSaid = '';
/** Where the hint box begins, or the foot of the screen without one. Measured only when it changes, as measuring is slow. */
function hintTop(): number {
  const said = hint.hidden ? '' : `${hint.textContent}${innerHeight}`;
  if (said !== hintSaid) [hintSaid, hintAt] = [said, said && hint.textContent ? hint.offsetTop : innerHeight - 16];
  return hintAt;
}
let threwWas = '', threwAt = 0, padWas = '';
/** Says what each swipe was taken as, marks where the other thumb goes, and keeps the steps in time. */
function showMoves(): void {
  const { phase } = sim, now = performance.now();
  showSpot();
  showFan();
  if (lesson) { lesson.guide.follow(sim); lesson.row.show(isClimb(lesson.entry) ? 1 : phase === 'air' && lesson.guide.now > 1 ? sim.faced : sim.faces); }
  // A swipe can still change its mind until just after take-off.
  if (phase !== 'air' || sim.airTime > flatUntil) flatSaid = '';
  const said = !save.guides || phase === 'flop' ? '' : flatSaid ? flatSaid : phase === 'wall' ? sim.thrown : phase === 'top' && !sim.thrown && save.wallLessons !== 2 ? 'Touch to drop in' : save.floor && phase !== 'bed' && floor.sending ? 'Send it!' : sim.closeCount >= 1 ? 'Hold!' : sim.next && !input.state.down ? `Next: ${sim.next}` : sim.waiting ? 'Low. Now across' : phase === 'air' && sim.airTime < 0.3 ? sim.thrown || (sim.diving ? 'Classic' : '') : phase === 'air' && sim.kicked && sim.kickedFor < 0.5 ? 'Kick' : '';
  // A move is named the first few times, and again whenever it is a new one.
  if (!said) naming = '';
  else if (said !== naming.slice(1)) {
    naming = (knows(said) && said !== 'Hold!' && said !== flatSaid && !said.startsWith('Next') ? '-' : '+') + said;
    use(said);
  }
  const word = naming[0] === '+' ? said : '';
  if (word && word !== threwWas) {
    threw.textContent = word;
    threw.classList.add('show');
    threwAt = now;
  }
  if (threwWas && !word) threwAt = Math.max(threwAt, now);
  threwWas = word;
  if (phase === 'water' || (!word && now - threwAt > 500)) threw.classList.remove('show');
  threw.classList.toggle('crowded', sim.hard && now - timingShown < 750 && hintTop() - scene.bedOnScreen() < 156); // no room for both under the bar
  if (word || now - threwAt < 700) threw.style.top = sim.diving ? '66%' : `${Math.min(scene.bedOnScreen() + (sim.hard ? 112 : 84), hintTop() - 44)}px`;

  // The other thumb's place is only marked while practising a trick that needs it.
  const wanted = !!lesson && twoThumbs(lesson.entry);
  let place = !wanted ? '' : phase === 'air' && !sim.nearBed && !(input.state.down && sim.airTime < 0.1) ? 'Kick' : phase === 'flop' ? '' : 'Side flip';
  if (lesson && place && !DEMOS[lesson.entry.name][place === 'Kick' ? 'taps' : 'second']) place = '';
  const state = `${place}${input.otherSide}${input.state.second}`;
  if (state === padWas) return;
  padWas = state;
  pad.className = `${place ? 'show' : ''} ${input.otherSide > 0 ? 'right' : 'left'} ${input.state.second ? 'on' : ''}`;
  if (place) pad.innerHTML = place === 'Kick' ? '<b>Tap</b>kick' : '<b>Hold</b>side flip';
}

let tricked = false; // this landing is a trick's
let swelled = false, turns = 0, halved = 0, rising = false;
/** What can be heard and felt coming: the moment to let go, each time round, and the launch pad. */
function anticipate(): void {
  const { countdown } = sim, left = (1 - countdown) * COUNT;
  if (!swelled && countdown > 0 && left < 0.5 && input.state.down) {
    swelled = true;
    sound.swell(left);
  }
  const round = sim.phase === 'air' ? Math.floor(sim.turned360 + 0.04) : 0;
  if (round > turns) buzz(FEELS.turn(round));
  turns = round;
  const halves = sim.thumb?.now === 'twist' ? sim.twistSoon : 0;
  if (halves > halved && halves > 1) buzz(FEELS.half());
  halved = halves;
  const now = sim === floor && floor.sending;
  if (now && !rising) {
    sound.send(left + 0.2);
    buzz(FEELS.send());
  }
  rising = now;
}

let counted = 0, tickedAt = 0;
/** Points run up to what they come to, ticking as they go. */
function count(total: number, now: number): number {
  if (total <= counted) return (counted = total);
  counted = Math.min(total, counted + Math.max(5, Math.ceil(((total - counted) * 0.14) / 5) * 5));
  if (now - tickedAt > 75) {
    tickedAt = now;
    sound.tick(0.9 + (0.2 * counted) / total);
  }
  return counted;
}

let lifted = false, frozen = 0, slowed = 0; // s left of a crash's stop and slow motion
let last = performance.now();
let owed = 0;
let touchedAt = last;
let shown = '', shownAt = 0;
function frame(now: number): void {
  if (panelOpen() || hidden) { // nothing is drawn behind a sheet, so only look now and then whether it has gone
    last = now;
    setTimeout(() => requestAnimationFrame(frame), 60);
    return;
  }
  requestAnimationFrame(frame);
  // Drawing is what warms a phone. 60 frames a second is plenty for most, and 30 when nobody is playing.
  if (input.state.down || replay.isOpen) touchedAt = now;
  const gap = now - touchedAt > (playing ? 15000 : 6000) ? 30 : save.smooth ? 0 : 10.5;
  if (now - last < gap) return;
  // The first frame can be stamped slightly before `last` was read, so never go backwards.
  const real = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  if (replay.isOpen) {
    replay.frame(real);
    if (replay.isOpen) sound.follow(replay.sim, scene.high ? 'cliff' : replay.sim.hard ? 'floor' : 'bed', replay.passed, replay.rate, true);
    return;
  }
  if (onFoot(place) && playing) {
    const on = sim as Floor;
    if (school.watching && (input.state.down || school.shown)) endPass();
    else if (!school.watching) {
      school.guide(on, taught(), input.state.down, real);
      if (on.phase === 'stand' && on.at > 16 && on.at < 17) showPass(); // still not sure what to do
    }
  }
  if (playing && !onFoot(place)) school.bounce(sim, beginning() ? save.lessons : FIRST, input.state.down, real);
  showCue();
  // A crash stops for a blink, then plays slowly and picks up speed. A tap skips it.
  let passed = real;
  if (frozen > 0) {
    frozen -= real;
    passed = 0;
  } else if (slowed > 0) {
    lifted ||= !input.state.down; // a thumb still down from the trick doesn't count
    slowed = (lifted && input.state.down) || !sim.ragdoll ? 0 : slowed - real;
    passed = real * (slowed > 0.15 ? 0.28 : 1 - 4.8 * Math.max(0, slowed));
  }
  if (playing) passed *= school.pace;
  if (easing > 0) {
    easing -= real;
    passed *= Math.min(1, 1.15 - easing);
  }
  owed += passed;
  while (owed >= STEP) {
    owed -= STEP;
    if (school.watching) {
      sim.step(school.told(sim as Floor));
      scene.trace(sim);
      for (const e of sim.events.splice(0)) echo(e, sim);
      continue;
    }
    const told = input.next();
    tape.note(sim, told, save.cliff);
    sim.step(told);
    scene.trace(sim);
    let down = false;
    const events = sim.events.splice(0);
    tricked = events.some((e) => e.type === 'land' && !!e.trick);
    for (const e of events) {
      handle(e);
      down ||= e.type === 'touch';
    }
    if (down && !sim.ragdoll) tape.cut(sim, save.cliff);
  }
  sound.follow(sim, onFoot(place) ? 'floor' : save.cliff ? 'cliff' : 'bed', passed, real ? passed / real : 1);
  if (playing && !school.watching) anticipate();
  if (import.meta.env.PROD && sim.phase === 'bed') scene.pace(real);
  scene.weather.on = save.weather;
  scene.draw(sim, passed, { glow: save.glow, calm: save.calm, title: !playing }, owed / STEP);
  if (now - timingShown < 1200) timing.style.top = `${Math.min(scene.bedOnScreen() + (sim.hard ? 62 : 50), innerHeight - 90)}px`;
  if (playing) { if (!school.watching) showMoves(); showJump(); }
  const text = onFoot(place) ? points(count(pass.total, now)) : sim.height.toFixed(1);
  if (text !== shown && (now - shownAt > 90 || onFoot(place))) { // no eye reads it faster, and each change costs the phone
    heightNow.textContent = shown = text;
    shownAt = now;
  }
}
requestAnimationFrame(frame);

// Lets automated checks read the running game during development only.
if (import.meta.env.DEV) Object.assign(window, { __flip: { sound, tape, replay, get sim() { return sim; }, scene, save, input } });
