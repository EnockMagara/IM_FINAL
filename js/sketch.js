/*
 * sketch.js — Flame Keeper (Game)
 *
 * HOW TO PLAY:
 *   Turn the potentiometer into the moving sweet spot to heal the flame.
 *   Hold the button when wind gusts hit to block damage.
 *   Survive as long as possible.
 *
 * SERIAL (from Arduino):
 *   PRESS / RELEASE — button state
 *   POT:value       — potentiometer 0-1023
 */

// ─── Game state ───────────────────────────────────────────
let gameState   = 'start'; // 'start' | 'playing' | 'gameover'
let flameHP     = 100;
let score       = 0;
let scoreTimer  = 0;
let bestScore   = 0;
let damageFlash = 0;   // 0-1 red vignette
let shieldPulse = 0;
let gameOverFrame = 0; // frameCount when game ended

// ─── Input ────────────────────────────────────────────────
let potValue    = 512;
let shielding   = false;

// ─── Sweet spot ───────────────────────────────────────────
let sweetCenter    = 512;
let sweetWidth     = 120;
let sweetMoveTimer = 0;
let sweetTarget    = 512;

// ─── Wind gust ────────────────────────────────────────────
let gustActive    = false;
let gustTimer     = 0;
let gustInterval  = 180;
let gustDuration  = 90;
let gustCountdown = 180;
let windLines     = [];

// ─── Flame visuals ────────────────────────────────────────
let flickerX = 0;
let flickerY = 0;

// ─── Audio ────────────────────────────────────────────────
let ambientOsc   = null;
let gustOsc      = null;
let audioStarted = false;

// ─── Serial ───────────────────────────────────────────────
let port;
let reader;

// ==========================================================
function setup() {
  createCanvas(420, 560);
  colorMode(HSB, 360, 100, 100, 255);
  noStroke();
  bestScore = parseInt(localStorage.getItem('flamekeeper_best') || '0');
  textFont('Cinzel, Georgia, serif');
}

function resetGame() {
  flameHP        = 100;
  score          = 0;
  scoreTimer     = 0;
  gustActive     = false;
  gustCountdown  = 180;
  gustInterval   = 180;
  gustTimer      = 0;
  windLines      = [];
  sweetCenter    = 512;
  sweetTarget    = random(100, 900);
  sweetMoveTimer = 0;
  damageFlash    = 0;
  shieldPulse    = 0;
  gameState      = 'playing';
}

// ==========================================================
function draw() {
  background(0, 0, 5);
  if (gameState === 'start') {
    drawStartScreen();
  } else if (gameState === 'playing') {
    updateGame();
    drawGlow();
    drawCandle();
    drawFlame();
    drawWindLines();
    if (shielding) drawShield();
    drawHUD();
    drawDamageVignette();
  } else if (gameState === 'gameover') {
    drawGlow();
    drawCandle();
    drawGameOver();
  }
}

// ==========================================================
function updateGame() {
  scoreTimer++;
  if (scoreTimer >= 60) { score++; scoreTimer = 0; }

  let t = frameCount * 0.05;
  flickerX = map(noise(t),       0, 1, -5, 5);
  flickerY = map(noise(t + 100), 0, 1, -7, 3);

  sweetMoveTimer++;
  if (sweetMoveTimer > 240) {
    sweetTarget    = random(80, 940);
    sweetMoveTimer = 0;
  }
  sweetCenter = lerp(sweetCenter, sweetTarget, 0.012);

  let inSweet = abs(potValue - sweetCenter) < sweetWidth / 2;
  if (inSweet) {
    flameHP = min(100, flameHP + 0.4);
    damageFlash = max(0, damageFlash - 0.05);
  } else {
    flameHP = max(0, flameHP - 0.15);
    if (flameHP < 35) damageFlash = min(1, damageFlash + 0.006);
  }

  if (!gustActive) {
    gustCountdown--;
    if (gustCountdown <= 0) startGust();
  } else {
    gustTimer--;
    if (frameCount % 4 === 0) {
      windLines.push({
        x: -20,
        y: random(height * 0.3, height * 0.75),
        speed: random(8, 16),
        len: random(30, 80),
        alpha: random(120, 200)
      });
    }
    if (!shielding) {
      flameHP = max(0, flameHP - 0.8);
      damageFlash = min(1, damageFlash + 0.04);
    } else {
      damageFlash = max(0, damageFlash - 0.06);
      shieldPulse = (shieldPulse + 1) % 360;
    }
    if (gustTimer <= 0) {
      gustActive    = false;
      gustCountdown = int(random(120, 240));
      gustInterval  = max(80, gustInterval - 5);
      if (gustOsc) gustOsc.amp(0, 0.3);
    }
  }

  for (let i = windLines.length - 1; i >= 0; i--) {
    windLines[i].x += windLines[i].speed;
    if (windLines[i].x > width + 100) windLines.splice(i, 1);
  }

  if (flameHP <= 0) {
    flameHP   = 0;
    gameState = 'gameover';
    gameOverFrame = frameCount;
    if (score > bestScore) {
      bestScore = score;
      localStorage.setItem('flamekeeper_best', bestScore);
    }
    if (ambientOsc) ambientOsc.amp(0, 0.5);
    if (gustOsc)    gustOsc.amp(0, 0.3);
  }

  if (ambientOsc) {
    let vol = map(flameHP, 0, 100, 0, 0.25);
    ambientOsc.amp(vol, 0.1);
  }
}

