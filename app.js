/* ==========================================================================
   Noor ❤️ Azeem — Midnight Blossoms 3D Scroll & Particle Engine
   - Progressive 158-frame preloader with sub-frame crossfade blending
   - Piecewise scroll curve with Tower-center pause dwell zone
   - Real-time 3D-projected faceted crystals & multi-depth sakura petals
   - Subtle cursor/touch 3D parallax & optional Web Audio ambient chimes
   ========================================================================== */

(() => {
  "use strict";

  const TOTAL_FRAMES = 158;
  const FRAME_PATH = (idx) => `frames/frame-${String(idx).padStart(3, "0")}.jpg`;
  const PRIORITY_FRAMES = [1, 4, 8, 12, 20, 32, 46, 60, 68, 74, 80, 86, 98, 115, 132, 146, 158];

  const seqCanvas = document.getElementById("sequenceCanvas");
  const seqCtx = seqCanvas.getContext("2d", { alpha: false });
  const backCanvas = document.getElementById("depthBackCanvas");
  const backCtx = backCanvas.getContext("2d");
  const frontCanvas = document.getElementById("depthFrontCanvas");
  const frontCtx = frontCanvas.getContext("2d");

  const curtain = document.getElementById("openingCurtain");
  const stageEl = document.querySelector(".stage");
  const loaderProgress = document.getElementById("loaderProgress");
  const scene1 = document.getElementById("scene1");
  const scene2 = document.getElementById("scene2");
  const scene3 = document.getElementById("scene3");
  const railDots = Array.from(document.querySelectorAll(".rail-dot"));
  const scrollJumpBtns = Array.from(document.querySelectorAll("[data-scroll-target]"));
  const storyWraps = Array.from(document.querySelectorAll(".story-3d-wrap"));

  const frames = new Array(TOTAL_FRAMES + 1).fill(null);
  const frameReady = new Array(TOTAL_FRAMES + 1).fill(false);

  const state = {
    width: window.innerWidth,
    height: window.innerHeight,
    dpr: Math.min(window.devicePixelRatio || 1, 2),
    targetScroll: 0,
    smoothScroll: 0,
    introProgress: 0,
    introStart: null,
    curtainDismissed: false,
    mouseX: 0,
    mouseY: 0,
    smoothMouseX: 0,
    smoothMouseY: 0,
    scrollVelocity: 0,
    lastFrameIndex: -1,
    reducedMotion: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  };

  /* ------------------------------------------------------------------------
     Viewport Sizing
     ------------------------------------------------------------------------ */
  function resizeAll() {
    state.width = window.innerWidth;
    state.height = window.innerHeight;
    state.dpr = Math.min(window.devicePixelRatio || 1, 2);

    [seqCanvas, backCanvas, frontCanvas].forEach((canvas) => {
      canvas.width = Math.floor(state.width * state.dpr);
      canvas.height = Math.floor(state.height * state.dpr);
    });
  }

  window.addEventListener("resize", resizeAll, { passive: true });
  resizeAll();

  /* ------------------------------------------------------------------------
     Progressive Frame Preloading
     ------------------------------------------------------------------------ */
  let priorityLoaded = 0;

  function dismissCurtain() {
    if (state.curtainDismissed) return;
    state.curtainDismissed = true;
    state.introStart = performance.now();
    curtain.classList.add("is-hidden");
  }

  function loadSingleFrame(index, isPriority = false) {
    return new Promise((resolve) => {
      if (frames[index]) {
        resolve();
        return;
      }
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        frames[index] = img;
        frameReady[index] = true;
        if (isPriority) {
          priorityLoaded++;
          const pct = Math.min(100, Math.round((priorityLoaded / PRIORITY_FRAMES.length) * 100));
          loaderProgress.style.width = `${pct}%`;
          if (priorityLoaded >= Math.min(8, PRIORITY_FRAMES.length) && frameReady[1]) {
            dismissCurtain();
          }
        }
        resolve();
      };
      img.onerror = () => resolve();
      img.src = FRAME_PATH(index);
    });
  }

  async function preloadSequence() {
    // Safety cap so the opening curtain never stalls on slow connections
    setTimeout(dismissCurtain, 1400);

    await Promise.all(PRIORITY_FRAMES.map((idx) => loadSingleFrame(idx, true)));
    dismissCurtain();

    // Wait for window load + brief idle breath before streaming remaining frames
    if (document.readyState !== "complete") {
      await new Promise((resolve) => window.addEventListener("load", resolve, { once: true }));
    }

    const remaining = [];
    for (let i = 1; i <= TOTAL_FRAMES; i++) {
      if (!frames[i]) remaining.push(i);
    }

    const BATCH_SIZE = 6;
    for (let i = 0; i < remaining.length; i += BATCH_SIZE) {
      const batch = remaining.slice(i, i + BATCH_SIZE);
      await Promise.all(batch.map((idx) => loadSingleFrame(idx, false)));
    }
  }

  /* ------------------------------------------------------------------------
     Scroll Mapping (with Center Tower Pause Zone)
     ------------------------------------------------------------------------ */
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  function getScrollProgress() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return Math.min(1, Math.max(0, window.scrollY / maxScroll));
  }

  function progressToFrame(p, introFrame) {
    // 0.00 -> 0.28 : Climb from opening cherry blossoms into the center tower & moon
    // 0.28 -> 0.64 : Center pause dwell zone (frames 68 -> 84, silky slow motion)
    // 0.64 -> 1.00 : Wide cinematic pull-back to centered Tokyo Tower skyline finale (84 -> 158)
    if (p <= 0.28) {
      const t = easeOutCubic(p / 0.28);
      return introFrame + (68 - introFrame) * t;
    }
    if (p <= 0.64) {
      const t = (p - 0.28) / 0.36;
      return 68 + 16 * t;
    }
    const t = (p - 0.64) / 0.36;
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    return 84 + (TOTAL_FRAMES - 84) * eased;
  }

  function findNearestLoaded(target) {
    if (frameReady[target]) return frames[target];
    for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
      if (target - offset >= 1 && frameReady[target - offset]) return frames[target - offset];
      if (target + offset <= TOTAL_FRAMES && frameReady[target + offset]) return frames[target + offset];
    }
    return null;
  }

  function drawCoverImage(img, alpha, zoomScale, panX, panY) {
    if (!img) return;
    const cw = seqCanvas.width;
    const ch = seqCanvas.height;
    const imgRatio = img.width / img.height;
    const canvasRatio = cw / ch;

    let drawW;
    let drawH;
    if (canvasRatio > imgRatio) {
      drawW = cw * zoomScale;
      drawH = (cw / imgRatio) * zoomScale;
    } else {
      drawH = ch * zoomScale;
      drawW = ch * imgRatio * zoomScale;
    }

    const dx = (cw - drawW) * 0.5 + panX * cw;
    const dy = (ch - drawH) * 0.5 + panY * ch;

    seqCtx.globalAlpha = alpha;
    seqCtx.drawImage(img, dx, dy, drawW, drawH);
  }

  function renderSequenceFrame(frameFloat, timeSec) {
    const clamped = Math.min(TOTAL_FRAMES, Math.max(1, frameFloat));
    const lowIdx = Math.floor(clamped);
    const highIdx = Math.min(TOTAL_FRAMES, Math.ceil(clamped));
    const blend = clamped - lowIdx;

    const lowImg = findNearestLoaded(lowIdx);
    const highImg = findNearestLoaded(highIdx);
    if (!lowImg) return;

    // Gentle living 3D camera sway + cursor parallax
    const swayX = Math.sin(timeSec * 0.45) * 0.004;
    const swayY = Math.cos(timeSec * 0.35) * 0.003;
    const panX = swayX - state.smoothMouseX * 0.012;
    const panY = swayY - state.smoothMouseY * 0.009;
    const zoomScale = 1.04 + Math.sin(timeSec * 0.3) * 0.004;

    seqCtx.globalAlpha = 1;
    seqCtx.fillStyle = "#060412";
    seqCtx.fillRect(0, 0, seqCanvas.width, seqCanvas.height);

    drawCoverImage(lowImg, 1, zoomScale, panX, panY);
    if (highImg && highImg !== lowImg && blend > 0.02) {
      drawCoverImage(highImg, blend, zoomScale, panX, panY);
    }
    seqCtx.globalAlpha = 1;
  }

  /* ------------------------------------------------------------------------
     Scene Visibility & 3D Text Depth Parallax
     ------------------------------------------------------------------------ */
  function updateScenes(p) {
    const s1Active = p < 0.22;
    const s2Active = p >= 0.29 && p <= 0.61;
    const s3Active = p >= 0.77;

    scene1.classList.toggle("is-active", s1Active);
    scene2.classList.toggle("is-active", s2Active);
    scene3.classList.toggle("is-active", s3Active);
    if (stageEl) {
      stageEl.classList.toggle("is-right-text", s2Active || s3Active);
    }

    const activeIdx = s3Active ? 2 : s2Active ? 1 : 0;
    railDots.forEach((dot, idx) => {
      dot.classList.toggle("is-active", idx === activeIdx);
    });

    if (!state.reducedMotion) {
      const rx = (-state.smoothMouseY * 4.2).toFixed(2);
      const ry = (state.smoothMouseX * 5.2).toFixed(2);
      const tx = (state.smoothMouseX * 10).toFixed(2);
      const ty = (state.smoothMouseY * 7).toFixed(2);
      storyWraps.forEach((wrap) => {
        wrap.style.transform = `translate3d(${tx}px, ${ty}px, 18px) rotateX(${rx}deg) rotateY(${ry}deg)`;
      });
    }
  }

  /* ------------------------------------------------------------------------
     3D Crystal Geometry & Live Falling Sakura Petals
     ------------------------------------------------------------------------ */
  const CRYSTAL_VERTS = [
    [0, -1.55, 0],     // 0: top apex
    [0.62, -0.25, 0],  // 1..6: upper ring
    [0.31, -0.25, 0.54],
    [-0.31, -0.25, 0.54],
    [-0.62, -0.25, 0],
    [-0.31, -0.25, -0.54],
    [0.31, -0.25, -0.54],
    [0.48, 0.35, 0],   // 7..12: lower ring
    [0.24, 0.35, 0.42],
    [-0.24, 0.35, 0.42],
    [-0.48, 0.35, 0],
    [-0.24, 0.35, -0.42],
    [0.24, 0.35, -0.42],
    [0, 1.45, 0],      // 13: bottom apex
  ];

  const CRYSTAL_FACES = [];
  for (let i = 0; i < 6; i++) {
    const next = (i + 1) % 6;
    CRYSTAL_FACES.push([0, 1 + i, 1 + next]);
    CRYSTAL_FACES.push([1 + i, 7 + i, 7 + next, 1 + next]);
    CRYSTAL_FACES.push([13, 7 + next, 7 + i]);
  }

  class Crystal3D {
    constructor(layer) {
      this.layer = layer; // "back" | "front"
      this.reset(true);
    }

    reset(initial = false) {
      const isFront = this.layer === "front";
      this.x = Math.random();
      this.y = initial ? Math.random() : -0.14;
      this.size = isFront ? 16 + Math.random() * 18 : 7 + Math.random() * 10;
      this.vx = (Math.random() - 0.5) * 0.00018;
      this.vy = isFront ? 0.00028 + Math.random() * 0.00025 : 0.00014 + Math.random() * 0.00016;
      this.rx = Math.random() * Math.PI * 2;
      this.ry = Math.random() * Math.PI * 2;
      this.rz = Math.random() * Math.PI * 2;
      this.vrx = (Math.random() - 0.5) * 0.012;
      this.vry = (Math.random() - 0.5) * 0.016;
      this.vrz = (Math.random() - 0.5) * 0.008;
      this.hue = Math.random() < 0.65 ? 328 : Math.random() < 0.5 ? 275 : 35; // Rose-quartz, amethyst, or champagne
      this.alpha = isFront ? 0.42 + Math.random() * 0.25 : 0.26 + Math.random() * 0.22;
      this.phase = Math.random() * Math.PI * 2;
    }

    update(dt, timeSec, scrollBoost) {
      const speedMul = 1 + Math.min(2.2, Math.abs(scrollBoost) * 18);
      this.x += this.vx * dt + Math.sin(timeSec * 0.6 + this.phase) * 0.00014;
      this.y += this.vy * dt * speedMul;
      this.rx += this.vrx * (dt / 16);
      this.ry += this.vry * (dt / 16);
      this.rz += this.vrz * (dt / 16);

      if (this.y > 1.15 || this.x < -0.15 || this.x > 1.15) {
        this.reset(false);
      }
    }

    draw(ctx, w, h, dpr) {
      const parallax = this.layer === "front" ? 28 : 10;
      const cx = this.x * w + state.smoothMouseX * parallax * dpr;
      const cy = this.y * h + state.smoothMouseY * parallax * dpr;
      const scale = this.size * dpr;

      const cosX = Math.cos(this.rx), sinX = Math.sin(this.rx);
      const cosY = Math.cos(this.ry), sinY = Math.sin(this.ry);
      const cosZ = Math.cos(this.rz), sinZ = Math.sin(this.rz);

      const transformed = CRYSTAL_VERTS.map(([vx, vy, vz]) => {
        // Rotate X
        let y1 = vy * cosX - vz * sinX;
        let z1 = vy * sinX + vz * cosX;
        // Rotate Y
        let x2 = vx * cosY + z1 * sinY;
        let z2 = -vx * sinY + z1 * cosY;
        // Rotate Z
        let x3 = x2 * cosZ - y1 * sinZ;
        let y3 = x2 * sinZ + y1 * cosZ;

        const persp = 4.2 / (4.2 - z2);
        return {
          x: cx + x3 * scale * persp,
          y: cy + y3 * scale * persp,
          z: z2,
          x3,
          y3,
          z3: z2,
        };
      });

      // Light vector from moon & pink tower glow
      const lx = -0.45, ly = -0.65, lz = 0.6;
      const faces = CRYSTAL_FACES.map((idxList) => {
        const p0 = transformed[idxList[0]];
        const p1 = transformed[idxList[1]];
        const p2 = transformed[idxList[2]];

        const ux = p1.x3 - p0.x3, uy = p1.y3 - p0.y3, uz = p1.z3 - p0.z3;
        const vx = p2.x3 - p0.x3, vy = p2.y3 - p0.y3, vz = p2.z3 - p0.z3;
        const nx = uy * vz - uz * vy;
        const ny = uz * vx - ux * vz;
        const nz = ux * vy - uy * vx;
        const nLen = Math.hypot(nx, ny, nz) || 1;
        const light = Math.max(0.1, (nx * lx + ny * ly + nz * lz) / nLen);

        let avgZ = 0;
        for (const i of idxList) avgZ += transformed[i].z;
        avgZ /= idxList.length;

        return { idxList, avgZ, light, nz: nz / nLen };
      });

      faces.sort((a, b) => a.avgZ - b.avgZ);

      ctx.save();
      ctx.lineJoin = "round";
      for (const f of faces) {
        if (f.nz < -0.15) continue;
        ctx.beginPath();
        f.idxList.forEach((vIdx, idx) => {
          const pt = transformed[vIdx];
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.closePath();

        const lum = Math.round(52 + f.light * 44);
        const sat = Math.round(70 + f.light * 25);
        ctx.fillStyle = `hsla(${this.hue}, ${sat}%, ${lum}%, ${this.alpha * (0.45 + f.light * 0.55)})`;
        ctx.fill();

        ctx.strokeStyle = `hsla(${this.hue}, 100%, 92%, ${this.alpha * (0.55 + f.light * 0.45)})`;
        ctx.lineWidth = Math.max(0.7, 0.95 * dpr);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  class SakuraPetal {
    constructor(layer) {
      this.layer = layer; // "back" | "front"
      this.reset(true);
    }

    reset(initial = false) {
      const isFront = this.layer === "front";
      this.x = Math.random() * 1.15 - 0.05;
      this.y = initial ? Math.random() : -0.08 - Math.random() * 0.15;
      this.size = isFront ? 9 + Math.random() * 10 : 4 + Math.random() * 6;
      this.vx = -0.00012 - Math.random() * 0.00024;
      this.vy = isFront ? 0.00042 + Math.random() * 0.00038 : 0.00022 + Math.random() * 0.00022;
      this.angle = Math.random() * Math.PI * 2;
      this.spin = (Math.random() - 0.5) * 0.032;
      this.tumble = Math.random() * Math.PI * 2;
      this.tumbleSpeed = 0.02 + Math.random() * 0.03;
      this.swayPhase = Math.random() * Math.PI * 2;
      this.alpha = isFront ? 0.58 + Math.random() * 0.34 : 0.42 + Math.random() * 0.38;
      this.tint = Math.random() < 0.55 ? "#ffb7d9" : Math.random() < 0.7 ? "#ffd9ec" : "#ff86c4";
    }

    update(dt, timeSec, scrollBoost) {
      const speedMul = 1 + Math.min(2.6, Math.abs(scrollBoost) * 24);
      this.x += (this.vx + Math.sin(timeSec * 1.1 + this.swayPhase) * 0.00018) * dt * speedMul;
      this.y += this.vy * dt * speedMul;
      this.angle += this.spin * (dt / 16);
      this.tumble += this.tumbleSpeed * (dt / 16);

      if (this.y > 1.12 || this.x < -0.14) {
        this.reset(false);
      }
    }

    draw(ctx, w, h, dpr) {
      const parallax = this.layer === "front" ? 22 : 8;
      const px = this.x * w + state.smoothMouseX * parallax * dpr;
      const py = this.y * h + state.smoothMouseY * parallax * dpr;
      const s = this.size * dpr;
      const squash = 0.45 + 0.55 * Math.abs(Math.cos(this.tumble));

      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(this.angle);
      ctx.scale(1, squash);
      ctx.globalAlpha = this.alpha;

      const grad = ctx.createLinearGradient(-s, -s, s, s);
      grad.addColorStop(0, "#fff2f8");
      grad.addColorStop(0.55, this.tint);
      grad.addColorStop(1, "rgba(255, 96, 174, 0.72)");
      ctx.fillStyle = grad;

      // Delicate notched cherry blossom petal shape
      ctx.beginPath();
      ctx.moveTo(0, s * 0.9);
      ctx.bezierCurveTo(-s * 0.95, s * 0.35, -s * 0.85, -s * 0.75, -s * 0.18, -s * 0.92);
      ctx.lineTo(0, -s * 0.68);
      ctx.lineTo(s * 0.18, -s * 0.92);
      ctx.bezierCurveTo(s * 0.85, -s * 0.75, s * 0.95, s * 0.35, 0, s * 0.9);
      ctx.closePath();
      ctx.fill();

      ctx.restore();
    }
  }

  class GlowMote {
    constructor() {
      this.reset(true);
    }

    reset(initial = false) {
      this.x = Math.random();
      this.y = initial ? Math.random() : 1.05;
      this.r = 0.9 + Math.random() * 1.8;
      this.vy = -(0.00005 + Math.random() * 0.00012);
      this.phase = Math.random() * Math.PI * 2;
      this.color = Math.random() < 0.6 ? "255, 198, 232" : "255, 228, 180";
    }

    update(dt, timeSec) {
      this.x += Math.sin(timeSec * 0.7 + this.phase) * 0.00008;
      this.y += this.vy * dt;
      if (this.y < -0.05) this.reset(false);
    }

    draw(ctx, w, h, dpr, timeSec) {
      const twinkle = 0.25 + 0.55 * (0.5 + 0.5 * Math.sin(timeSec * 2.1 + this.phase));
      ctx.fillStyle = `rgba(${this.color}, ${twinkle})`;
      ctx.beginPath();
      ctx.arc(this.x * w, this.y * h, this.r * dpr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Interactive cursor/touch sparkles
  const burstParticles = [];
  function spawnShimmer(clientX, clientY, count = 2) {
    if (state.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      burstParticles.push({
        x: (clientX / state.width) * frontCanvas.width,
        y: (clientY / state.height) * frontCanvas.height,
        vx: (Math.random() - 0.5) * 1.5 * state.dpr,
        vy: (-0.5 - Math.random() * 1.5) * state.dpr,
        life: 1,
        size: (2.5 + Math.random() * 3.5) * state.dpr,
        isDiamond: Math.random() < 0.5,
      });
    }
  }

  const backPetals = Array.from({ length: 24 }, () => new SakuraPetal("back"));
  const frontPetals = Array.from({ length: 16 }, () => new SakuraPetal("front"));
  const backCrystals = Array.from({ length: 7 }, () => new Crystal3D("back"));
  const frontCrystals = Array.from({ length: 5 }, () => new Crystal3D("front"));
  const motes = Array.from({ length: 34 }, () => new GlowMote());

  /* ------------------------------------------------------------------------
     Mouse, Touch & Navigation Events
     ------------------------------------------------------------------------ */
  let lastSparkleAt = 0;
  window.addEventListener(
    "pointermove",
    (e) => {
      state.mouseX = (e.clientX / state.width - 0.5) * 2;
      state.mouseY = (e.clientY / state.height - 0.5) * 2;
      const now = performance.now();
      if (now - lastSparkleAt > 55) {
        lastSparkleAt = now;
        spawnShimmer(e.clientX, e.clientY, 1);
      }
    },
    { passive: true }
  );

  window.addEventListener(
    "pointerdown",
    (e) => {
      spawnShimmer(e.clientX, e.clientY, 5);
    },
    { passive: true }
  );

  scrollJumpBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const targetRatio = parseFloat(btn.dataset.scrollTarget || "0");
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      window.scrollTo({
        top: Math.round(maxScroll * targetRatio),
        behavior: state.reducedMotion ? "auto" : "smooth",
      });
    });
  });

  /* ------------------------------------------------------------------------
     Optional Ethereal Web Audio Ambient Chimes (Zero external dependencies)
     ------------------------------------------------------------------------ */
  const soundBtn = document.getElementById("soundToggle");
  const soundLabel = document.getElementById("soundLabel");
  let audioCtx = null;
  let audioPlaying = false;
  let chimeTimer = null;
  let masterGain = null;

  function playCrystalNote(freq, duration = 3.2, vol = 0.06) {
    if (!audioCtx || !masterGain) return;
    const now = audioCtx.currentTime;
    const osc = audioCtx.createOscillator();
    const oscOver = audioCtx.createOscillator();
    const gain = audioCtx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(freq, now);
    oscOver.type = "triangle";
    oscOver.frequency.setValueAtTime(freq * 2, now);

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    const overGain = audioCtx.createGain();
    overGain.gain.value = 0.18;

    osc.connect(gain);
    oscOver.connect(overGain);
    overGain.connect(gain);
    gain.connect(masterGain);

    osc.start(now);
    oscOver.start(now);
    osc.stop(now + duration + 0.05);
    oscOver.stop(now + duration + 0.05);
  }

  function toggleAmbientSound() {
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AudioContext();
      masterGain = audioCtx.createGain();
      masterGain.gain.value = 0.7;
      masterGain.connect(audioCtx.destination);
    }

    if (audioPlaying) {
      audioPlaying = false;
      clearInterval(chimeTimer);
      soundBtn.classList.remove("is-playing");
      soundLabel.textContent = "Sound Off";
      if (masterGain) masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.2);
    } else {
      if (audioCtx.state === "suspended") audioCtx.resume();
      audioPlaying = true;
      soundBtn.classList.add("is-playing");
      soundLabel.textContent = "Sound On";
      masterGain.gain.setTargetAtTime(0.7, audioCtx.currentTime, 0.3);

      // Gentle dreamy F#m / Dmaj9 pentatonic notes
      const scale = [369.99, 440.0, 493.88, 554.37, 659.25, 739.99, 880.0];
      playCrystalNote(293.66, 4.2, 0.07);
      playCrystalNote(554.37, 3.6, 0.05);

      chimeTimer = setInterval(() => {
        if (!audioPlaying) return;
        const note = scale[Math.floor(Math.random() * scale.length)];
        playCrystalNote(note, 3.4, 0.055);
      }, 1500);
    }
  }

  soundBtn.addEventListener("click", toggleAmbientSound);

  /* ------------------------------------------------------------------------
     Main Animation Loop
     ------------------------------------------------------------------------ */
  let lastTime = performance.now();

  function tick(now) {
    const dt = Math.min(48, now - lastTime);
    lastTime = now;
    const timeSec = now * 0.001;

    // Smooth opening intro glide (frames 1 -> 12 on entry)
    let introFrame = 1;
    if (state.introStart !== null) {
      const elapsed = Math.min(1, (now - state.introStart) / 2600);
      state.introProgress = easeOutCubic(elapsed);
      introFrame = 1 + 11 * state.introProgress;
    }

    // Smooth scroll & mouse interpolation
    state.targetScroll = getScrollProgress();
    const prevSmooth = state.smoothScroll;
    state.smoothScroll += (state.targetScroll - state.smoothScroll) * 0.085;
    state.scrollVelocity = state.smoothScroll - prevSmooth;

    state.smoothMouseX += (state.mouseX - state.smoothMouseX) * 0.06;
    state.smoothMouseY += (state.mouseY - state.smoothMouseY) * 0.06;

    // 1. Render sequence frame
    const frameFloat = progressToFrame(state.smoothScroll, introFrame);
    renderSequenceFrame(frameFloat, timeSec);

    // 2. Update floating 3D scenes & typography
    updateScenes(state.smoothScroll);

    // 3. Render Back-depth petals, glow motes & 3D crystals
    const bw = backCanvas.width;
    const bh = backCanvas.height;
    backCtx.clearRect(0, 0, bw, bh);

    if (!state.reducedMotion) {
      for (const m of motes) {
        m.update(dt, timeSec);
        m.draw(backCtx, bw, bh, state.dpr, timeSec);
      }
      for (const c of backCrystals) {
        c.update(dt, timeSec, state.scrollVelocity);
        c.draw(backCtx, bw, bh, state.dpr);
      }
      for (const p of backPetals) {
        p.update(dt, timeSec, state.scrollVelocity);
        p.draw(backCtx, bw, bh, state.dpr);
      }
    }

    // 4. Render Front-depth bokeh petals, 3D crystals & interactive shimmer
    const fw = frontCanvas.width;
    const fh = frontCanvas.height;
    frontCtx.clearRect(0, 0, fw, fh);

    if (!state.reducedMotion) {
      for (const c of frontCrystals) {
        c.update(dt, timeSec, state.scrollVelocity);
        c.draw(frontCtx, fw, fh, state.dpr);
      }
      for (const p of frontPetals) {
        p.update(dt, timeSec, state.scrollVelocity);
        p.draw(frontCtx, fw, fh, state.dpr);
      }

      for (let i = burstParticles.length - 1; i >= 0; i--) {
        const bp = burstParticles[i];
        bp.x += bp.vx;
        bp.y += bp.vy;
        bp.life -= 0.025;
        if (bp.life <= 0) {
          burstParticles.splice(i, 1);
          continue;
        }
        frontCtx.save();
        frontCtx.translate(bp.x, bp.y);
        frontCtx.globalAlpha = bp.life * 0.85;
        frontCtx.fillStyle = bp.isDiamond ? "#ffd6ec" : "#ffe2b3";
        if (bp.isDiamond) {
          frontCtx.rotate(Math.PI / 4);
          frontCtx.fillRect(-bp.size * 0.5, -bp.size * 0.5, bp.size, bp.size);
        } else {
          frontCtx.beginPath();
          frontCtx.arc(0, 0, bp.size * 0.45, 0, Math.PI * 2);
          frontCtx.fill();
        }
        frontCtx.restore();
      }
    }

    requestAnimationFrame(tick);
  }

  preloadSequence();
  requestAnimationFrame(tick);
})();
