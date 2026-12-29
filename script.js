(() => {
  const canvas = document.getElementById("game-canvas");
  const ctx = canvas.getContext("2d");

  const hudScore = document.getElementById("hud-score");
  const hudWave = document.getElementById("hud-wave");
  const hudHealth = document.getElementById("hud-health");
  const hudContacts = document.getElementById("hud-contacts");
  const hudDc = document.getElementById("hud-dc");
  const finalScoreEl = document.getElementById("final-score");

  const overlayStart = document.getElementById("overlay-start");
  const overlayPause = document.getElementById("overlay-pause");
  const overlayGameOver = document.getElementById("overlay-gameover");

  const btnStart = document.getElementById("btn-start");
  const btnTutorial = document.getElementById("btn-tutorial");
  const btnTiming = document.getElementById("btn-timing");
  const btnBridge = document.getElementById("btn-bridge");
  const btnBroken = document.getElementById("btn-broken");
  const btnExpert = document.getElementById("btn-expert");
  const btnResume = document.getElementById("btn-resume");
  const btnRestart = document.getElementById("btn-restart");

  const W = canvas.width;
  const H = canvas.height;
  const GRAVITY = 1350;
  const LAVA_Y = H - 42;

  const keys = Object.create(null);
  let state = "title"; // "title" | "playing" | "paused" | "gameover"
  let mode = "quarry"; // "quarry" | "tutorial" | "timing" | "bridge" | "broken"
  let syncTimer = 0; // cycles every 5s in timing mode (0-3.5s normal, 3.5-5s surge)
  let inSurge = false;
  let tutorialStep = 0; // 0: move, 1: jump, 2: flip contact, 3: mine crystal, 4: done
  let tutMoved = false;
  let tutJumped = false;
  let tutFlipped = false;
  let tutMined = false;
  let score = 0;
  let wave = 1;
  let lastTime = 0;
  let worldTime = 0;
  let shakeTime = 0;
  let jumpBufferTimer = 0;
  let dropThroughTimer = 0;

  // Quarry platforms: strictly 2D terraced basalt & volcanic glass ledges
  const platforms = [
    { x: 40, y: 428, w: 880, h: 46, kind: "floor" },
    { x: 95, y: 332, w: 210, h: 24, kind: "ledge" },
    { x: 375, y: 295, w: 210, h: 24, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false, baseX: 375, moveAmp: 58, moveSpeed: 1.35, phase: 0, dx: 0 },
    { x: 655, y: 332, w: 210, h: 24, kind: "ledge" },
    { x: 210, y: 212, w: 170, h: 22, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false },
    { x: 580, y: 212, w: 170, h: 22, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false }
  ];

  // Bridge level: segmented bridge with missing platform gaps for jumping challenges
  const bridgePlatforms = [
    { x: 30, y: 428, w: 170, h: 38, kind: "floor" },
    { x: 265, y: 428, w: 120, h: 24, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false },
    { x: 455, y: 428, w: 115, h: 24, kind: "ledge" },
    { x: 640, y: 428, w: 120, h: 24, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false },
    { x: 825, y: 428, w: 105, h: 38, kind: "floor" },
    { x: 185, y: 318, w: 120, h: 20, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false },
    { x: 420, y: 278, w: 130, h: 20, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false, baseX: 420, moveAmp: 75, moveSpeed: 1.6, phase: 1.2, dx: 0 },
    { x: 660, y: 318, w: 120, h: 20, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false }
  ];

  // Broken obsidian level: staggered narrow ledges, moving & collapsible
  const brokenPlatforms = [
    { x: 28, y: 428, w: 120, h: 36, kind: "floor" },
    { x: 215, y: 392, w: 98, h: 20, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false },
    { x: 380, y: 330, w: 105, h: 20, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false, baseX: 380, moveAmp: 48, moveSpeed: 1.8, phase: 0, dx: 0 },
    { x: 560, y: 392, w: 96, h: 20, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false },
    { x: 735, y: 330, w: 102, h: 20, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false, baseX: 735, moveAmp: 42, moveSpeed: 2.0, phase: 2.0, dx: 0 },
    { x: 165, y: 245, w: 92, h: 18, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false },
    { x: 465, y: 215, w: 110, h: 18, kind: "obsidian", collapsible: true, shake: 0, respawn: 0, collapsed: false, baseX: 465, moveAmp: 60, moveSpeed: 1.5, phase: 0.7, dx: 0 },
    { x: 830, y: 428, w: 102, h: 36, kind: "floor" }
  ];

  // Four-node electrical bus layout used in Broken Obsidian level
  const brokenDcNodes = [
    { x: 48, y: 495, label: "+", kind: "source" },
    { x: 225, y: 495, label: "N1" },
    { x: 405, y: 495, label: "N2" },
    { x: 585, y: 495, label: "N3" },
    { x: 765, y: 495, label: "N4" },
    { x: 912, y: 495, label: "−", kind: "sink" }
  ];

  function activePlatforms() {
    if (mode === "bridge") return bridgePlatforms;
    if (mode === "broken" || mode === "expert") return brokenPlatforms;
    return platforms;
  }

  let tokens = [];
  // Rotating mechanical quarry rotors with distinct speeds & directions
  const rotors = [
    { x: 200, y: 386, r: 28, blades: 4, angle: 0, speed: 1.75, currentSpeed: 1.75, label: "SLOW" },
    { x: 480, y: 368, r: 34, blades: 5, angle: 0.6, speed: -2.65, currentSpeed: -2.65, label: "MED" },
    { x: 760, y: 386, r: 28, blades: 4, angle: 1.1, speed: 3.55, currentSpeed: 3.55, label: "FAST" }
  ];

  // Quarry checkpoints (save respawn position when touched)
  const checkpoints = [
    { x: 110, y: 428, active: false },
    { x: 855, y: 428, active: false }
  ];
  let spawnPoint = { x: W / 2 - 16, y: 360 };

  // Interactive brush contacts linked to each rotor
  const contacts = [
    { id: 0, keyLabel: "1", x: 112, y: 482, w: 46, h: 26, rotorIndex: 0, connected: true },
    { id: 1, keyLabel: "2", x: 457, y: 482, w: 46, h: 26, rotorIndex: 1, connected: true },
    { id: 2, keyLabel: "3", x: 802, y: 482, w: 46, h: 26, rotorIndex: 2, connected: true }
  ];

  // Connected electrical DC nodes (series path from + Source to - Sink)
  const dcNodes = [
    { x: 48, y: 495, label: "+", kind: "source" },
    { x: 135, y: 495, label: "N1", contactIndex: 0 },
    { x: 480, y: 495, label: "N2", contactIndex: 1 },
    { x: 825, y: 495, label: "N3", contactIndex: 2 },
    { x: 912, y: 495, label: "−", kind: "sink" }
  ];

  let dcActive = true;
  let dcFlowOffset = 0;
  let currentLevel = 1; // 0.0 to 1.0 smoothed for current meter readout

  // Periodic wind gust state (pushes lightweight tokens & nudges player)
  let windCycle = 0;
  let windActive = false;
  let windDir = 1; // 1 = right, -1 = left
  let windStreaks = Array.from({ length: 14 }, () => ({
    x: Math.random() * W,
    y: 40 + Math.random() * (LAVA_Y - 80),
    len: 35 + Math.random() * 55,
    speed: 280 + Math.random() * 180
  }));

  // Background distant ridge points
  const farRidge = [
    [0, 310], [85, 250], [175, 275], [270, 175], [355, 235],
    [455, 130], [545, 210], [640, 165], [735, 245], [840, 195],
    [960, 275]
  ];

  const midRidge = [
    [0, 360], [120, 305], [240, 340], [340, 265], [480, 320],
    [600, 255], [720, 315], [850, 280], [960, 345]
  ];

  const player = {
    x: W / 2 - 16,
    y: 360,
    w: 32,
    h: 46,
    vx: 0,
    vy: 0,
    speed: 310,
    accelGround: 2400,
    decelGround: 2600,
    accelAir: 1650,
    decelAir: 800,
    jumpForce: 585,
    fallGravityMult: 1.38,
    facing: 1,
    grounded: false,
    coyoteTimer: 0,
    health: 3,
    invuln: 0,
    swingTimer: 0,
    swingCooldown: 0
  };

  let crystals = [];
  let embers = [];
  let hazards = [];
  let particles = [];
  let hazardTimer = 1.6;

  function initAmbientEmbers() {
    embers = Array.from({ length: 34 }, () => ({
      x: Math.random() * W,
      y: Math.random() * LAVA_Y,
      r: 1.2 + Math.random() * 2.4,
      vy: 18 + Math.random() * 34,
      vx: (Math.random() - 0.5) * 18,
      alpha: 0.3 + Math.random() * 0.65
    }));
  }

  function spawnCrystalOnPlatform(plat) {
    const margin = 28;
    const cx = plat.x + margin + Math.random() * Math.max(10, plat.w - margin * 2);
    crystals.push({
      x: cx,
      y: plat.y,
      h: 34 + Math.random() * 14,
      w: 22,
      hp: 2,
      maxHp: 2,
      hue: Math.random() > 0.35 ? "cyan" : "violet",
      pulse: Math.random() * Math.PI * 2,
      hitFlash: 0
    });
  }

  function populateCrystals(count) {
    while (crystals.length < count) {
      const plat = platforms[Math.floor(Math.random() * platforms.length)];
      spawnCrystalOnPlatform(plat);
    }
  }

  function spawnGlassBurst(x, y, hue, amount) {
    const colors =
      hue === "cyan"
        ? ["#7be0ff", "#38bdf8", "#1e293b", "#e0f2fe"]
        : ["#c4b5fd", "#8b5cf6", "#1e1b2e", "#ede9fe"];

    for (let i = 0; i < amount; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 70 + Math.random() * 210;
      particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 90,
        size: 3 + Math.random() * 5,
        rot: Math.random() * Math.PI,
        vrot: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length],
        life: 0.45 + Math.random() * 0.45,
        maxLife: 0.9
      });
    }
  }

  function spawnLavaSpark(x, y) {
    for (let i = 0; i < 8; i++) {
      particles.push({
        x,
        y,
        vx: (Math.random() - 0.5) * 180,
        vy: -80 - Math.random() * 140,
        size: 2.5 + Math.random() * 3.5,
        rot: 0,
        vrot: 0,
        color: i % 2 === 0 ? "#ffb84d" : "#ff5722",
        life: 0.3 + Math.random() * 0.3,
        maxLife: 0.6
      });
    }
  }

  // Active helpers: tutorial (1 rotor/contact), timing (2 rotors/contacts), quarry (3)
  function activeRotors() {
    if (mode === "tutorial") return [rotors[1]];
    if (mode === "timing") return [rotors[0], rotors[2]];
    return rotors;
  }

  function activeContacts() {
    if (mode === "tutorial") return [contacts[1]];
    if (mode === "timing") return [contacts[0], contacts[2]];
    return contacts;
  }

  function activeDcNodes() {
    if (mode === "tutorial") return [dcNodes[0], dcNodes[2], dcNodes[4]];
    if (mode === "timing") return [dcNodes[0], dcNodes[1], dcNodes[3], dcNodes[4]];
    if (mode === "broken") return brokenDcNodes;
    return dcNodes;
  }

  function resetGame(nextMode = "quarry") {
    mode = nextMode;
    score = 0;
    wave = 1;
    hazardTimer = 1.6;
    hazards = [];
    particles = [];
    crystals = [];
    tokens = [];

    tutorialStep = 0;
    tutMoved = false;
    tutJumped = false;
    tutFlipped = false;
    tutMined = false;
    syncTimer = 0;
    inSurge = false;
    windCycle = 0;
    windActive = false;
    windDir = 1;

    player.x = mode === "tutorial" ? 180 : W / 2 - player.w / 2;
    player.y = 360;
    spawnPoint = { x: player.x, y: player.y };
    for (const cp of checkpoints) cp.active = false;
    player.vx = 0;
    player.vy = 0;
    player.facing = 1;
    player.grounded = false;
    player.coyoteTimer = 0;
    jumpBufferTimer = 0;
    dropThroughTimer = 0;
    player.health = 3;
    player.invuln = 0;
    player.swingTimer = 0;
    player.swingCooldown = 0;

    for (const c of contacts) c.connected = true;
    for (const r of rotors) r.currentSpeed = r.speed;
    for (const p of platforms) {
      if (p.collapsible) { p.collapsed = false; p.shake = 0; p.respawn = 0; }
    }
    for (const p of bridgePlatforms) {
      if (p.collapsible) { p.collapsed = false; p.shake = 0; p.respawn = 0; }
    }
    for (const p of brokenPlatforms) {
      if (p.collapsible) { p.collapsed = false; p.shake = 0; p.respawn = 0; }
    }

    if (mode === "tutorial") {
      crystals.push({
        x: 700,
        y: 428,
        h: 44,
        w: 24,
        hp: 1,
        maxHp: 1,
        hue: "cyan",
        pulse: 0,
        hitFlash: 0
      });
    } else if (mode === "bridge") {
      // Spawn lightweight collectible tokens across the missing-bridge gaps
      const tokenCoords = [
        [232, 365], [325, 370], [420, 355], [512, 370], [605, 355],
        [700, 370], [790, 365], [245, 270], [485, 232], [720, 270]
      ];
      tokens = tokenCoords.map(([x, y], i) => ({
        x, y, r: 9, bob: i * 0.7, collected: false
      }));
      // Spawn obsidian crystals on the upper stepping stones
      spawnCrystalOnPlatform(bridgePlatforms[5]);
      spawnCrystalOnPlatform(bridgePlatforms[6]);
      spawnCrystalOnPlatform(bridgePlatforms[7]);
    } else if (mode === "broken" || mode === "expert") {
      // Spawn obsidian crystals & tokens along the broken obsidian pathways
      spawnCrystalOnPlatform(brokenPlatforms[1]);
      spawnCrystalOnPlatform(brokenPlatforms[3]);
      spawnCrystalOnPlatform(brokenPlatforms[5]);
      tokens = [
        [264, 345], [432, 280], [608, 345], [786, 280], [520, 170]
      ].map(([x, y], i) => ({ x, y, r: 9, bob: i * 0.9, collected: false }));
    } else {
      populateCrystals(5);
    }
    updateHud();
  }

  function updateHud() {
    hudScore.textContent = String(score);
    hudWave.textContent = mode === "tutorial" ? "TUT" : mode === "timing" ? "L2" : mode === "bridge" ? "L3" : mode === "broken" ? "L4" : mode === "expert" ? "EXP" : String(wave);
    hudHealth.textContent = "♦ ".repeat(Math.max(0, player.health)).trim() || "—";
    const list = activeContacts();
    if (hudContacts) {
      const onCount = list.filter((c) => c.connected).length;
      hudContacts.textContent = `${onCount}/${list.length} ON`;
      hudContacts.style.color = onCount === list.length ? "#7be0ff" : onCount === 0 ? "#ff6b2b" : "#ffd166";
    }
    dcActive = list.every((c) => c.connected);
    if (hudDc) {
      hudDc.textContent = dcActive ? "ACTIVE" : "HALTED";
      hudDc.style.color = dcActive ? "#5eead4" : "#ff6b2b";
    }
  }

  function flipContact(index) {
    const contact = contacts[index];
    if (!contact) return;
    if (mode === "tutorial" && index !== 1) return;
    if (mode === "timing" && index === 1) return;
    contact.connected = !contact.connected;
    if (mode === "tutorial" && index === 1) {
      tutFlipped = true;
    }
    const rotor = rotors[contact.rotorIndex];
    spawnLavaSpark(contact.x + contact.w / 2, contact.y + contact.h / 2);
    if (rotor && contact.connected) {
      spawnLavaSpark(rotor.x, rotor.y);
    }
    updateHud();
  }

  function setState(next) {
    state = next;
    overlayStart.classList.toggle("visible", next === "title");
    overlayPause.classList.toggle("visible", next === "paused");
    overlayGameOver.classList.toggle("visible", next === "gameover");
    if (next === "gameover") {
      finalScoreEl.textContent = String(score);
    }
  }

  function triggerSwing() {
    if (state !== "playing" || player.swingCooldown > 0) return;
    player.swingTimer = 0.2;
    player.swingCooldown = 0.28;

    const hitX = player.facing === 1 ? player.x + player.w + 18 : player.x - 18;
    const hitY = player.y + player.h * 0.55;
    const reach = 52;

    for (let i = crystals.length - 1; i >= 0; i--) {
      const c = crystals[i];
      const dx = c.x - hitX;
      const dy = c.y - c.h * 0.5 - hitY;
      if (Math.hypot(dx, dy) <= reach) {
        c.hp -= 1;
        c.hitFlash = 0.14;
        spawnGlassBurst(c.x, c.y - c.h * 0.5, c.hue, 7);
        shakeTime = 0.08;

        if (c.hp <= 0) {
          const bonus = mode === "timing" && dcActive ? 20 : 10;
          score += bonus;
          wave = 1 + Math.floor(score / 60);
          spawnGlassBurst(c.x, c.y - c.h * 0.5, c.hue, 16);
          crystals.splice(i, 1);
          if (mode === "tutorial") {
            tutMined = true;
          } else {
            populateCrystals(Math.min(7, 4 + Math.floor(wave / 2)));
          }
          updateHud();
        }
        break;
      }
    }
  }

  function damagePlayer() {
    if (player.invuln > 0 || state !== "playing") return;
    player.health -= 1;
    player.invuln = 1.25;
    shakeTime = 0.18;
    updateHud();
    if (player.health <= 0) {
      setState("gameover");
    }
  }

  function update(dt) {
    worldTime += dt;
    if (shakeTime > 0) shakeTime = Math.max(0, shakeTime - dt);

    // Ambient embers move in every state so the quarry feels alive
    for (const e of embers) {
      e.y -= e.vy * dt;
      e.x += Math.sin(worldTime * 1.6 + e.r) * 14 * dt + e.vx * dt;
      if (e.y < -10) {
        e.y = LAVA_Y;
        e.x = Math.random() * W;
      }
      if (e.x < -10) e.x = W + 10;
      if (e.x > W + 10) e.x = -10;
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 420 * dt;
      p.rot += p.vrot * dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    for (const c of crystals) {
      c.pulse += dt * 3;
      if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt);
    }

    // Advance direct current pulse animation only when circuit is valid
    dcActive = activeContacts().every((c) => c.connected);
    const targetCurrent = dcActive ? (inSurge ? 1.0 : 0.88) : 0;
    currentLevel += (targetCurrent - currentLevel) * Math.min(1, dt * 4.5);
    if (dcActive) {
      dcFlowOffset = (dcFlowOffset + dt * 95) % 40;
    }

    // Periodic wind gusts (active for 2.2s every 6s, alternating direction)
    if (state === "playing" && mode !== "tutorial") {
      windCycle = (windCycle + dt) % 6.0;
      const wasActive = windActive;
      windActive = windCycle >= 3.8;
      if (windActive && !wasActive) {
        // Strictly alternating wind direction for rhythmic jump challenges
        windDir *= -1;
      }
    } else {
      windActive = false;
    }

    if (windActive) {
      // Animate wind streaks across the quarry
      for (const s of windStreaks) {
        s.x += s.speed * windDir * dt;
        if (s.x > W + 80) s.x = -80;
        if (s.x < -80) s.x = W + 80;
      }
      // Push lightweight collectible tokens horizontally
      for (const t of tokens) {
        if (t.collected) continue;
        t.x = Math.max(40, Math.min(W - 40, t.x + windDir * 64 * dt));
      }
    }

    // Apply stronger wind nudge on the player (unguarded edges require careful movement)
    if (windActive && state === "playing") {
      player.x = Math.max(16, Math.min(W - 16 - player.w, player.x + windDir * 98 * dt));
    }

    // Timing mode surge cycle (gentle difficulty bump)
    if (mode === "timing" && state === "playing") {
      syncTimer = (syncTimer + dt) % 5.0;
      inSurge = syncTimer >= 3.5;
    } else {
      inSurge = false;
    }

    // Update moving platforms (smooth horizontal oscillation)
    for (const plat of activePlatforms()) {
      if (plat.moveAmp) {
        const nextX = plat.baseX + Math.sin(worldTime * plat.moveSpeed + plat.phase) * plat.moveAmp;
        plat.dx = nextX - plat.x;
        plat.x = nextX;
      }
    }

    // Rotate mechanical rotors smoothly based on their brush contact state
    for (const r of activeRotors()) {
      const idx = rotors.indexOf(r);
      const linked = contacts.find((c) => c.rotorIndex === idx);
      const waveSpeedMult = 1 + Math.min(0.45, (wave - 1) * 0.08);
      const speedMult = (mode === "timing" && inSurge ? 1.28 : 1) * waveSpeedMult;
      const targetSpeed = linked && !linked.connected ? 0 : r.speed * speedMult;
      r.currentSpeed += (targetSpeed - r.currentSpeed) * Math.min(1, dt * 6);
      r.angle += r.currentSpeed * dt;
    }

    if (state !== "playing") return;

    // Player horizontal input with smooth acceleration & air control
    let move = 0;
    if (keys.ArrowLeft || keys.KeyA) move -= 1;
    if (keys.ArrowRight || keys.KeyD) move += 1;

    const targetVx = move * player.speed;
    const accel = player.grounded
      ? (move !== 0 ? player.accelGround : player.decelGround)
      : (move !== 0 ? player.accelAir : player.decelAir);

    if (player.vx < targetVx) {
      player.vx = Math.min(targetVx, player.vx + accel * dt);
    } else if (player.vx > targetVx) {
      player.vx = Math.max(targetVx, player.vx - accel * dt);
    }
    if (move !== 0) {
      player.facing = move;
      if (mode === "tutorial") tutMoved = true;
    }

    // Drop through elevated one-way ledges with S / ArrowDown
    if (dropThroughTimer > 0) dropThroughTimer = Math.max(0, dropThroughTimer - dt);
    if ((keys.KeyS || keys.ArrowDown) && player.grounded && player.y + player.h < 426) {
      dropThroughTimer = 0.22;
      player.grounded = false;
      player.coyoteTimer = 0;
      player.y += 4;
    }

    // Coyote time & jump buffer for responsive jumping
    if (player.grounded) {
      player.coyoteTimer = 0.12;
    } else {
      player.coyoteTimer = Math.max(0, player.coyoteTimer - dt);
    }

    if (jumpBufferTimer > 0) {
      jumpBufferTimer = Math.max(0, jumpBufferTimer - dt);
      if (player.coyoteTimer > 0) {
        player.vy = -player.jumpForce;
        player.grounded = false;
        player.coyoteTimer = 0;
        jumpBufferTimer = 0;
        if (mode === "tutorial") tutJumped = true;
      }
    }

    if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
    if (player.swingCooldown > 0) player.swingCooldown = Math.max(0, player.swingCooldown - dt);
    if (player.invuln > 0) player.invuln = Math.max(0, player.invuln - dt);

    // Apply gravity (snappier on descent for crisp jump feel)
    const gravMult = player.vy > 0 ? player.fallGravityMult : 1;
    player.vy = Math.min(920, player.vy + GRAVITY * gravMult * dt);

    // Horizontal movement & quarry boundary clamping
    player.x += player.vx * dt;
    if (player.x < 16) {
      player.x = 16;
      player.vx = 0;
    } else if (player.x + player.w > W - 16) {
      player.x = W - 16 - player.w;
      player.vx = 0;
    }

    // Vertical movement & platform collision detection
    const prevBottom = player.y + player.h;
    player.y += player.vy * dt;

    player.grounded = false;
    if (player.vy >= 0) {
      for (const plat of activePlatforms()) {
        if (plat.collapsed) continue;
        if (plat.kind !== "floor" && dropThroughTimer > 0) continue;
        const withinX = player.x + player.w > plat.x + 3 && player.x < plat.x + plat.w - 3;
        if (withinX && prevBottom <= plat.y + 10 && player.y + player.h >= plat.y) {
          player.y = plat.y - player.h;
          player.vy = 0;
          player.grounded = true;
          // Carry player smoothly with moving platforms
          if (plat.dx) {
            player.x = Math.max(16, Math.min(W - 16 - player.w, player.x + plat.dx));
          }
          // Trigger temporary collapse shake when standing on obsidian glass
          if (plat.collapsible && mode !== "tutorial" && plat.shake === 0) {
            plat.shake = 0.85;
          }
          break;
        }
      }
    }

    // Update collapsing platforms & shattering ground effects
    for (const plat of activePlatforms()) {
      if (!plat.collapsible) continue;
      if (plat.collapsed) {
        plat.respawn -= dt;
        if (plat.respawn <= 0) {
          plat.collapsed = false;
          plat.shake = 0;
        }
      } else if (plat.shake > 0) {
        plat.shake -= dt;
        if (plat.shake <= 0) {
          plat.collapsed = true;
          plat.respawn = 3.2;
          shakeTime = 0.14;
          spawnGlassBurst(plat.x + plat.w / 2, plat.y + plat.h / 2, "cyan", 18);
        }
      }
    }

    // Lava pit check (respawn at latest active checkpoint)
    if (player.y + player.h > LAVA_Y) {
      damagePlayer();
      player.x = spawnPoint.x;
      player.y = spawnPoint.y;
      player.vy = -180;
    }

    // Activate quarry checkpoints on touch
    for (const cp of checkpoints) {
      if (Math.hypot(cp.x - (player.x + player.w / 2), cp.y - 20 - (player.y + player.h / 2)) < 36) {
        if (!cp.active) {
          for (const other of checkpoints) other.active = false;
          cp.active = true;
          spawnPoint = { x: cp.x - player.w / 2, y: cp.y - player.h - 4 };
          spawnGlassBurst(cp.x, cp.y - 26, "cyan", 10);
        }
      }
    }

    // Spawn falling slag embers only in full quarry / challenge modes
    if (mode !== "tutorial") {
      hazardTimer -= dt;
      if (hazardTimer <= 0) {
        const baseInterval = mode === "expert" ? 0.95 : 1.55;
        const interval = Math.max(0.42, baseInterval - (wave - 1) * 0.14);
        hazardTimer = interval;
        hazards.push({
          x: 60 + Math.random() * (W - 120),
          y: -18,
          r: 9 + Math.random() * 5,
          vy: 190 + wave * 28 + Math.random() * 70
        });
      }
    }

    // Track beginner tutorial step progression
    if (mode === "tutorial") {
      if (tutorialStep === 0 && tutMoved) tutorialStep = 1;
      else if (tutorialStep === 1 && tutJumped) tutorialStep = 2;
      else if (tutorialStep === 2 && tutFlipped) tutorialStep = 3;
      else if (tutorialStep === 3 && tutMined) tutorialStep = 4;
    }

    for (let i = hazards.length - 1; i >= 0; i--) {
      const h = hazards[i];
      h.y += h.vy * dt;

      // Player hit check
      const px = player.x + player.w / 2;
      const py = player.y + player.h / 2;
      if (Math.hypot(h.x - px, h.y - py) < h.r + 18) {
        spawnLavaSpark(h.x, h.y);
        hazards.splice(i, 1);
        damagePlayer();
        continue;
      }

      if (h.y > LAVA_Y + 8) {
        spawnLavaSpark(h.x, LAVA_Y);
        hazards.splice(i, 1);
      }
    }

    // Collect lightweight tokens on contact
    for (const t of tokens) {
      if (t.collected) continue;
      const ty = t.y + Math.sin(worldTime * 4 + t.bob) * 5;
      if (Math.hypot(t.x - pcx, ty - pcy) < t.r + 20) {
        t.collected = true;
        score += 5;
        spawnGlassBurst(t.x, ty, "cyan", 8);
        updateHud();
      }
    }

    // Magnetic attraction (ON) / repulsion (OFF) forces from rotating machinery
    for (const r of activeRotors()) {
      const idx = rotors.indexOf(r);
      const linked = contacts.find((c) => c.rotorIndex === idx);
      const attract = !linked || linked.connected;
      const forceSign = attract ? 1 : -1;
      const range = r.r + 125;

      // Apply force to lightweight collectible tokens
      for (const t of tokens) {
        if (t.collected) continue;
        const dx = r.x - t.x;
        const dy = r.y - t.y;
        const dist = Math.hypot(dx, dy);
        if (dist > 14 && dist < range) {
          const strength = (1 - dist / range) * 65 * forceSign;
          t.x = Math.max(40, Math.min(W - 40, t.x + (dx / dist) * strength * dt));
          t.y = Math.max(60, Math.min(LAVA_Y - 24, t.y + (dy / dist) * strength * dt));
        }
      }

      // Gently nudge player when close to active attraction/repulsion field
      if (state === "playing" && mode !== "tutorial") {
        const pdx = r.x - pcx;
        const pdy = r.y - pcy;
        const pdist = Math.hypot(pdx, pdy);
        if (pdist > r.r + 18 && pdist < range * 0.72) {
          const pStrength = (1 - pdist / (range * 0.72)) * 42 * forceSign;
          player.x = Math.max(16, Math.min(W - 16 - player.w, player.x + (pdx / pdist) * pStrength * dt));
        }
      }
    }

    // Mechanical rotor interactions (knockback, sparks & damage)
    const pcx = player.x + player.w / 2;
    const pcy = player.y + player.h / 2;
    for (const r of activeRotors()) {
      if (Math.abs(r.currentSpeed) < 0.25) continue;
      const dx = pcx - r.x;
      const dy = pcy - r.y;
      const dist = Math.hypot(dx, dy);
      if (dist < r.r + 16) {
        const nx = dist > 0.001 ? dx / dist : 0;
        const ny = dist > 0.001 ? dy / dist : -1;
        player.vx = nx * 360;
        player.vy = Math.min(-260, ny * 320);
        player.grounded = false;
        spawnLavaSpark(r.x + nx * r.r, r.y + ny * r.r);
        damagePlayer();
        break;
      }
    }
  }

  function drawRidge(points, color, baseY) {
    ctx.beginPath();
    ctx.moveTo(points[0][0], baseY);
    for (const [x, y] of points) ctx.lineTo(x, y);
    ctx.lineTo(points[points.length - 1][0], baseY);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawBackground() {
    // Smoky volcanic sky gradient
    const sky = ctx.createLinearGradient(0, 0, 0, LAVA_Y);
    sky.addColorStop(0, "#120c14");
    sky.addColorStop(0.45, "#24131c");
    sky.addColorStop(0.82, "#4a1f1b");
    sky.addColorStop(1, "#853118");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);

    // Distant caldera glow
    const glow = ctx.createRadialGradient(455, 195, 20, 455, 195, 260);
    glow.addColorStop(0, "rgba(255, 128, 48, 0.35)");
    glow.addColorStop(1, "rgba(255, 80, 20, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);

    // Layered 2D volcanic ridges
    drawRidge(farRidge, "#1b1116", LAVA_Y);
    drawRidge(midRidge, "#150e12", LAVA_Y);

    // Subtle magma fissure lines in background cliff
    ctx.save();
    ctx.strokeStyle = "rgba(255, 112, 43, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(340, 268);
    ctx.lineTo(352, 310);
    ctx.lineTo(338, 355);
    ctx.lineTo(350, 420);
    ctx.moveTo(600, 258);
    ctx.lineTo(612, 315);
    ctx.lineTo(598, 368);
    ctx.lineTo(610, 420);
    ctx.stroke();
    ctx.restore();

    // Ambient rising embers
    for (const e of embers) {
      ctx.fillStyle = `rgba(255, 175, 85, ${e.alpha})`;
      ctx.beginPath();
      ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawPlatforms() {
    for (const p of activePlatforms()) {
      if (p.collapsed) {
        // Faint dashed outline showing where shattered platform will reform
        ctx.save();
        ctx.strokeStyle = "rgba(123, 224, 255, 0.25)";
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(p.x, p.y, p.w, p.h);
        ctx.restore();
        continue;
      }

      const jx = p.shake > 0 ? (Math.random() - 0.5) * 5 : 0;
      const jy = p.shake > 0 ? (Math.random() - 0.5) * 3 : 0;
      ctx.save();
      ctx.translate(jx, jy);

      // Base basalt slab
      ctx.fillStyle = p.shake > 0 ? "#4a2530" : p.kind === "obsidian" ? "#1c1f2e" : "#221a1d";
      ctx.fillRect(p.x, p.y, p.w, p.h);

      // Faceted top edge
      ctx.fillStyle = p.shake > 0 ? "#ff6b2b" : p.kind === "obsidian" ? "#4cc9f0" : "#5e433a";
      ctx.fillRect(p.x, p.y, p.w, 4);

      // Subtle diagonal 2D glass/rock facets
      ctx.strokeStyle =
        p.kind === "obsidian"
          ? "rgba(123, 224, 255, 0.25)"
          : "rgba(255, 160, 100, 0.14)";
      ctx.lineWidth = 1.5;
      for (let x = p.x + 24; x < p.x + p.w - 16; x += 38) {
        ctx.beginPath();
        ctx.moveTo(x, p.y + 4);
        ctx.lineTo(x - 10, p.y + p.h);
        ctx.stroke();
      }

      // Outline
      ctx.strokeStyle = p.kind === "obsidian" ? "#2f3d59" : "#3a2926";
      ctx.strokeRect(p.x, p.y, p.w, p.h);
      ctx.restore();
    }
  }

  function drawDirectCurrentCircuit() {
    const nodes = activeDcNodes();
    const list = activeContacts();

    // Draw series DC bus segments between consecutive electrical nodes
    for (let i = 0; i < nodes.length - 1; i++) {
      const a = nodes[i];
      const b = nodes[i + 1];
      const segPowered =
        dcActive ||
        i === 0 ||
        (mode === "quarry" && i === 1 && list[0].connected) ||
        (mode === "quarry" && i === 2 && list[0].connected && list[1].connected);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.strokeStyle = segPowered ? "rgba(94, 234, 212, 0.45)" : "rgba(120, 75, 70, 0.4)";
      ctx.lineWidth = 4;
      ctx.stroke();

      // Animated DC energy dashes when full circuit is complete
      if (dcActive) {
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([10, 30]);
        ctx.lineDashOffset = -dcFlowOffset;
        ctx.stroke();
      }
      ctx.restore();
    }

    // Draw DC source (+) and sink (−) terminal nodes
    for (const node of nodes) {
      if (node.kind !== "source" && node.kind !== "sink") continue;
      const energized = node.kind === "source" || dcActive;
      ctx.save();
      ctx.fillStyle = energized ? "rgba(94, 234, 212, 0.25)" : "rgba(255, 107, 43, 0.12)";
      ctx.beginPath();
      ctx.arc(node.x, node.y, 16, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = energized ? "#11333b" : "#2b1717";
      ctx.beginPath();
      ctx.arc(node.x, node.y, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = energized ? "#5eead4" : "#ff6b2b";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = "700 13px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillStyle = energized ? "#ffd166" : "#ff8a65";
      ctx.fillText(node.label, node.x, node.y + 0.5);
      ctx.restore();
    }
  }

  function drawBrushContacts() {
    for (const c of activeContacts()) {
      const r = rotors[c.rotorIndex];
      const cx = c.x + c.w / 2;
      const cy = c.y + c.h / 2;

      // Conduit line linking brush contact to its rotor (hidden/faded in hard waves when OFF)
      const hideLine = !c.connected && (mode === "broken" || wave >= 3);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, c.y);
      ctx.lineTo(r.x, r.y);
      if (c.connected) {
        ctx.strokeStyle = "#5eead4";
        ctx.lineWidth = 2.5;
        ctx.setLineDash([8, 6]);
        ctx.lineDashOffset = -worldTime * 36;
      } else {
        ctx.strokeStyle = hideLine ? "rgba(180, 120, 100, 0.08)" : "rgba(180, 120, 100, 0.35)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 8]);
      }
      ctx.stroke();
      ctx.restore();

      // Contact housing
      ctx.fillStyle = c.connected ? "#163038" : "#2b1919";
      ctx.fillRect(c.x, c.y, c.w, c.h);
      ctx.strokeStyle = c.connected ? "#5eead4" : "#ff6b2b";
      ctx.lineWidth = 2;
      ctx.strokeRect(c.x, c.y, c.w, c.h);

      // Flip lever arm inside the brush contact
      ctx.save();
      ctx.translate(cx, cy + 5);
      ctx.rotate(c.connected ? 0.55 : -0.55);
      ctx.strokeStyle = c.connected ? "#ffd166" : "#9e8e8a";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -14);
      ctx.stroke();
      ctx.fillStyle = c.connected ? "#7be0ff" : "#ff6b2b";
      ctx.beginPath();
      ctx.arc(0, -14, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Connection status label & hotkey
      ctx.save();
      ctx.font = "700 11px 'Segoe UI', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = c.connected ? "#7be0ff" : "#ff8a65";
      ctx.fillText(`[${c.keyLabel}] ${c.connected ? "ON" : "OFF"}`, cx, c.y + c.h + 14);
      ctx.restore();
    }
  }

  function drawRotors() {
    for (const r of activeRotors()) {
      ctx.save();
      ctx.translate(r.x, r.y);

      // Subtle dark mount ring + attraction (cyan) / repulsion (orange) field pulse
      const rIdx = rotors.indexOf(r);
      const linkedContact = contacts.find((c) => c.rotorIndex === rIdx);
      const isAttract = !linkedContact || linkedContact.connected;
      const pulseR = r.r + 14 + ((worldTime * 34) % 44);
      ctx.strokeStyle = isAttract
        ? "rgba(94, 234, 212, 0.22)"
        : "rgba(255, 107, 43, 0.26)";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(0, 0, pulseR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = "rgba(255, 148, 87, 0.25)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, r.r + 4, 0, Math.PI * 2);
      ctx.stroke();

      // Rotating blades
      ctx.rotate(r.angle);
      for (let i = 0; i < r.blades; i++) {
        ctx.save();
        ctx.rotate((Math.PI * 2 * i) / r.blades);
        ctx.fillStyle = "#3a3134";
        ctx.beginPath();
        ctx.moveTo(-5, -8);
        ctx.lineTo(5, -8);
        ctx.lineTo(8, -r.r);
        ctx.lineTo(0, -r.r - 6);
        ctx.lineTo(-4, -r.r);
        ctx.closePath();
        ctx.fill();

        // Glowing hot blade tip
        ctx.fillStyle = "#ff8533";
        ctx.fillRect(-3, -r.r - 2, 6, 6);
        ctx.restore();
      }

      // Mechanical hub
      ctx.fillStyle = "#221b1e";
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#d97706";
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Center rivet
      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }
  }

  function drawCheckpoints() {
    for (const cp of checkpoints) {
      ctx.save();
      ctx.fillStyle = "#3a3134";
      ctx.fillRect(cp.x - 2, cp.y - 42, 4, 42);
      ctx.fillStyle = cp.active ? "#5eead4" : "#8d7b74";
      ctx.beginPath();
      ctx.moveTo(cp.x + 2, cp.y - 42);
      ctx.lineTo(cp.x + 22, cp.y - 34);
      ctx.lineTo(cp.x + 2, cp.y - 26);
      ctx.closePath();
      ctx.fill();
      if (cp.active) {
        ctx.fillStyle = "rgba(94, 234, 212, 0.24)";
        ctx.beginPath();
        ctx.arc(cp.x + 6, cp.y - 34, 14, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawTokens() {
    for (const t of tokens) {
      if (t.collected) continue;
      const ty = t.y + Math.sin(worldTime * 4 + t.bob) * 5;
      ctx.save();
      ctx.fillStyle = "rgba(255, 209, 102, 0.25)";
      ctx.beginPath();
      ctx.arc(t.x, ty, t.r + 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffd166";
      ctx.strokeStyle = "#fff8dc";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(t.x, ty - t.r);
      ctx.lineTo(t.x + t.r * 0.78, ty);
      ctx.lineTo(t.x, ty + t.r);
      ctx.lineTo(t.x - t.r * 0.78, ty);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawCrystals() {
    for (const c of crystals) {
      const glowAlpha = 0.22 + Math.sin(c.pulse) * 0.08;
      const primary = c.hitFlash > 0 ? "#ffffff" : c.hue === "cyan" ? "#5eead4" : "#a78bfa";
      const dark = c.hue === "cyan" ? "#155e75" : "#4c1d95";
      const glow = c.hue === "cyan"
        ? `rgba(94, 234, 212, ${glowAlpha})`
        : `rgba(167, 139, 250, ${glowAlpha})`;

      // Soft aura
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(c.x, c.y - c.h * 0.5, 24, 0, Math.PI * 2);
      ctx.fill();

      // Main obsidian glass shard
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - c.h);
      ctx.lineTo(c.x + c.w * 0.55, c.y - c.h * 0.35);
      ctx.lineTo(c.x + c.w * 0.32, c.y);
      ctx.lineTo(c.x - c.w * 0.35, c.y);
      ctx.lineTo(c.x - c.w * 0.52, c.y - c.h * 0.42);
      ctx.closePath();
      ctx.fillStyle = dark;
      ctx.fill();

      // Bright inner facet
      ctx.beginPath();
      ctx.moveTo(c.x, c.y - c.h);
      ctx.lineTo(c.x + c.w * 0.18, c.y - c.h * 0.35);
      ctx.lineTo(c.x, c.y);
      ctx.lineTo(c.x - c.w * 0.42, c.y - c.h * 0.4);
      ctx.closePath();
      ctx.fillStyle = primary;
      ctx.fill();

      // Small side shard
      ctx.beginPath();
      ctx.moveTo(c.x + 12, c.y - c.h * 0.55);
      ctx.lineTo(c.x + 20, c.y - c.h * 0.18);
      ctx.lineTo(c.x + 10, c.y);
      ctx.lineTo(c.x + 4, c.y);
      ctx.closePath();
      ctx.fillStyle = dark;
      ctx.fill();
    }
  }

  function drawPlayer() {
    if (player.invuln > 0 && Math.floor(player.invuln * 14) % 2 === 0) return;

    const px = player.x;
    const py = player.y;

    ctx.save();
    // Body / quarry suit
    ctx.fillStyle = "#313742";
    ctx.fillRect(px + 4, py + 16, player.w - 8, player.h - 22);

    // Boots
    ctx.fillStyle = "#191518";
    ctx.fillRect(px + 4, py + player.h - 8, 10, 8);
    ctx.fillRect(px + player.w - 14, py + player.h - 8, 10, 8);

    // Helmet
    ctx.fillStyle = "#d97706";
    ctx.beginPath();
    ctx.arc(px + player.w / 2, py + 12, 12, Math.PI, 0);
    ctx.lineTo(px + player.w - 3, py + 16);
    ctx.lineTo(px + 3, py + 16);
    ctx.closePath();
    ctx.fill();

    // Headlamp visor
    const lampX = player.facing === 1 ? px + player.w - 8 : px + 8;
    ctx.fillStyle = "#fef08a";
    ctx.beginPath();
    ctx.arc(lampX, py + 11, 4, 0, Math.PI * 2);
    ctx.fill();

    // Pickaxe swing
    const handX = player.facing === 1 ? px + player.w - 4 : px + 4;
    const handY = py + 24;
    const swingAngle =
      player.swingTimer > 0
        ? (player.facing === 1 ? 0.9 : -0.9) * (1 - player.swingTimer / 0.2)
        : player.facing === 1
          ? -0.35
          : 0.35;

    ctx.translate(handX, handY);
    ctx.rotate(swingAngle);
    ctx.strokeStyle = "#8d6e63";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(player.facing * 26, -10);
    ctx.stroke();

    // Pickaxe blade
    ctx.strokeStyle = "#9be7ff";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(player.facing * 22, -20);
    ctx.lineTo(player.facing * 32, -2);
    ctx.stroke();
    ctx.restore();
  }

  function drawHazards() {
    for (const h of hazards) {
      ctx.fillStyle = "rgba(255, 87, 34, 0.3)";
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r + 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ff6b2b";
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#ffd166";
      ctx.beginPath();
      ctx.arc(h.x - h.r * 0.25, h.y - h.r * 0.25, h.r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawCurrentMeter() {
    const mx = W - 154;
    const my = 16;
    const mw = 138;
    const mh = 44;
    const amps = (currentLevel * 5.0).toFixed(1);

    ctx.save();
    ctx.fillStyle = "rgba(18, 13, 18, 0.84)";
    ctx.strokeStyle = dcActive ? "#5eead4" : "#ff6b2b";
    ctx.lineWidth = 1.5;
    ctx.fillRect(mx, my, mw, mh);
    ctx.strokeRect(mx, my, mw, mh);

    ctx.font = "700 10px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#b09d93";
    ctx.textAlign = "left";
    ctx.fillText("DC CURRENT", mx + 10, my + 14);

    ctx.font = "700 12px 'Segoe UI', sans-serif";
    ctx.fillStyle = dcActive ? "#ffd166" : "#ff8a65";
    ctx.textAlign = "right";
    ctx.fillText(`${amps} A`, mx + mw - 10, my + 14);

    // Bar gauge track
    ctx.fillStyle = "#2b1f22";
    ctx.fillRect(mx + 10, my + 24, mw - 20, 10);

    // Bar gauge fill
    const fillW = Math.max(0, (mw - 20) * currentLevel);
    ctx.fillStyle = dcActive ? (inSurge ? "#ff6b2b" : "#5eead4") : "#ff6b2b";
    ctx.fillRect(mx + 10, my + 24, fillW, 10);
    ctx.restore();
  }

  function drawWindGusts() {
    if (!windActive) return;
    ctx.save();
    ctx.strokeStyle = "rgba(224, 242, 254, 0.32)";
    ctx.lineWidth = 2;
    for (const s of windStreaks) {
      ctx.beginPath();
      ctx.moveTo(s.x, s.y);
      ctx.lineTo(s.x + s.len * windDir, s.y);
      ctx.stroke();
    }

    // Compact wind direction indicator
    ctx.fillStyle = "rgba(18, 13, 18, 0.82)";
    ctx.strokeStyle = "#7be0ff";
    ctx.lineWidth = 1.5;
    ctx.fillRect(W / 2 - 90, H - 34, 180, 24);
    ctx.strokeRect(W / 2 - 90, H - 34, 180, 24);
    ctx.font = "700 11px 'Segoe UI', sans-serif";
    ctx.fillStyle = "#e0f2fe";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(windDir === 1 ? "WIND GUST  →" : "←  WIND GUST", W / 2, H - 22);
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.7);
      ctx.restore();
    }
  }

  function drawLavaPool() {
    const lavaGrad = ctx.createLinearGradient(0, LAVA_Y, 0, H);
    lavaGrad.addColorStop(0, "#ffb84d");
    lavaGrad.addColorStop(0.28, "#ff5722");
    lavaGrad.addColorStop(1, "#9a1d0c");
    ctx.fillStyle = lavaGrad;
    ctx.fillRect(0, LAVA_Y, W, H - LAVA_Y);

    // Animated crust ripples
    ctx.fillStyle = "rgba(255, 224, 130, 0.5)";
    for (let x = 0; x < W; x += 64) {
      const waveOffset = Math.sin(worldTime * 2.5 + x * 0.04) * 3;
      ctx.fillRect(x + 8, LAVA_Y + 4 + waveOffset, 32, 4);
    }
  }

  function drawTutorialBanner() {
    if (state !== "playing") return;
    if (mode === "timing") {
      ctx.save();
      ctx.fillStyle = "rgba(18, 13, 18, 0.84)";
      ctx.strokeStyle = inSurge ? "#ff6b2b" : "#5eead4";
      ctx.lineWidth = 1.5;
      ctx.fillRect(W / 2 - 220, 18, 440, 36);
      ctx.strokeRect(W / 2 - 220, 18, 440, 36);
      ctx.font = "600 13px 'Segoe UI', sans-serif";
      ctx.fillStyle = inSurge ? "#ff8a65" : "#7be0ff";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const label = inSurge
        ? "SURGE! Rotors sped up — flip [1] or [3] to stay safe"
        : "TIMING: Keep [1] & [3] ON for 2× DC shard bonus";
      ctx.fillText(label, W / 2, 36);
      ctx.restore();
      return;
    }
    if (mode !== "tutorial") return;
    const messages = [
      "Step 1/4: Move left & right using A / D or ← / →",
      "Step 2/4: Press W / ↑ / Space to jump over ledges",
      "Step 3/4: Flip brush contact [2] (key 2 or click) to halt DC & stop the rotor",
      "Step 4/4: Walk up to the cyan obsidian glass and press J or click to mine it",
      "Tutorial Complete! Press Enter to enter the full Quarry"
    ];
    const msg = messages[tutorialStep] || messages[0];

    ctx.save();
    ctx.fillStyle = "rgba(18, 13, 18, 0.86)";
    ctx.strokeStyle = tutorialStep === 4 ? "#5eead4" : "#ffd166";
    ctx.lineWidth = 1.5;
    ctx.fillRect(W / 2 - 270, 18, 540, 40);
    ctx.strokeRect(W / 2 - 270, 18, 540, 40);

    ctx.font = "600 14px 'Segoe UI', sans-serif";
    ctx.fillStyle = tutorialStep === 4 ? "#7be0ff" : "#fff5e6";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(msg, W / 2, 38);
    ctx.restore();
  }

  function render() {
    ctx.save();
    if (shakeTime > 0) {
      const dx = (Math.random() - 0.5) * 6;
      const dy = (Math.random() - 0.5) * 6;
      ctx.translate(dx, dy);
    }

    drawBackground();
    drawPlatforms();
    drawDirectCurrentCircuit();
    drawBrushContacts();
    drawRotors();
    drawCheckpoints();
    drawTokens();
    drawCrystals();
    drawPlayer();
    drawHazards();
    drawParticles();
    drawLavaPool();
    drawWindGusts();
    drawCurrentMeter();
    drawTutorialBanner();
    ctx.restore();
  }

  function loop(timestamp) {
    const dt = Math.min(0.05, (timestamp - lastTime) / 1000 || 0);
    lastTime = timestamp;

    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  // Input listeners
  window.addEventListener("keydown", (e) => {
    const isJumpKey = e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW";
    if (isJumpKey && !keys[e.code]) {
      jumpBufferTimer = 0.12;
    }
    keys[e.code] = true;
    if (e.code === "KeyJ" || e.code === "KeyE") triggerSwing();
    if (e.code === "Digit1") flipContact(0);
    if (e.code === "Digit2") flipContact(1);
    if (e.code === "Digit3") flipContact(2);
    // Synchronized brush flip for the two independent rotor systems (System A: [1], System B: [3])
    if (e.code === "KeyQ") {
      if (mode === "tutorial") {
        flipContact(1);
      } else {
        flipContact(0);
        flipContact(2);
      }
    }
    if (e.code === "Enter" && mode === "tutorial" && tutorialStep === 4) {
      resetGame("quarry");
      setState("playing");
    }
    if (e.code === "KeyP" && (state === "playing" || state === "paused")) {
      setState(state === "playing" ? "paused" : "playing");
    }
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.code)) {
      e.preventDefault();
    }
  });

  window.addEventListener("keyup", (e) => {
    keys[e.code] = false;
    const isJumpKey = e.code === "Space" || e.code === "ArrowUp" || e.code === "KeyW";
    if (isJumpKey && player.vy < -180) {
      // Variable jump height when releasing jump early
      player.vy *= 0.55;
    }
  });

  canvas.addEventListener("mousedown", (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = ((e.clientX - rect.left) / rect.width) * W;
    const my = ((e.clientY - rect.top) / rect.height) * H;

    // Check if player clicked any active brush contact switch
    for (let i = 0; i < contacts.length; i++) {
      if (mode === "tutorial" && i !== 1) continue;
      const c = contacts[i];
      if (mx >= c.x - 6 && mx <= c.x + c.w + 6 && my >= c.y - 6 && my <= c.y + c.h + 18) {
        flipContact(i);
        return;
      }
    }

    triggerSwing();
  });

  btnStart.addEventListener("click", () => {
    resetGame("quarry");
    setState("playing");
  });

  if (btnTutorial) {
    btnTutorial.addEventListener("click", () => {
      resetGame("tutorial");
      setState("playing");
    });
  }

  if (btnTiming) {
    btnTiming.addEventListener("click", () => {
      resetGame("timing");
      setState("playing");
    });
  }

  if (btnBridge) {
    btnBridge.addEventListener("click", () => {
      resetGame("bridge");
      setState("playing");
    });
  }

  if (btnBroken) {
    btnBroken.addEventListener("click", () => {
      resetGame("broken");
      setState("playing");
    });
  }

  if (btnExpert) {
    btnExpert.addEventListener("click", () => {
      resetGame("expert");
      setState("playing");
    });
  }

  btnResume.addEventListener("click", () => {
    setState("playing");
  });

  btnRestart.addEventListener("click", () => {
    resetGame(mode);
    setState("playing");
  });

  // Boot
  initAmbientEmbers();
  populateCrystals(5);
  updateHud();
  requestAnimationFrame(loop);
})();