function startGust() {
  gustActive = true;
  gustTimer  = gustDuration;
  windLines  = [];
  if (gustOsc) gustOsc.amp(0.2, 0.2);
}

// ==========================================================
function drawCandle() {
  let cx = width / 2;
  let cy = height - 55;
  // main body
  fill(40, 10, 92, 255);
  rectMode(CENTER);
  rect(cx, cy + 55, 60, 140, 8);
  // subtle highlight stripe
  fill(0, 0, 100, 16);
  rect(cx - 10, cy + 20, 8, 90, 4);
  // wick
  stroke(30, 20, 30);
  strokeWeight(2);
  line(cx, cy - 8, cx, cy + 8);
  noStroke();
}

function drawFlame() {
  if (flameHP <= 0) return;
  let cx = width / 2 + flickerX;
  let cy = height - 210 + flickerY;
  let a  = map(flameHP, 0, 100, 0, 255);
  let sz = map(noise(frameCount * 0.04), 0, 1, 36, 52);
  fill(28, 90, 100, a * 0.7);
  ellipse(cx, cy, sz * 0.7, sz * 1.5);
  fill(50, 70, 100, a);
  ellipse(cx, cy + 5, sz * 0.4, sz * 0.9);
  fill(55, 20, 100, a);
  ellipse(cx, cy + 9, sz * 0.18, sz * 0.4);
}

function drawGlow() {
  if (flameHP <= 0) return;
  let cx   = width / 2;
  let cy   = height - 210;
  let maxR = map(flameHP, 0, 100, 0, 180);
  for (let r = maxR; r > 0; r -= 10) {
    let a = map(r, 0, maxR, 35, 0);
    fill(35, 80, 100, a);
    ellipse(cx, cy, r * 1.4, r);
  }
}

function drawShield() {
  let cx = width / 2;
  let cy = height - 210;
  let t  = frameCount * 0.08;
  noFill();
  for (let i = 0; i < 3; i++) {
    let r = 55 + i * 14 + sin(t + i * 1.2) * 4;
    let a = map(i, 0, 2, 200, 55);
    stroke(200, 60, 100, a);
    strokeWeight(1.5);
    ellipse(cx, cy, r * 1.5, r * 2);
  }
  // inner ambient fill
  noStroke();
  fill(200, 50, 100, 14);
  ellipse(cx, cy, 90, 115);
}

function drawWindLines() {
  for (let w of windLines) {
    stroke(200, 30, 90, w.alpha);
    strokeWeight(1.5);
    line(w.x, w.y, w.x + w.len, w.y + random(-2, 2));
    noStroke();
  }
}

