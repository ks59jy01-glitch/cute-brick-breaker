(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  const LOGICAL_W = 760;
  const LOGICAL_H = 540;

  // DOM Elements
  const stageValue = document.getElementById('stageValue');
  const scoreValue = document.getElementById('scoreValue');
  const bestValue = document.getElementById('bestValue');
  const livesValue = document.getElementById('livesValue');
  const activeBuffsEl = document.getElementById('activeBuffs');

  const overlay = document.getElementById('overlay');
  const overlayMascot = document.getElementById('overlayMascot');
  const overlayTitle = document.getElementById('overlayTitle');
  const overlayDesc = document.getElementById('overlayDesc');
  const overlayStats = document.getElementById('overlayStats');
  const overlayBtn = document.getElementById('overlayBtn');

  const soundBtn = document.getElementById('soundBtn');
  const soundIcon = document.getElementById('soundIcon');
  const soundLabel = document.getElementById('soundLabel');
  const pauseBtn = document.getElementById('pauseBtn');
  const restartBtn = document.getElementById('restartBtn');

  // HiDPI setup
  function setupCanvas() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = LOGICAL_W * dpr;
    canvas.height = LOGICAL_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  setupCanvas();
  window.addEventListener('resize', setupCanvas);

  // Cute Sound Engine (Web Audio API)
  const Sound = (() => {
    let audioCtx = null;
    let enabled = true;

    function ensureCtx() {
      if (!enabled) return null;
      if (!audioCtx) {
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }

    function playTone(freq, duration = 0.08, type = 'sine', vol = 0.11, slideTo = null) {
      const ac = ensureCtx();
      if (!ac) return;
      const now = ac.currentTime;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      if (slideTo) {
        osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
      }
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now);
      osc.stop(now + duration);
    }

    return {
      get enabled() { return enabled; },
      toggle() {
        enabled = !enabled;
        soundIcon.textContent = enabled ? '🔊' : '🔇';
        soundLabel.textContent = enabled ? '소리 켜짐' : '소리 꺼짐';
      },
      paddle() { playTone(460, 0.08, 'triangle', 0.12, 620); },
      wall() { playTone(340, 0.05, 'sine', 0.07, 290); },
      brick(combo = 1) {
        const base = 440 + Math.min(combo, 10) * 35;
        playTone(base, 0.09, 'triangle', 0.11, base * 1.18);
      },
      crack() { playTone(280, 0.08, 'square', 0.06, 220); },
      laser() { playTone(760, 0.07, 'sine', 0.06, 480); },
      item() {
        playTone(587, 0.08, 'sine', 0.11, 880);
        setTimeout(() => playTone(880, 0.12, 'triangle', 0.1, 1174), 60);
      },
      loseLife() {
        playTone(360, 0.18, 'sawtooth', 0.08, 180);
      },
      stageClear() {
        [523, 659, 784, 1046].forEach((f, idx) => {
          setTimeout(() => playTone(f, 0.15, 'triangle', 0.12), idx * 90);
        });
      },
      gameOver() {
        [440, 392, 349, 261].forEach((f, idx) => {
          setTimeout(() => playTone(f, 0.2, 'sine', 0.1), idx * 120);
        });
      }
    };
  })();

  // Pastel Brick Palettes
  const BRICK_STYLES = {
    '1': { fill: '#ff9ebb', top: '#ffc2d6', border: '#f4729c', face: '#6b324b', score: 50 },  // Strawberry
    '2': { fill: '#ffe082', top: '#fff1b8', border: '#f5b841', face: '#6c4d17', score: 60 },  // Lemon
    '3': { fill: '#8ce9c0', top: '#c4f7e0', border: '#4cc994', face: '#1c5c43', score: 60 },  // Mint
    '4': { fill: '#94d6ff', top: '#c7eaff', border: '#5ab4f2', face: '#1f4f73', score: 70 },  // Sky
    '5': { fill: '#cbb2ff', top: '#e4d7ff', border: '#9d7bf2', face: '#462c7a', score: 80 },  // Lavender
    'C': { fill: '#c88d6b', top: '#e7b99d', border: '#9c6243', face: '#4f2814', score: 130, hp: 2 }, // Choco Cookie
    'S': { fill: '#ffd166', top: '#ffe9a8', border: '#e59f28', face: '#6d4506', score: 200, hp: 3 }, // Golden Star
    'M': { fill: '#ff85c0', top: '#ffd6eb', border: '#e0569c', face: '#5b1e42', score: 150, hp: 1, mystery: true } // Rainbow Mystery
  };

  // Power-Up Item Types
  const ITEM_DEFS = [
    { type: 'wide',   icon: '📏', label: '왕패들',   color: '#ff8fab', weight: 18 },
    { type: 'multi',  icon: '✨', label: '멀티볼',   color: '#7bdff2', weight: 16 },
    { type: 'fire',   icon: '🔥', label: '불꽃볼',   color: '#ff9f68', weight: 13 },
    { type: 'laser',  icon: '🔫', label: '레이저',   color: '#c77dff', weight: 14 },
    { type: 'slow',   icon: '🐢', label: '느림보',   color: '#80ed99', weight: 12 },
    { type: 'magnet', icon: '🧲', label: '자석',     color: '#ffd166', weight: 12 },
    { type: 'life',   icon: '💖', label: '하트+1',   color: '#f7a1c4', weight: 7 },
    { type: 'double', icon: '🌟', label: '점수2배',  color: '#a0c4ff', weight: 12 }
  ];

  function pickRandomItemType() {
    const total = ITEM_DEFS.reduce((acc, item) => acc + item.weight, 0);
    let r = Math.random() * total;
    for (const def of ITEM_DEFS) {
      r -= def.weight;
      if (r <= 0) return def;
    }
    return ITEM_DEFS[0];
  }

  // 5 Cute Handcrafted Stages (11 columns each)
  const STAGES = [
    {
      name: '🍓 딸기 쇼트케이크',
      grid: [
        '.....M.....',
        '...11111...',
        '..2222222..',
        '.111M1M111.',
        '.333333333.',
        '.444444444.'
      ]
    },
    {
      name: '🐱 아기 구름냥',
      grid: [
        '.1.......1.',
        '.11.....11.',
        '.155555551.',
        '.525C5C525.',
        '.5551M1555.',
        '..5555555..',
        '...33333...'
      ]
    },
    {
      name: '🌈 무지개 하트',
      grid: [
        '..11...11..',
        '.1221.1221.',
        '123M212M321',
        '13444C44431',
        '.455555554.',
        '..55S5S55..',
        '...33333...',
        '.....1.....'
      ]
    },
    {
      name: '👑 별빛 왕관',
      grid: [
        '.S...M...S.',
        '.22.222.22.',
        '.2C22522C2.',
        '.1111M1111.',
        '.44C444C44.',
        '.333333333.'
      ]
    },
    {
      name: '🏰 마카롱 캐슬',
      grid: [
        'S..M...M..S',
        '11.55555.11',
        '1C152S251C1',
        '333C444C333',
        '.4441M1444.',
        '..222C222..',
        '...55555...'
      ]
    }
  ];

  // Background twinkling stars
  const bgStars = Array.from({ length: 28 }, () => ({
    x: Math.random() * LOGICAL_W,
    y: Math.random() * (LOGICAL_H - 90),
    r: 1.5 + Math.random() * 2.5,
    phase: Math.random() * Math.PI * 2,
    speed: 1.2 + Math.random() * 1.8
  }));

  // Game State
  const BEST_KEY = 'cute_cloudcat_brickbreaker_best';
  let bestScore = 0;
  try {
    bestScore = Number(localStorage.getItem(BEST_KEY) || 0);
  } catch (_) {}
  bestValue.textContent = bestScore.toLocaleString();

  const state = {
    mode: 'start', // 'start' | 'playing' | 'paused' | 'stageClear' | 'gameOver'
    stageIndex: 0,
    cycle: 1,
    score: 0,
    lives: 3,
    combo: 0,
    bricks: [],
    balls: [],
    items: [],
    lasers: [],
    particles: [],
    popups: [],
    buffs: {
      wide: 0,
      fire: 0,
      laser: 0,
      slow: 0,
      magnet: 0,
      double: 0
    },
    laserCooldown: 0,
    shakeTime: 0,
    stageBannerTimer: 0,
    keys: { left: false, right: false }
  };

  const paddle = {
    x: LOGICAL_W / 2,
    y: LOGICAL_H - 42,
    baseWidth: 118,
    width: 118,
    targetWidth: 118,
    height: 20,
    speed: 560,
    moodTimer: 0
  };

  function getBaseBallSpeed() {
    return 370 + (state.cycle - 1) * 45 + state.stageIndex * 16;
  }

  function createBall(x, y, vx, vy, stuck = false, stuckOffset = 0) {
    return {
      x,
      y,
      vx,
      vy,
      r: 9,
      stuck,
      stuckOffset,
      trail: []
    };
  }

  function resetPaddleAndBall() {
    paddle.x = LOGICAL_W / 2;
    paddle.width = paddle.baseWidth;
    paddle.targetWidth = paddle.baseWidth;
    clearBuffs();

    const speed = getBaseBallSpeed();
    const angle = -Math.PI / 2 + (Math.random() * 0.44 - 0.22);
    state.balls = [
      createBall(
        paddle.x,
        paddle.y - paddle.height / 2 - 9,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        true,
        0
      )
    ];
    state.items = [];
    state.lasers = [];
    state.combo = 0;
  }

  function clearBuffs() {
    Object.keys(state.buffs).forEach((k) => {
      state.buffs[k] = 0;
    });
    paddle.targetWidth = paddle.baseWidth;
    renderBuffPills();
  }

  function loadStage(idx) {
    const template = STAGES[idx % STAGES.length];
    const rows = template.grid;
    const cols = rows[0].length;
    const marginX = 36;
    const topOffset = 66;
    const gap = 6;
    const totalGapW = gap * (cols - 1);
    const brickW = (LOGICAL_W - marginX * 2 - totalGapW) / cols;
    const brickH = 26;

    state.bricks = [];
    for (let r = 0; r < rows.length; r++) {
      for (let c = 0; c < cols; c++) {
        const ch = rows[r][c];
        if (ch === '.' || !BRICK_STYLES[ch]) continue;
        const style = BRICK_STYLES[ch];
        const hp = style.hp || 1;
        state.bricks.push({
          x: marginX + c * (brickW + gap),
          y: topOffset + r * (brickH + gap),
          w: brickW,
          h: brickH,
          code: ch,
          hp,
          maxHp: hp,
          hitAnim: 0,
          wobble: Math.random() * Math.PI * 2
        });
      }
    }

    state.stageBannerTimer = 2.4;
    resetPaddleAndBall();
    updateHUD();
  }

  function updateHUD() {
    const stageNum = state.stageIndex + 1 + (state.cycle - 1) * STAGES.length;
    stageValue.textContent = state.cycle === 1
      ? `${stageNum} / ${STAGES.length}`
      : `★ ${stageNum}`;
    scoreValue.textContent = state.score.toLocaleString();
    if (state.score > bestScore) {
      bestScore = state.score;
      try {
        localStorage.setItem(BEST_KEY, String(bestScore));
      } catch (_) {}
    }
    bestValue.textContent = bestScore.toLocaleString();
    livesValue.textContent = state.lives > 0 ? '💖'.repeat(state.lives) : '💔';
  }

  function renderBuffPills() {
    const labels = [
      ['wide', '📏 왕패들'],
      ['fire', '🔥 불꽃볼'],
      ['laser', '🔫 레이저'],
      ['slow', '🐢 느림보'],
      ['magnet', '🧲 자석'],
      ['double', '🌟 2배점수']
    ];
    const html = labels
      .filter(([k]) => state.buffs[k] > 0)
      .map(([k, text]) => `<span class="buff-pill">${text} ${Math.ceil(state.buffs[k])}s</span>`)
      .join('');
    activeBuffsEl.innerHTML = html;
  }

  function showOverlay({ mascot, title, desc, stats = '', buttonText, mode }) {
    state.mode = mode;
    overlayMascot.textContent = mascot;
    overlayTitle.textContent = title;
    overlayDesc.innerHTML = desc;
    if (stats) {
      overlayStats.innerHTML = stats;
      overlayStats.classList.remove('hidden');
    } else {
      overlayStats.classList.add('hidden');
    }
    overlayBtn.textContent = buttonText;
    overlay.classList.add('visible');
  }

  function hideOverlay() {
    overlay.classList.remove('visible');
  }

  function startNewGame() {
    state.stageIndex = 0;
    state.cycle = 1;
    state.score = 0;
    state.lives = 3;
    state.particles = [];
    state.popups = [];
    loadStage(0);
    hideOverlay();
    state.mode = 'playing';
  }

  function togglePause() {
    if (state.mode === 'playing') {
      showOverlay({
        mascot: '(=^-ω-^=) zzZ',
        title: '잠깐 쉬는 시간!',
        desc: '구름냥이 잠깐 기지개를 켜고 있어요.<br/>준비가 되면 다시 이어서 플레이해요!',
        stats: `현재 점수: <strong>${state.score.toLocaleString()}</strong>점`,
        buttonText: '🎀 계속하기',
        mode: 'paused'
      });
    } else if (state.mode === 'paused') {
      hideOverlay();
      state.mode = 'playing';
    }
  }

  function launchStuckBalls() {
    let launched = false;
    const speed = getBaseBallSpeed() * (state.buffs.slow > 0 ? 0.72 : 1);
    for (const b of state.balls) {
      if (b.stuck) {
        const ratio = Math.max(-0.85, Math.min(0.85, b.stuckOffset / (paddle.width * 0.5)));
        const angle = -Math.PI / 2 + ratio * (Math.PI / 3.2);
        b.vx = Math.cos(angle) * speed;
        b.vy = Math.sin(angle) * speed;
        b.stuck = false;
        launched = true;
      }
    }
    if (launched) Sound.paddle();
  }

  function fireLasers() {
    if (state.buffs.laser <= 0 || state.laserCooldown > 0) return;
    const offset = paddle.width / 2 - 14;
    state.lasers.push(
      { x: paddle.x - offset, y: paddle.y - 16, vy: -580 },
      { x: paddle.x + offset, y: paddle.y - 16, vy: -580 }
    );
    state.laserCooldown = 0.28;
    Sound.laser();
  }

  // Particles & Floating Text
  function spawnParticles(x, y, color, count = 12) {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 60 + Math.random() * 190;
      state.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd - 35,
        size: 3 + Math.random() * 4.5,
        color,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        star: Math.random() > 0.45
      });
    }
  }

  function spawnPopup(x, y, text, color = '#ff5c98') {
    state.popups.push({
      x,
      y,
      text,
      color,
      life: 0.95,
      maxLife: 0.95
    });
  }

  function applyItem(def, x, y) {
    Sound.item();
    spawnParticles(x, y, def.color, 16);
    spawnPopup(x, y - 10, `${def.icon} ${def.label}!`, '#d9488b');
    paddle.moodTimer = 0.8;

    switch (def.type) {
      case 'wide':
        state.buffs.wide = 12;
        paddle.targetWidth = 178;
        break;
      case 'fire':
        state.buffs.fire = 8;
        break;
      case 'laser':
        state.buffs.laser = 10;
        break;
      case 'slow':
        state.buffs.slow = 10;
        for (const b of state.balls) {
          if (!b.stuck) {
            const cur = Math.hypot(b.vx, b.vy) || 1;
            const target = getBaseBallSpeed() * 0.72;
            b.vx = (b.vx / cur) * target;
            b.vy = (b.vy / cur) * target;
          }
        }
        break;
      case 'magnet':
        state.buffs.magnet = 12;
        break;
      case 'life':
        if (state.lives < 5) {
          state.lives += 1;
          updateHUD();
        } else {
          state.score += 300;
          spawnPopup(x, y - 28, '+300 BONUS!', '#f59f00');
          updateHUD();
        }
        break;
      case 'double':
        state.buffs.double = 10;
        break;
      case 'multi': {
        const newBalls = [];
        const source = state.balls[0];
        if (source) {
          if (source.stuck) launchStuckBalls();
          const baseSpeed = Math.hypot(source.vx, source.vy) || getBaseBallSpeed();
          const offsets = [-0.45, 0.45];
          for (const off of offsets) {
            if (state.balls.length + newBalls.length >= 4) break;
            const angle = Math.atan2(source.vy, source.vx) + off;
            newBalls.push(
              createBall(
                source.x,
                source.y,
                Math.cos(angle) * baseSpeed,
                Math.sin(angle) * baseSpeed,
                false
              )
            );
          }
          state.balls.push(...newBalls);
        }
        break;
      }
    }
    renderBuffPills();
  }

  function damageBrick(brick) {
    const style = BRICK_STYLES[brick.code];
    brick.hp -= 1;
    brick.hitAnim = 0.2;

    if (brick.hp <= 0) {
      state.combo += 1;
      const mult = (state.buffs.double > 0 ? 2 : 1) * (1 + Math.min(state.combo - 1, 8) * 0.1);
      const pts = Math.round(style.score * mult);
      state.score += pts;
      updateHUD();

      const cx = brick.x + brick.w / 2;
      const cy = brick.y + brick.h / 2;
      Sound.brick(state.combo);
      spawnParticles(cx, cy, style.fill, 14);
      spawnPopup(cx, cy, state.combo >= 3 ? `+${pts} (${state.combo}콤보!)` : `+${pts}`, '#ff5d9e');
      state.shakeTime = 0.06;

      // Item drop chance
      const dropChance = style.mystery ? 1.0 : brick.maxHp > 1 ? 0.48 : 0.25;
      if (Math.random() < dropChance) {
        const def = pickRandomItemType();
        state.items.push({
          x: cx,
          y: cy,
          vy: 145 + Math.random() * 35,
          w: 44,
          h: 24,
          def,
          bob: Math.random() * Math.PI * 2
        });
      }
    } else {
      Sound.crack();
      spawnParticles(brick.x + brick.w / 2, brick.y + brick.h / 2, style.top, 6);
    }
  }

  function handleBallBrickCollisions(ball) {
    for (let i = state.bricks.length - 1; i >= 0; i--) {
      const br = state.bricks[i];
      const closestX = Math.max(br.x, Math.min(ball.x, br.x + br.w));
      const closestY = Math.max(br.y, Math.min(ball.y, br.y + br.h));
      const dx = ball.x - closestX;
      const dy = ball.y - closestY;

      if (dx * dx + dy * dy <= ball.r * ball.r) {
        const isFire = state.buffs.fire > 0;
        if (isFire) {
          // Fireball breaks brick immediately without bouncing
          br.hp = 1;
          damageBrick(br);
        } else {
          damageBrick(br);
          // Bounce axis detection
          const overlapLeft = ball.x + ball.r - br.x;
          const overlapRight = br.x + br.w - (ball.x - ball.r);
          const overlapTop = ball.y + ball.r - br.y;
          const overlapBottom = br.y + br.h - (ball.y - ball.r);
          const minOverlapX = Math.min(overlapLeft, overlapRight);
          const minOverlapY = Math.min(overlapTop, overlapBottom);

          if (minOverlapX < minOverlapY) {
            ball.vx = -ball.vx;
            ball.x += overlapLeft < overlapRight ? -minOverlapX : minOverlapX;
          } else {
            ball.vy = -ball.vy;
            ball.y += overlapTop < overlapBottom ? -minOverlapY : minOverlapY;
          }
        }

        if (br.hp <= 0) {
          state.bricks.splice(i, 1);
        }

        if (!isFire) break;
      }
    }
  }

  function normalizeBallSpeed(ball) {
    const targetSpeed = getBaseBallSpeed() * (state.buffs.slow > 0 ? 0.72 : 1);
    const curSpeed = Math.hypot(ball.vx, ball.vy);
    if (curSpeed < 1) return;
    // Gently steer back toward targetSpeed
    const blended = curSpeed + (targetSpeed - curSpeed) * 0.12;
    ball.vx = (ball.vx / curSpeed) * blended;
    ball.vy = (ball.vy / curSpeed) * blended;

    // Prevent shallow horizontal loops
    if (Math.abs(ball.vy) < blended * 0.24) {
      ball.vy = (ball.vy >= 0 ? 1 : -1) * blended * 0.24;
      const newLen = Math.hypot(ball.vx, ball.vy);
      ball.vx = (ball.vx / newLen) * blended;
      ball.vy = (ball.vy / newLen) * blended;
    }
  }

  function update(dt) {
    // Keyboard movement
    if (state.keys.left) paddle.x -= paddle.speed * dt;
    if (state.keys.right) paddle.x += paddle.speed * dt;

    // Smooth paddle width interpolation
    paddle.width += (paddle.targetWidth - paddle.width) * Math.min(1, dt * 10);
    paddle.x = Math.max(paddle.width / 2 + 8, Math.min(LOGICAL_W - paddle.width / 2 - 8, paddle.x));

    if (paddle.moodTimer > 0) paddle.moodTimer = Math.max(0, paddle.moodTimer - dt);
    if (state.shakeTime > 0) state.shakeTime = Math.max(0, state.shakeTime - dt);
    if (state.stageBannerTimer > 0) state.stageBannerTimer = Math.max(0, state.stageBannerTimer - dt);
    if (state.laserCooldown > 0) state.laserCooldown = Math.max(0, state.laserCooldown - dt);

    // Buff timers
    let buffChanged = false;
    for (const key of Object.keys(state.buffs)) {
      if (state.buffs[key] > 0) {
        const prevSec = Math.ceil(state.buffs[key]);
        state.buffs[key] = Math.max(0, state.buffs[key] - dt);
        if (state.buffs[key] === 0 && key === 'wide') {
          paddle.targetWidth = paddle.baseWidth;
        }
        if (Math.ceil(state.buffs[key]) !== prevSec) {
          buffChanged = true;
        }
      }
    }
    if (buffChanged) renderBuffPills();

    // Auto-fire heart lasers while laser buff is active and ball is in play
    if (state.buffs.laser > 0 && state.balls.some((b) => !b.stuck)) {
      fireLasers();
    }

    // Brick hit animation decay
    for (const br of state.bricks) {
      if (br.hitAnim > 0) br.hitAnim = Math.max(0, br.hitAnim - dt);
    }

    // Lasers
    for (let i = state.lasers.length - 1; i >= 0; i--) {
      const l = state.lasers[i];
      l.y += l.vy * dt;
      if (l.y < -20) {
        state.lasers.splice(i, 1);
        continue;
      }
      let hit = false;
      for (let j = state.bricks.length - 1; j >= 0; j--) {
        const br = state.bricks[j];
        if (l.x >= br.x && l.x <= br.x + br.w && l.y <= br.y + br.h && l.y + 12 >= br.y) {
          damageBrick(br);
          if (br.hp <= 0) state.bricks.splice(j, 1);
          hit = true;
          break;
        }
      }
      if (hit) state.lasers.splice(i, 1);
    }

    // Balls
    for (let i = state.balls.length - 1; i >= 0; i--) {
      const b = state.balls[i];
      if (b.stuck) {
        b.x = Math.max(b.r + 6, Math.min(LOGICAL_W - b.r - 6, paddle.x + b.stuckOffset));
        b.y = paddle.y - paddle.height / 2 - b.r;
        b.trail = [];
        continue;
      }

      b.trail.push({ x: b.x, y: b.y });
      if (b.trail.length > 9) b.trail.shift();

      b.x += b.vx * dt;
      b.y += b.vy * dt;

      // Wall collisions
      if (b.x - b.r < 6) {
        b.x = 6 + b.r;
        b.vx = Math.abs(b.vx);
        Sound.wall();
      } else if (b.x + b.r > LOGICAL_W - 6) {
        b.x = LOGICAL_W - 6 - b.r;
        b.vx = -Math.abs(b.vx);
        Sound.wall();
      }
      if (b.y - b.r < 6) {
        b.y = 6 + b.r;
        b.vy = Math.abs(b.vy);
        Sound.wall();
      }

      // Paddle collision
      const pTop = paddle.y - paddle.height / 2;
      const pLeft = paddle.x - paddle.width / 2;
      const pRight = paddle.x + paddle.width / 2;
      if (
        b.vy > 0 &&
        b.y + b.r >= pTop &&
        b.y - b.r <= paddle.y + paddle.height / 2 &&
        b.x + b.r >= pLeft &&
        b.x - b.r <= pRight
      ) {
        state.combo = 0;
        const hitRatio = Math.max(-0.92, Math.min(0.92, (b.x - paddle.x) / (paddle.width / 2)));
        if (state.buffs.magnet > 0) {
          b.stuck = true;
          b.stuckOffset = b.x - paddle.x;
          b.y = pTop - b.r;
          Sound.paddle();
        } else {
          const speed = Math.hypot(b.vx, b.vy);
          const angle = -Math.PI / 2 + hitRatio * (Math.PI / 2.85);
          b.vx = Math.cos(angle) * speed;
          b.vy = Math.sin(angle) * speed;
          b.y = pTop - b.r;
          Sound.paddle();
          spawnParticles(b.x, pTop, '#ffd1e3', 6);
        }
      }

      // Brick collisions
      handleBallBrickCollisions(b);
      normalizeBallSpeed(b);

      // Fell below bottom
      if (b.y - b.r > LOGICAL_H + 14) {
        state.balls.splice(i, 1);
      }
    }

    // Lost all balls
    if (state.balls.length === 0) {
      state.lives -= 1;
      updateHUD();
      Sound.loseLife();
      if (state.lives <= 0) {
        Sound.gameOver();
        showOverlay({
          mascot: '(；ω；)',
          title: '아쉬워요! 게임 오버',
          desc: '구름냥이 지쳤지만 다시 도전하면 더 높이 갈 수 있어요!',
          stats: `최종 점수: <strong>${state.score.toLocaleString()}</strong>점 · 최고 기록: <strong>${bestScore.toLocaleString()}</strong>점`,
          buttonText: '🍓 다시 도전하기!',
          mode: 'gameOver'
        });
        return;
      }
      resetPaddleAndBall();
    }

    // Falling items
    for (let i = state.items.length - 1; i >= 0; i--) {
      const it = state.items[i];
      it.y += it.vy * dt;
      it.bob += dt * 5;

      const pTop = paddle.y - paddle.height / 2;
      const pBot = paddle.y + paddle.height / 2;
      const pLeft = paddle.x - paddle.width / 2;
      const pRight = paddle.x + paddle.width / 2;

      if (
        it.x + it.w / 2 >= pLeft &&
        it.x - it.w / 2 <= pRight &&
        it.y + it.h / 2 >= pTop &&
        it.y - it.h / 2 <= pBot
      ) {
        applyItem(it.def, it.x, it.y);
        state.items.splice(i, 1);
        continue;
      }

      if (it.y - it.h / 2 > LOGICAL_H + 20) {
        state.items.splice(i, 1);
      }
    }

    // Particles
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const p = state.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 280 * dt;
      p.life -= dt;
      if (p.life <= 0) state.particles.splice(i, 1);
    }

    // Floating popups
    for (let i = state.popups.length - 1; i >= 0; i--) {
      const pop = state.popups[i];
      pop.y -= 36 * dt;
      pop.life -= dt;
      if (pop.life <= 0) state.popups.splice(i, 1);
    }

    // Stage Clear Check
    if (state.bricks.length === 0) {
      Sound.stageClear();
      state.score += 500 * state.cycle;
      updateHUD();
      const clearedName = STAGES[state.stageIndex].name;
      showOverlay({
        mascot: '✧٩(ˊωˋ*)و✧',
        title: `스테이지 클리어!`,
        desc: `<strong>${clearedName}</strong> 스테이지를 멋지게 깼어요!<br/>보너스 +${500 * state.cycle}점을 획득했습니다 🎉`,
        stats: `현재 점수: <strong>${state.score.toLocaleString()}</strong>점`,
        buttonText: '✨ 다음 스테이지로!',
        mode: 'stageClear'
      });
    }
  }

  // Drawing Helpers
  function roundRectPath(x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawBackground(timeSec) {
    const grad = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
    grad.addColorStop(0, '#fff7fb');
    grad.addColorStop(0.55, '#f6f5ff');
    grad.addColorStop(1, '#eef9ff');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle polka dots
    ctx.fillStyle = 'rgba(255, 195, 222, 0.16)';
    for (let gx = 28; gx < LOGICAL_W; gx += 54) {
      for (let gy = 28; gy < LOGICAL_H; gy += 54) {
        ctx.beginPath();
        ctx.arc(gx + ((gy / 54) % 2) * 20, gy, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Twinkling stars
    for (const s of bgStars) {
      const alpha = 0.25 + 0.35 * Math.sin(timeSec * s.speed + s.phase);
      ctx.fillStyle = `rgba(255, 186, 218, ${alpha})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft pastel wall border
    ctx.strokeStyle = 'rgba(255, 182, 213, 0.55)';
    ctx.lineWidth = 4;
    roundRectPath(4, 4, LOGICAL_W - 8, LOGICAL_H - 8, 22);
    ctx.stroke();
  }

  function drawBricks(timeSec) {
    for (const br of state.bricks) {
      const style = BRICK_STYLES[br.code];
      const scale = br.hitAnim > 0 ? 1 + br.hitAnim * 0.28 : 1;
      const cx = br.x + br.w / 2;
      const cy = br.y + br.h / 2;

      ctx.save();
      ctx.translate(cx, cy);
      ctx.scale(scale, scale);
      ctx.translate(-cx, -cy);

      // Drop shadow
      ctx.fillStyle = 'rgba(186, 130, 165, 0.18)';
      roundRectPath(br.x, br.y + 3, br.w, br.h, 9);
      ctx.fill();

      // Main brick body
      if (style.mystery) {
        const hue = (timeSec * 90 + br.x) % 360;
        ctx.fillStyle = `hsl(${hue}, 92%, 78%)`;
      } else {
        ctx.fillStyle = style.fill;
      }
      roundRectPath(br.x, br.y, br.w, br.h, 9);
      ctx.fill();

      // Top glossy frosting
      ctx.fillStyle = style.mystery ? 'rgba(255,255,255,0.55)' : style.top;
      roundRectPath(br.x + 2, br.y + 2, br.w - 4, br.h * 0.42, 7);
      ctx.fill();

      // Border
      ctx.strokeStyle = style.border;
      ctx.lineWidth = 1.8;
      roundRectPath(br.x, br.y, br.w, br.h, 9);
      ctx.stroke();

      // Cute kawaii face
      ctx.fillStyle = style.face;
      const eyeY = cy + 1;
      const eyeOffset = Math.min(11, br.w * 0.2);

      if (br.hp < br.maxHp) {
        // Surprised face & crack when damaged
        ctx.beginPath();
        ctx.arc(cx - eyeOffset, eyeY - 1, 2.2, 0, Math.PI * 2);
        ctx.arc(cx + eyeOffset, eyeY - 1, 2.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(cx, eyeY + 3, 2.5, 0, Math.PI * 2);
        ctx.stroke();

        // Crack lines
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(br.x + br.w * 0.28, br.y + 2);
        ctx.lineTo(br.x + br.w * 0.35, br.y + 11);
        ctx.lineTo(br.x + br.w * 0.3, br.y + 18);
        ctx.stroke();
      } else if (style.mystery) {
        ctx.font = 'bold 14px Jua, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('🎁', cx, cy + 1);
      } else if (br.code === 'S') {
        ctx.font = 'bold 14px Jua, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('⭐', cx, cy + 1);
      } else {
        // Happy eyes & tiny smile
        ctx.beginPath();
        ctx.arc(cx - eyeOffset, eyeY - 1, 1.9, 0, Math.PI * 2);
        ctx.arc(cx + eyeOffset, eyeY - 1, 1.9, 0, Math.PI * 2);
        ctx.fill();
        // Blush
        ctx.fillStyle = 'rgba(255, 110, 150, 0.45)';
        ctx.beginPath();
        ctx.arc(cx - eyeOffset - 4, eyeY + 2, 2.2, 0, Math.PI * 2);
        ctx.arc(cx + eyeOffset + 4, eyeY + 2, 2.2, 0, Math.PI * 2);
        ctx.fill();
        // Smile
        ctx.strokeStyle = style.face;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, eyeY + 1, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
        ctx.stroke();
      }

      // HP badge for multi-HP bricks
      if (br.maxHp > 1 && br.hp > 1) {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(br.x + br.w - 9, br.y + 9, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = style.face;
        ctx.font = 'bold 10px Nunito, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(br.hp), br.x + br.w - 9, br.y + 9.5);
      }

      ctx.restore();
    }
  }

  function drawPaddle() {
    const x = paddle.x - paddle.width / 2;
    const y = paddle.y - paddle.height / 2;
    const w = paddle.width;
    const h = paddle.height;

    // Laser cannons if active
    if (state.buffs.laser > 0) {
      ctx.fillStyle = '#c77dff';
      ctx.strokeStyle = '#9d4edd';
      ctx.lineWidth = 2;
      roundRectPath(x + 8, y - 10, 10, 12, 4);
      ctx.fill();
      ctx.stroke();
      roundRectPath(x + w - 18, y - 10, 10, 12, 4);
      ctx.fill();
      ctx.stroke();
    }

    // Magnet aura
    if (state.buffs.magnet > 0) {
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.75)';
      ctx.lineWidth = 3;
      roundRectPath(x - 4, y - 4, w + 8, h + 8, 14);
      ctx.stroke();
    }

    // Cat Ears!
    const drawEar = (earX, dir) => {
      ctx.fillStyle = '#ffc2d6';
      ctx.strokeStyle = '#ff7aa8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(earX, y + 4);
      ctx.lineTo(earX + dir * 8, y - 10);
      ctx.lineTo(earX + dir * 18, y + 3);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ff8fab';
      ctx.beginPath();
      ctx.moveTo(earX + dir * 4, y + 3);
      ctx.lineTo(earX + dir * 8.5, y - 5);
      ctx.lineTo(earX + dir * 13, y + 2);
      ctx.closePath();
      ctx.fill();
    };
    drawEar(x + 16, 1);
    drawEar(x + w - 16, -1);

    // Paddle shadow
    ctx.fillStyle = 'rgba(235, 130, 175, 0.25)';
    roundRectPath(x, y + 4, w, h, 11);
    ctx.fill();

    // Cloud-cat paddle body
    const pGrad = ctx.createLinearGradient(0, y, 0, y + h);
    pGrad.addColorStop(0, '#ffffff');
    pGrad.addColorStop(1, '#ffd9e8');
    ctx.fillStyle = pGrad;
    ctx.strokeStyle = '#ff7aa8';
    ctx.lineWidth = 2.4;
    roundRectPath(x, y, w, h, 11);
    ctx.fill();
    ctx.stroke();

    // Cute kitty face tracking the first ball
    const targetBall = state.balls[0];
    let lookX = 0;
    let lookY = 0;
    if (targetBall) {
      const dx = targetBall.x - paddle.x;
      const dy = targetBall.y - paddle.y;
      const dist = Math.hypot(dx, dy) || 1;
      lookX = (dx / dist) * 1.6;
      lookY = (dy / dist) * 1.2;
    }

    const faceY = paddle.y + 1;
    // Cheeks
    ctx.fillStyle = 'rgba(255, 135, 175, 0.55)';
    ctx.beginPath();
    ctx.arc(paddle.x - 16, faceY + 2, 3.2, 0, Math.PI * 2);
    ctx.arc(paddle.x + 16, faceY + 2, 3.2, 0, Math.PI * 2);
    ctx.fill();

    // Eyes
    ctx.fillStyle = '#53354a';
    if (paddle.moodTimer > 0) {
      // Happy ^ ^ eyes when catching item
      ctx.strokeStyle = '#53354a';
      ctx.lineWidth = 2;
      [-9, 9].forEach((ox) => {
        ctx.beginPath();
        ctx.arc(paddle.x + ox, faceY, 3, Math.PI, 0);
        ctx.stroke();
      });
    } else {
      ctx.beginPath();
      ctx.arc(paddle.x - 9 + lookX, faceY - 1 + lookY, 2.4, 0, Math.PI * 2);
      ctx.arc(paddle.x + 9 + lookX, faceY - 1 + lookY, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Little cat mouth (w)
    ctx.strokeStyle = '#53354a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(paddle.x - 2.3, faceY + 2, 2.3, 0, Math.PI);
    ctx.arc(paddle.x + 2.3, faceY + 2, 2.3, 0, Math.PI);
    ctx.stroke();
  }

  function drawBalls() {
    const isFire = state.buffs.fire > 0;
    for (const b of state.balls) {
      // Sparkle trail
      for (let i = 0; i < b.trail.length; i++) {
        const t = b.trail[i];
        const ratio = (i + 1) / b.trail.length;
        ctx.fillStyle = isFire
          ? `rgba(255, 135, 75, ${ratio * 0.38})`
          : `rgba(255, 145, 195, ${ratio * 0.35})`;
        ctx.beginPath();
        ctx.arc(t.x, t.y, b.r * ratio * 0.85, 0, Math.PI * 2);
        ctx.fill();
      }

      // Outer glow
      ctx.fillStyle = isFire ? 'rgba(255, 120, 60, 0.3)' : 'rgba(255, 130, 185, 0.25)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r + 4, 0, Math.PI * 2);
      ctx.fill();

      // Ball body
      const bGrad = ctx.createRadialGradient(b.x - 3, b.y - 3, 2, b.x, b.y, b.r);
      if (isFire) {
        bGrad.addColorStop(0, '#fff7ae');
        bGrad.addColorStop(0.6, '#ff924c');
        bGrad.addColorStop(1, '#ff4d6d');
      } else {
        bGrad.addColorStop(0, '#ffffff');
        bGrad.addColorStop(0.55, '#ffb3d1');
        bGrad.addColorStop(1, '#ff69a3');
      }
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isFire ? '#e63946' : '#f05d90';
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Glossy highlight
      ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.beginPath();
      ctx.arc(b.x - 3, b.y - 3, 2.6, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawItems() {
    for (const it of state.items) {
      const wobbleY = Math.sin(it.bob) * 2;
      const ix = it.x - it.w / 2;
      const iy = it.y - it.h / 2 + wobbleY;

      // Soft aura
      ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
      roundRectPath(ix - 2, iy - 2, it.w + 4, it.h + 4, 14);
      ctx.fill();

      ctx.fillStyle = it.def.color;
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      roundRectPath(ix, iy, it.w, it.h, 12);
      ctx.fill();
      ctx.stroke();

      ctx.font = '14px Jua, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(it.def.icon, it.x, it.y + wobbleY + 1);
    }
  }

  function drawLasers() {
    for (const l of state.lasers) {
      ctx.fillStyle = '#e056fd';
      ctx.beginPath();
      ctx.arc(l.x, l.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(224, 86, 253, 0.35)';
      roundRectPath(l.x - 2.5, l.y, 5, 14, 2.5);
      ctx.fill();
    }
  }

  function drawParticles() {
    for (const p of state.particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (const pop of state.popups) {
      const alpha = Math.max(0, pop.life / pop.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = 'bold 15px Jua, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffffff';
      ctx.fillText(pop.text, pop.x + 1, pop.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.y);
      ctx.restore();
    }
  }

  function drawStageBanner() {
    if (state.stageBannerTimer <= 0 || state.mode !== 'playing') return;
    const alpha = Math.min(1, state.stageBannerTimer * 1.4);
    const stageName = STAGES[state.stageIndex].name;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.strokeStyle = '#ffb3cf';
    ctx.lineWidth = 2.5;
    roundRectPath(LOGICAL_W / 2 - 150, LOGICAL_H / 2 + 24, 300, 44, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#5b3c58';
    ctx.font = 'bold 18px Jua, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`STAGE ${state.stageIndex + 1} · ${stageName}`, LOGICAL_W / 2, LOGICAL_H / 2 + 46);
    ctx.restore();
  }

  function drawLaunchHint() {
    if (state.mode !== 'playing') return;
    if (!state.balls.some((b) => b.stuck)) return;
    ctx.save();
    ctx.fillStyle = 'rgba(115, 85, 120, 0.72)';
    ctx.font = '14px Jua, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('클릭 또는 스페이스바(Space)로 공을 발사하세요! 🐾', LOGICAL_W / 2, LOGICAL_H - 76);
    ctx.restore();
  }

  function render(timeMs) {
    const timeSec = timeMs / 1000;
    ctx.save();
    if (state.shakeTime > 0) {
      const mag = 3.2;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    drawBackground(timeSec);
    drawBricks(timeSec);
    drawItems();
    drawLasers();
    drawPaddle();
    drawBalls();
    drawParticles();
    drawLaunchHint();
    drawStageBanner();
    ctx.restore();
  }

  // Main Animation Loop
  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.min(0.032, (now - lastTime) / 1000);
    lastTime = now;

    if (state.mode === 'playing') {
      update(dt);
    }
    render(now);
    requestAnimationFrame(loop);
  }

  // Input Handling
  function movePaddleByClientX(clientX) {
    const rect = canvas.getBoundingClientRect();
    const scaleX = LOGICAL_W / rect.width;
    paddle.x = (clientX - rect.left) * scaleX;
  }

  canvas.addEventListener('pointermove', (e) => {
    if (state.mode !== 'playing') return;
    movePaddleByClientX(e.clientX);
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (state.mode !== 'playing') return;
    movePaddleByClientX(e.clientX);
    launchStuckBalls();
    fireLasers();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      state.keys.left = true;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      state.keys.right = true;
    } else if (e.key === ' ') {
      if (state.mode === 'playing') {
        e.preventDefault();
        launchStuckBalls();
        fireLasers();
      } else if (state.mode === 'start' || state.mode === 'stageClear' || state.mode === 'gameOver') {
        e.preventDefault();
        overlayBtn.click();
      }
    } else if (e.key === 'p' || e.key === 'P') {
      togglePause();
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
      state.keys.left = false;
    } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
      state.keys.right = false;
    }
  });

  // Buttons
  overlayBtn.addEventListener('click', () => {
    if (state.mode === 'start' || state.mode === 'gameOver') {
      startNewGame();
    } else if (state.mode === 'paused') {
      hideOverlay();
      state.mode = 'playing';
    } else if (state.mode === 'stageClear') {
      state.stageIndex += 1;
      if (state.stageIndex >= STAGES.length) {
        state.stageIndex = 0;
        state.cycle += 1;
      }
      loadStage(state.stageIndex);
      hideOverlay();
      state.mode = 'playing';
    }
  });

  soundBtn.addEventListener('click', () => Sound.toggle());
  pauseBtn.addEventListener('click', () => togglePause());
  restartBtn.addEventListener('click', () => startNewGame());

  // Initial Draw Setup
  loadStage(0);
  requestAnimationFrame(loop);
})();