// ==========================================================
// START SCREEN
// ==========================================================
function drawStartScreen() {
  let cx = width / 2;
  let cy = height - 210;
  let t  = frameCount * 0.03;
  let fx = map(noise(t), 0, 1, -4, 4);
  let fy = map(noise(t + 100), 0, 1, -5, 2);

  // ambient glow
  for (let r = 120; r > 0; r -= 10) {
    let a = map(r, 0, 120, 12 + sin(frameCount * 0.04) * 5, 0);
    fill(35, 80, 100, a);
    ellipse(cx, cy, r * 1.4, r);
  }
  // candle body
  fill(40, 10, 92, 255);
  rectMode(CENTER);
  rect(cx, height - 10, 60, 140, 8);
  fill(0, 0, 100, 14);
  rect(cx - 10, cy + 42 + 8, 8, 90, 4);
  stroke(30, 20, 30);
  strokeWeight(2);
  line(cx, cy + 40, cx, cy + 56);
  noStroke();
  // flame
  let sz = map(noise(frameCount * 0.04), 0, 1, 34, 48);
  let fa = 220 + sin(frameCount * 0.05) * 20;
  fill(28, 90, 100, fa * 0.7);
  ellipse(cx + fx, cy + fy, sz * 0.7, sz * 1.5);
  fill(50, 70, 100, fa);
  ellipse(cx + fx, cy + fy + 5, sz * 0.4, sz * 0.9);
  fill(55, 20, 100, fa);
  ellipse(cx + fx, cy + fy + 9, sz * 0.18, sz * 0.4);

  // title
  textFont('Cinzel Decorative, Cinzel, Georgia, serif');
  textAlign(CENTER);
  textStyle(BOLD);
  textSize(44);
  fill(38, 85, 100);
  text('FLAME', cx, 100);
  fill(0, 0, 96);
  text('KEEPER', cx, 138);
  textFont('Cinzel, Georgia, serif');
  textStyle(NORMAL);
  textSize(13);
  fill(0, 0, 44);
  text('Keep the flame alive as long as you can', cx, 160);

  // control cards
  drawControlCard(cx - 95, 245, '⟳', 'Potentiometer', 'Move into the\ngreen sweet spot');
  drawControlCard(cx + 95, 245, '◉', 'Button', 'Hold during\nwind gusts');

  // CTA
  let pulse = map(sin(frameCount * 0.07), -1, 1, 170, 255);
  fill(38, 88, 100, pulse);
  textFont('Cinzel, Georgia, serif');
  textSize(13);
  textStyle(BOLD);
  text('PRESS BUTTON TO BEGIN', cx, 360);
  textStyle(NORMAL);
  fill(0, 0, 35);
  textSize(11);
  text('connect arduino first', cx, 380);

  // best score badge
  if (bestScore > 0) {
    fill(0, 0, 0, 110);
    noStroke();
    rectMode(CENTER);
    rect(cx, 390, 170, 34, 17);
    stroke(0, 0, 100, 14);
    strokeWeight(1);
    noFill();
    rect(cx, 390, 170, 34, 17);
    noStroke();
    fill(45, 90, 100, 210);
    textSize(11);
    textStyle(BOLD);
    text('BEST  ' + bestScore + 's', cx, 395);
    textStyle(NORMAL);
  }
}

function drawControlCard(cx, cy, icon, label, desc) {
  fill(0, 0, 100, 9);
  noStroke();
  rectMode(CENTER);
  rect(cx, cy, 134, 116, 18);
  stroke(0, 0, 100, 16);
  strokeWeight(1);
  noFill();
  rect(cx, cy, 134, 116, 18);
  noStroke();
  textFont('Cinzel, Georgia, serif');
  fill(38, 82, 100, 220);
  textSize(26);
  textAlign(CENTER);
  text(icon, cx, cy - 24);
  fill(0, 0, 88);
  textSize(13);
  textStyle(BOLD);
  text(label, cx, cy + 4);
  textStyle(NORMAL);
  fill(0, 0, 50);
  textSize(11);
  textLeading(17);
  text(desc, cx, cy + 28);
}

// ==========================================================
// HUD
// ==========================================================
function drawHUD() {
  // frosted top panel
  fill(0, 0, 0, 150);
  noStroke();
  rectMode(CORNER);
  rect(0, 0, width, 94, 0, 0, 18, 18);
  stroke(0, 0, 100, 10);
  strokeWeight(1);
  line(0, 94, width, 94);
  noStroke();
  textFont('Cinzel, Georgia, serif');

  drawHPBar();
  drawPotBar();
  drawScoreHUD();
  drawStatusPill();
}

function drawHPBar() {
  let bx = 18, by = 18, bw = 238, bh = 16;
  rectMode(CORNER);
  // track
  fill(0, 0, 100, 9);
  rect(bx, by, bw, bh, bh / 2);
  // fill
  let hue = map(flameHP, 0, 100, 0, 40);
  let hp  = flameHP / 100;
  let fa  = (flameHP < 25 && frameCount % 40 < 20) ? 150 : 230;
  if (hp > 0.01) {
    fill(hue, 88, 100, fa);
    rect(bx, by, bw * hp, bh, bh / 2);
    // shine strip
    fill(0, 0, 100, 28);
    rect(bx + 2, by + 2, max(0, bw * hp - 4), 4, 4);
  }
  // label left
  fill(0, 0, 60);
  textSize(11);
  textAlign(LEFT);
  textStyle(BOLD);
  text('FLAME VITALITY', bx + 2, by - 4);
  textStyle(NORMAL);
  // value right
  fill(0, 0, 82);
  textSize(11);
  textAlign(RIGHT);
  text(int(flameHP) + '%', bx + bw, by - 4);
}

function drawPotBar() {
  let bx = 18, by = 56, bw = width - 36, bh = 12;
  rectMode(CORNER);
  // track
  fill(0, 0, 100, 7);
  rect(bx, by, bw, bh, bh / 2);
  // sweet zone
  let zx = map(sweetCenter - sweetWidth / 2, 0, 1023, bx, bx + bw);
  let zw = map(sweetWidth, 0, 1023, 0, bw);
  let zonePulse = map(sin(frameCount * 0.1), -1, 1, 55, 105);
  fill(135, 78, 85, zonePulse);
  rect(zx, by, zw, bh, bh / 2);
  // cursor
  let cx = map(potValue, 0, 1023, bx, bx + bw);
  let inZone = abs(potValue - sweetCenter) < sweetWidth / 2;
  // trail glow
  fill(inZone ? 135 : 28, 70, 90, 32);
  ellipse(cx, by + bh / 2, 22, 22);
  // dot
  fill(inZone ? 135 : 22, 85, 100, 240);
  ellipse(cx, by + bh / 2, 14, 14);
  // inner shine
  fill(0, 0, 100, 55);
  ellipse(cx - 2, by + bh / 2 - 2, 5, 5);
  // labels
  fill(0, 0, 52);
  textSize(11);
  textAlign(LEFT);
  textStyle(BOLD);
  text('SWEET SPOT', bx + 2, by - 4);
  textStyle(NORMAL);
  fill(0, 0, 40);
  textSize(11);
  textAlign(RIGHT);
  text('Turn the knob into the green zone', bx + bw, by - 4);
}

function drawScoreHUD() {
  fill(0, 0, 35);
  textSize(11);
  textAlign(RIGHT);
  textStyle(BOLD);
  text('TIME', width - 18, 26);
  textStyle(NORMAL);
  fill(0, 0, 82);
  textSize(18);
  textStyle(BOLD);
  text(score + 's', width - 18, 48);
  textStyle(NORMAL);
}

function drawStatusPill() {
  let msg, h, s;
  if (shielding && gustActive) {
    msg = 'SHIELDED'; h = 200; s = 65;
  } else if (gustActive) {
    msg = 'WIND GUST  —  HOLD BUTTON'; h = 0; s = 88;
  } else {
    return;
  }
  let pillCX = width / 2;
  let pillCY = 110;
  let pillW  = 200;
  let pa = map(sin(frameCount * 0.12), -1, 1, 150, 215);
  fill(h, s, 14, pa);
  noStroke();
  rectMode(CENTER);
  rect(pillCX, pillCY, pillW, 22, 11);
  stroke(h, s, 100, map(sin(frameCount * 0.12), -1, 1, 70, 150));
  strokeWeight(1);
  noFill();
  rect(pillCX, pillCY, pillW, 22, 11);
  noStroke();
  fill(h, s * 0.35, 100, 240);
  textAlign(CENTER);
  textSize(10);
  textStyle(BOLD);
  text(msg, pillCX, pillCY + 4);
  textStyle(NORMAL);
}

function drawDamageVignette() {
  if (damageFlash <= 0.02) return;
  noFill();
  for (let i = 0; i < 5; i++) {
    let t = i / 5;
    let a = map(t, 0, 1, damageFlash * 90, 0);
    stroke(0, 88, 90, a);
    strokeWeight(14);
    rectMode(CORNER);
    rect(i * 6, i * 6, width - i * 12, height - i * 12, 6);
  }
  noStroke();
  damageFlash = max(0, damageFlash - 0.018);
}

// ==========================================================
// GAME OVER
// ==========================================================
function drawGameOver() {
  let elapsed = min(frameCount - gameOverFrame, 70);
  let t = elapsed / 70.0;
  textFont('Cinzel, Georgia, serif');

  // scrim
  fill(0, 0, 0, map(t, 0, 0.4, 0, 215));
  noStroke();
  rectMode(CORNER);
  rect(0, 0, width, height);

  // card
  let cardW = 320, cardH = 250;
  let cardX = width / 2, cardY = height / 2 + 10;
  fill(0, 0, 7, map(t, 0, 0.3, 0, 235));
  rectMode(CENTER);
  rect(cardX, cardY, cardW, cardH, 26);
  stroke(0, 0, 100, map(t, 0, 0.3, 0, 16));
  strokeWeight(1);
  noFill();
  rect(cardX, cardY, cardW, cardH, 26);
  noStroke();

  if (t < 0.25) return;

  // "Flame Out"
  let titleA = map(t, 0.25, 0.55, 0, 255);
  fill(35, 90, 100, titleA);
  textAlign(CENTER);
  textFont('Cinzel Decorative, Cinzel, Georgia, serif');
  textStyle(BOLD);
  textSize(44);
  text('FLAME OUT', cardX, cardY - 68);
  textFont('Cinzel, Georgia, serif');
  textStyle(NORMAL);

  // score number
  let scoreA = map(t, 0.45, 0.75, 0, 240);
  fill(0, 0, 90, scoreA);
  textStyle(BOLD);
  textSize(62);
  text(score, cardX, cardY - 4);
  textStyle(NORMAL);
  fill(0, 0, 40, scoreA);
  textSize(11);
  text('SECONDS SURVIVED', cardX, cardY + 22);

  // best score
  let bestA = map(t, 0.65, 0.9, 0, 210);
  if (score >= bestScore && score > 0) {
    fill(45, 90, 100, bestA);
    textStyle(BOLD);
    textSize(12);
    text('✦  NEW BEST  ✦', cardX, cardY + 58);
    textStyle(NORMAL);
  } else if (bestScore > 0) {
    fill(0, 0, 38, bestA);
    textSize(10);
    text('Best: ' + bestScore + 's', cardX, cardY + 58);
  }

  // replay hint
  let hintA = map(sin(frameCount * 0.07), -1, 1, 70, 180) * map(t, 0.85, 1, 0, 1);
  fill(0, 0, 48, hintA);
  textSize(11);
  text('Press button or click to play again', cardX, cardY + 96);

  // ember
  fill(30, 90, 100, map(sin(frameCount * 0.05), -1, 1, 50, 170));
  ellipse(
    width / 2 + map(noise(frameCount * 0.02), 0, 1, -30, 30),
    height - 80 + map(noise(frameCount * 0.02 + 5), 0, 1, -10, 10),
    7, 7
  );
}

// ==========================================================
async function mousePressed() {
  // Clicks only unlock Web Audio — game control is physical button only
  if (!audioStarted) {
    await userStartAudio();
    ambientOsc = new p5.Oscillator('sine');
    ambientOsc.freq(220);
    ambientOsc.amp(0);
    ambientOsc.start();
    gustOsc = new p5.Oscillator('sawtooth');
    gustOsc.freq(80);
    gustOsc.amp(0);
    gustOsc.start();
    audioStarted = true;
  }
}

// ─── Serial handlers ──────────────────────────────────────
function onPress() {
  if (gameState === 'start')    { resetGame(); return; }
  if (gameState === 'gameover') { resetGame(); return; }
  shielding = true;
}
function onRelease() { shielding = false; }
function onPot(val)  { potValue = val; }

// ==========================================================
async function connectSerial() {
  try {
    port = await navigator.serial.requestPort();
    await port.open({ baudRate: 9600 });
    const btn = document.getElementById('serial-btn');
    btn.textContent = '● Arduino Connected';
    btn.classList.add('connected');
    readSerial();
  } catch (err) {
    console.error('Serial connection failed:', err);
  }
}

async function readSerial() {
  const decoder = new TextDecoder();
  let buffer = '';
  while (port.readable) {
    reader = port.readable.getReader();
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value);
        let idx;
        while ((idx = buffer.indexOf('\n')) !== -1) {
          const line = buffer.slice(0, idx).trim();
          buffer = buffer.slice(idx + 1);
          if      (line === 'PRESS')           onPress();
          else if (line === 'RELEASE')         onRelease();
          else if (line.startsWith('POT:')) {
            let v = parseInt(line.split(':')[1]);
            if (!isNaN(v)) onPot(v);
          }
        }
      }
    } catch (err) {
      console.error('Read error:', err);
    } finally {
      reader.releaseLock();
    }
  }
}
