// 电鼓达人网页版：Canvas 鼓机、音色库、预设、音浪动画与后台事件。
(() => {
  "use strict";

  const W = 1180;
  const H = 680;
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  const KEY_ORDER = ["space", "a", "r", "e", "d", "f", "v", "j", "h", "k", "u", "i", "o", "l", "y", "t"];
  const KEY_LABEL = {
    space: "SPACE", a: "A", r: "R", e: "E", d: "D", f: "F", v: "V", j: "J", h: "H",
    k: "K", u: "U", i: "I", o: "O", l: "L", y: "Y", t: "T",
  };

  let soundNames = [
    "kick-classic.wav", "kick-big.wav", "kick.wav", "33645__mattybattyfenno__kick.wav",
    "26055__kicksandsnarescom__ks-industrykicks1promo01.wav",
    "snare.wav", "Snare - Breathe.wav", "snare-electro.wav", "snare_01.wav",
    "115352__dsman59__snare_ff.wav", "26062__kicksandsnarescom__ks-ruggedsnarespromo01.wav",
    "26029__kicksandsnarescom__ks-celebritysnares2promo01.wav",
    "44509__bantha-brain__sdis.wav", "clap.wav",
    "hihat.wav", "openhat.wav", "ride.wav", "crash.wav", "crash-noise.wav",
    "tom_low.wav", "tom_mid.wav", "tom_high.wav", "tom.wav",
  ];

  const SOUND_LABELS = {
    "kick-classic.wav": "经典底鼓",
    "kick-big.wav": "重型底鼓",
    "kick.wav": "轻底鼓",
    "33645__mattybattyfenno__kick.wav": "采样底鼓",
    "26055__kicksandsnarescom__ks-industrykicks1promo01.wav": "工业底鼓",
    "snare.wav": "标准军鼓",
    "Snare - Breathe.wav": "呼吸军鼓",
    "snare-electro.wav": "电子军鼓",
    "snare_01.wav": "亮面军鼓",
    "115352__dsman59__snare_ff.wav": "军鼓采样",
    "26062__kicksandsnarescom__ks-ruggedsnarespromo01.wav": "粗粝军鼓",
    "26029__kicksandsnarescom__ks-celebritysnares2promo01.wav": "军鼓串",
    "44509__bantha-brain__sdis.wav": "特殊打击",
    "clap.wav": "拍手",
    "hihat.wav": "闭合踩镲",
    "openhat.wav": "开放踩镲",
    "ride.wav": "叮叮镲",
    "crash.wav": "碎音镲",
    "crash-noise.wav": "噪声碎音",
    "tom_low.wav": "低音通鼓",
    "tom_mid.wav": "中音通鼓",
    "tom_high.wav": "高音通鼓",
    "tom.wav": "通用通鼓",
  };

  const C = {
    bgTop: "#f8fafc",
    bgBottom: "#e8eef6",
    panel: "#ffffff",
    border: "#d7e0ec",
    text: "#1f2937",
    muted: "#64748b",
    faint: "#94a3b8",
    blue: "#2563eb",
    blueSoft: "#dbeafe",
    purple: "#7c3aed",
    teal: "#0891b2",
    amber: "#d97706",
    pink: "#db2777",
    green: "#059669",
    red: "#dc2626",
    shadow: "rgba(15, 23, 42, 0.10)",
  };

  const FALLBACK_MAPPING = {
    space: "kick-classic.wav", a: "clap.wav", r: "snare.wav", e: "snare.wav",
    d: "Snare - Breathe.wav", f: "Snare - Breathe.wav", v: "snare-electro.wav",
    j: "hihat.wav", h: "hihat.wav", k: "openhat.wav", u: "tom_low.wav",
    i: "tom_mid.wav", o: "tom_high.wav", l: "ride.wav", y: "crash.wav", t: "crash-noise.wav",
  };

  const FALLBACK_CONFIG = {
    version: 1,
    revision: 0,
    keyboardActive: false,
    volume: 0.85,
    activePreset: "classic",
    selectedKey: "space",
    mapping: { ...FALLBACK_MAPPING },
    padGain: Object.fromEntries(KEY_ORDER.map((key) => [key, 1])),
    presets: [{ id: "classic", name: "经典原版", mapping: { ...FALLBACK_MAPPING } }],
  };

  let config = JSON.parse(JSON.stringify(FALLBACK_CONFIG));
  let backend = false;
  let audioCtx = null;
  let analyser = null;
  let timeData = null;
  let freqData = null;
  const BAR_COUNT = 44;
  const barLevels = new Float32Array(BAR_COUNT);
  const barImpulses = [];
  const soundBuffers = {};
  const fallbackAudios = new Set();
  const activeSources = new Set();

  let hitRegions = [];
  let padRects = {};
  let selectedKey = "space";
  let libraryPage = 0;
  let activeFilter = "all";
  let soundLibrary = { categories: [], sounds: [] };
  let soundMeta = {};
  let lastHit = null;
  let waves = [];
  let waveEnergy = 0;
  let hitCount = 0;
  let stopNotice = 0;
  let lastStop = null;
  const padFlash = {};
  let dragging = null;
  let saveTimer = null;
  let lastTs = 0;
  let focusOverride = null;

  function getAudioContext() {
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      audioCtx = new AC();
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 1024;
      analyser.smoothingTimeConstant = 0.5;
      analyser.connect(audioCtx.destination);
      timeData = new Uint8Array(analyser.fftSize);
      freqData = new Uint8Array(analyser.frequencyBinCount);
    }
    return audioCtx;
  }

  function ensureAudio() {
    const ctx = getAudioContext();
    if (ctx && ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function categoryForSound(filename) {
    if (soundMeta[filename]) return soundMeta[filename].category;
    const name = String(filename || "").toLowerCase();
    if (name.includes("kick")) return "kick";
    if (name.includes("snare") || name.includes("26029")) return "snare";
    if (name.includes("hihat") || name.includes("openhat")) return "hihat";
    if (name.includes("tom")) return "tom";
    if (name.includes("crash") || name.includes("ride")) return "cymbal";
    if (name.includes("clap")) return "clap";
    if (name.includes("metal") || name.includes("industrial") || name.includes("bang")) return "military";
    return "special";
  }

  function displayName(filename) {
    if (soundMeta[filename] && soundMeta[filename].label) return soundMeta[filename].label;
    return SOUND_LABELS[filename] || filename.replace(/\.wav$/i, "");
  }

  function colorForSound(filename) {
    const category = categoryForSound(filename);
    const colors = {
      kick: C.blue,
      snare: C.purple,
      hihat: C.teal,
      tom: C.amber,
      cymbal: C.pink,
      clap: C.pink,
      special: C.pink,
      military: C.red,
    };
    return colors[category] || C.pink;
  }

  function filteredSounds() {
    if (activeFilter === "all") return soundNames;
    return soundNames.filter((name) => categoryForSound(name) === activeFilter);
  }

  function setSoundLibrary(library) {
    if (!library || !Array.isArray(library.sounds)) return;
    soundLibrary = library;
    soundNames = library.sounds.map((item) => item.file);
    soundMeta = {};
    for (const item of library.sounds) soundMeta[item.file] = item;
  }

  function round(value, digits = 2) {
    const p = Math.pow(10, digits);
    return Math.round(value * p) / p;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function fitText(text, maxWidth) {
    const value = String(text);
    if (ctx.measureText(value).width <= maxWidth) return value;
    let lo = 0;
    let hi = value.length;
    while (lo < hi) {
      const mid = Math.floor((lo + hi + 1) / 2);
      if (ctx.measureText(value.slice(0, mid) + "…").width <= maxWidth) lo = mid;
      else hi = mid - 1;
    }
    return value.slice(0, lo) + "…";
  }

  function roundRectPath(x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  }

  function drawPanel(x, y, w, h) {
    ctx.save();
    ctx.shadowColor = C.shadow;
    ctx.shadowBlur = 14;
    ctx.shadowOffsetY = 5;
    roundRectPath(x, y, w, h, 14);
    ctx.fillStyle = C.panel;
    ctx.fill();
    ctx.restore();
    roundRectPath(x, y, w, h, 14);
    ctx.strokeStyle = C.border;
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  function drawButton(rect, label, options = {}) {
    const fill = options.fill || C.blue;
    const textColor = options.textColor || "#ffffff";
    const border = options.border || fill;
    ctx.save();
    roundRectPath(rect.x, rect.y, rect.w, rect.h, options.radius || 9);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = textColor;
    ctx.font = options.font || "600 14px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(fitText(label, rect.w - 14), rect.x + rect.w / 2, rect.y + rect.h / 2 + 0.5);
    ctx.restore();
    if (options.action) {
      hitRegions.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action: options.action, data: options.data });
    }
  }

  function drawSlider(rect, value, label, color, action) {
    ctx.save();
    ctx.fillStyle = C.muted;
    ctx.font = "12px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(label, rect.x, rect.y - 8);

    const trackY = rect.y + rect.h / 2 + 4;
    roundRectPath(rect.x, trackY - 4, rect.w, 8, 4);
    ctx.fillStyle = "#e2e8f0";
    ctx.fill();

    const filled = rect.w * clamp(value, 0, 1);
    if (filled > 0) {
      roundRectPath(rect.x, trackY - 4, filled, 8, 4);
      ctx.fillStyle = color;
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(rect.x + filled, trackY, 7, 0, Math.PI * 2);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = 2;
    ctx.strokeStyle = color;
    ctx.stroke();

    ctx.fillStyle = C.text;
    ctx.font = "600 12px Consolas, monospace";
    ctx.textAlign = "right";
    ctx.fillText(Math.round(value * 100) + "%", rect.x + rect.w + 34, rect.y - 8);
    ctx.restore();

    hitRegions.push({ x: rect.x - 8, y: rect.y - 14, w: rect.w + 50, h: rect.h + 24, action, data: { rect } });
  }

  function drawBackground() {
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, C.bgTop);
    grad.addColorStop(1, C.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.10)";
    ctx.lineWidth = 1;
    for (let x = 20; x < W; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 20; y < H; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHeader() {
    drawPanel(24, 18, 1132, 74);

    ctx.fillStyle = C.text;
    ctx.font = "700 24px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("电鼓达人", 44, 46);
    ctx.fillStyle = C.faint;
    ctx.font = "12px 'Microsoft YaHei', sans-serif";
    ctx.fillText("Web Drum Machine", 44, 68);

    const active = !!config.keyboardActive;
    roundRectPath(190, 32, 148, 34, 17);
    ctx.fillStyle = active ? "rgba(5, 150, 105, 0.12)" : "rgba(220, 38, 38, 0.10)";
    ctx.fill();
    ctx.fillStyle = active ? C.green : C.red;
    ctx.font = "600 13px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("键盘 " + (active ? "已启用" : "已禁用"), 264, 49);

    drawSlider({ x: 380, y: 42, w: 150, h: 10 }, config.volume, "主音量", C.blue, "volume");

    drawButton(
      { x: 610, y: 32, w: 112, h: 34 },
      active ? "F1 关闭" : "F1 开启",
      { fill: active ? C.green : C.blue, action: "toggle" }
    );
    drawButton({ x: 734, y: 32, w: 106, h: 34 }, "S 停止", { fill: C.red, action: "stop" });

    ctx.fillStyle = C.muted;
    ctx.font = "12px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("运行模式", 870, 38);
    ctx.fillStyle = backend ? C.green : C.amber;
    ctx.font = "600 12px 'Microsoft YaHei', sans-serif";
    ctx.fillText(backend ? "后台守护 · 最小化可用" : "纯网页 · 离线可用", 870, 61);
  }

  function drawPad(key, x, y, w, h) {
    const sound = config.mapping[key];
    const color = colorForSound(sound);
    const selected = key === selectedKey;
    const flash = padFlash[key] || 0;

    ctx.save();
    roundRectPath(x, y, w, h, 12);
    ctx.fillStyle = selected ? "#e0ecff" : "#f8fafc";
    ctx.fill();
    ctx.strokeStyle = selected ? C.blue : C.border;
    ctx.lineWidth = selected ? 2 : 1;
    ctx.stroke();

    roundRectPath(x, y, 6, h, 3);
    ctx.fillStyle = color;
    ctx.fill();

    if (flash > 0) {
      roundRectPath(x, y, w, h, 12);
      ctx.fillStyle = "rgba(37, 99, 235, " + (flash * 0.22).toFixed(3) + ")";
      ctx.fill();
    }

    ctx.fillStyle = C.text;
    ctx.font = "700 22px Consolas, monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(KEY_LABEL[key], x + 18, y + 26);

    ctx.fillStyle = C.muted;
    ctx.font = "12px 'Microsoft YaHei', sans-serif";
    ctx.fillText(fitText(displayName(sound), w - 30), x + 18, y + 52);

    const gain = config.padGain[key] || 1;
    ctx.fillStyle = "#e2e8f0";
    roundRectPath(x + 18, y + h - 13, w - 36, 4, 2);
    ctx.fill();
    ctx.fillStyle = color;
    roundRectPath(x + 18, y + h - 13, (w - 36) * clamp(gain / 1.5, 0, 1), 4, 2);
    ctx.fill();
    ctx.restore();

    hitRegions.push({ x, y, w, h, action: "pad", data: { key } });
    padRects[key] = { x: x + w / 2, y: y + h / 2, w, h };
  }

  function drawPads() {
    drawPanel(24, 108, 730, 386);
    ctx.fillStyle = C.text;
    ctx.font = "600 15px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("演奏区", 44, 134);
    ctx.fillStyle = C.muted;
    ctx.font = "11px 'Microsoft YaHei', sans-serif";
    ctx.fillText("点击鼓垫试听并选中，再到右侧音色库分配", 110, 134);

    const x0 = 44;
    const y0 = 154;
    const gap = 12;
    const w = 166;
    const h = 74;
    let idx = 0;
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const key = KEY_ORDER[idx++];
        if (key) drawPad(key, x0 + col * (w + gap), y0 + row * (h + gap), w, h);
      }
    }
  }

  function drawLibrary() {
    drawPanel(772, 108, 384, 386);
    ctx.fillStyle = C.text;
    ctx.font = "600 15px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("音色库", 792, 130);
    ctx.fillStyle = C.muted;
    ctx.font = "11px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "right";
    ctx.fillText(soundNames.length + " 个音色 · CC0", 1136, 130);

    const categories = soundLibrary.categories.length
      ? soundLibrary.categories
      : [
          { id: "all", label: "全部" }, { id: "kick", label: "底鼓" }, { id: "snare", label: "军鼓" },
          { id: "hihat", label: "踩镲" }, { id: "tom", label: "通鼓" }, { id: "cymbal", label: "镲片" },
          { id: "clap", label: "拍手" }, { id: "special", label: "特殊" }, { id: "military", label: "军工" },
        ];

    const chipW = 65;
    const chipH = 20;
    const gap = 4;
    categories.forEach((cat, idx) => {
      const col = idx % 5;
      const row = Math.floor(idx / 5);
      const rect = { x: 792 + col * (chipW + gap), y: 150 + row * (chipH + gap + 2), w: chipW, h: chipH };
      const active = cat.id === activeFilter;
      drawButton(rect, cat.label, {
        fill: active ? C.blue : "#f1f5f9",
        textColor: active ? "#ffffff" : C.text,
        border: active ? C.blue : C.border,
        font: "11px 'Microsoft YaHei', sans-serif",
        action: "filter",
        data: { filter: cat.id },
      });
    });

    const visible = filteredSounds();
    const perPage = 7;
    const pages = Math.max(1, Math.ceil(visible.length / perPage));
    libraryPage = Math.min(libraryPage, pages - 1);
    const start = libraryPage * perPage;
    const rowH = 27;
    const x = 792;
    const y0 = 207;
    const currentSound = config.mapping[selectedKey];

    for (let i = 0; i < perPage; i++) {
      const index = start + i;
      if (index >= visible.length) break;
      const name = visible[index];
      const y = y0 + i * rowH;
      const selected = name === currentSound;
      const color = colorForSound(name);

      ctx.save();
      roundRectPath(x, y, 344, rowH - 3, 7);
      ctx.fillStyle = selected ? C.blueSoft : (i % 2 === 0 ? "#f8fafc" : "#ffffff");
      ctx.fill();
      if (selected) {
        ctx.strokeStyle = C.blue;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(x + 13, y + 12, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.fillStyle = C.text;
      ctx.font = "12px 'Microsoft YaHei', sans-serif";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(fitText(displayName(name), 140), x + 26, y + 12);
      ctx.fillStyle = C.faint;
      ctx.font = "9px Consolas, monospace";
      ctx.fillText(fitText(name, 155), x + 184, y + 12);
      ctx.restore();

      hitRegions.push({ x, y, w: 344, h: rowH - 3, action: "sound", data: { sound: name } });
    }

    drawButton(
      { x: 792, y: 405, w: 80, h: 24 },
      "上一页",
      { fill: libraryPage > 0 ? "#eef2ff" : "#f1f5f9", textColor: libraryPage > 0 ? C.blue : C.faint, border: C.border, font: "12px 'Microsoft YaHei', sans-serif", action: "nav", data: { delta: -1, pages } }
    );
    ctx.fillStyle = C.muted;
    ctx.font = "12px Consolas, monospace";
    ctx.textAlign = "center";
    ctx.fillText((libraryPage + 1) + " / " + pages + " · " + visible.length, 944, 417);
    drawButton(
      { x: 1008, y: 405, w: 80, h: 24 },
      "下一页",
      { fill: libraryPage < pages - 1 ? "#eef2ff" : "#f1f5f9", textColor: libraryPage < pages - 1 ? C.blue : C.faint, border: C.border, font: "12px 'Microsoft YaHei', sans-serif", action: "nav", data: { delta: 1, pages } }
    );

    ctx.fillStyle = C.text;
    ctx.font = "600 12px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.fillText("当前: " + KEY_LABEL[selectedKey] + " → " + displayName(currentSound), 792, 450);
    drawSlider({ x: 808, y: 476, w: 250, h: 10 }, (config.padGain[selectedKey] || 1) / 1.5, "单键增益", colorForSound(currentSound), "gain");
  }

  function drawPresets() {
    drawPanel(24, 510, 1132, 58);
    ctx.fillStyle = C.text;
    ctx.font = "600 14px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("成套音色", 44, 539);

    const presets = config.presets || [];
    const startX = 138;
    const available = 830;
    const gap = 8;
    const width = Math.min(126, (available - gap * Math.max(0, presets.length - 1)) / Math.max(1, presets.length));

    presets.forEach((preset, idx) => {
      const active = preset.id === config.activePreset;
      drawButton(
        { x: startX + idx * (width + gap), y: 522, w: width, h: 34 },
        preset.name,
        {
          fill: active ? C.blue : "#f1f5f9",
          textColor: active ? "#ffffff" : C.text,
          border: active ? C.blue : C.border,
          font: "12px 'Microsoft YaHei', sans-serif",
          action: "preset",
          data: { id: preset.id },
        }
      );
    });

    drawButton(
      { x: 988, y: 522, w: 148, h: 34 },
      "＋ 保存当前为预设",
      { fill: "#f5f3ff", textColor: C.purple, border: "#c4b5fd", font: "12px 'Microsoft YaHei', sans-serif", action: "savePreset" }
    );
  }

  function drawWavePanel() {
    drawPanel(24, 584, 1132, 70);
    ctx.fillStyle = C.text;
    ctx.font = "600 13px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText("音浪", 44, 606);
    ctx.fillStyle = C.faint;
    ctx.font = "10px 'Microsoft YaHei', sans-serif";
    ctx.fillText("频谱柱状", 44, 624);

    const wx = 94;
    const wy = 594;
    const ww = 1042;
    const wh = 50;
    const cy = wy + wh / 2;

    ctx.save();
    ctx.strokeStyle = "rgba(148, 163, 184, 0.20)";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const gy = wy + (wh / 4) * i;
      ctx.beginPath();
      ctx.moveTo(wx, gy);
      ctx.lineTo(wx + ww, gy);
      ctx.stroke();
    }

    // 音响式柱状均衡器：一排方块从底部升起，随每次敲击一上一下跳动。
    const slot = ww / BAR_COUNT;
    const barW = slot * 0.68;
    const barGap = slot - barW;
    for (let i = 0; i < BAR_COUNT; i++) {
      const level = clamp(barLevels[i], 0, 1);
      const h = Math.max(3, level * (wh - 6));
      const bx = wx + i * slot + barGap / 2;
      const by = wy + wh - h;
      const t = i / (BAR_COUNT - 1);
      const hue = 215 + t * 75; // 蓝 → 紫 → 青
      ctx.fillStyle = "hsl(" + hue + ", 78%, " + (48 + level * 16) + "%)";
      roundRectPath(bx, by, barW, h, 2);
      ctx.fill();
      // 柱顶高光块，强化"方块"层次。
      ctx.fillStyle = "hsla(" + hue + ", 90%, 82%, " + (0.45 + level * 0.5) + ")";
      roundRectPath(bx, by, barW, Math.min(3, h), 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawFooter() {
    ctx.fillStyle = C.muted;
    ctx.font = "11px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const hint = backend
      ? "F1 开/关键盘 · S 紧急停止 · 点击鼓垫试听 · 点击音色分配 · 页面最小化后可用全局热键演奏"
      : "F1 开/关键盘 · S 紧急停止 · 点击鼓垫试听 · 点击音色分配 · 双击页面即可离线演奏";
    ctx.fillText(hint, 30, 670);
    ctx.textAlign = "right";
    ctx.fillStyle = C.faint;
    ctx.fillText(backend ? "本地守护模式 · 127.0.0.1" : "纯网页模式 · 离线可用", 1150, 670);
  }

  function render() {
    ctx.clearRect(0, 0, W, H);
    hitRegions = [];
    padRects = {};
    drawBackground();
    drawHeader();
    drawPads();
    drawLibrary();
    drawPresets();
    drawWavePanel();
    drawFooter();
    drawStopNotice();
  }

  function drawStopNotice() {
    if (stopNotice <= 0) return;
    const life = Math.min(1, stopNotice / 0.35);
    const boxW = 300;
    const boxH = 84;
    const x = W / 2 - boxW / 2;
    const y = H / 2 - boxH / 2;
    ctx.save();
    ctx.globalAlpha = life;
    roundRectPath(x, y, boxW, boxH, 14);
    ctx.fillStyle = "rgba(220, 38, 38, 0.94)";
    ctx.fill();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    ctx.font = "600 22px 'Microsoft YaHei', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("已全部停止", W / 2, y + 30);
    ctx.font = "12px 'Microsoft YaHei', sans-serif";
    ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
    ctx.fillText("所有正在播放的音色已停止", W / 2, y + 58);
    ctx.restore();
  }

  function update(dt) {
    waveEnergy = Math.max(0, waveEnergy - dt * 1.1);
    stopNotice = Math.max(0, stopNotice - dt);
    waves = waves.filter((wave) => {
      wave.age += dt;
      return wave.age < 0.9;
    });
    for (const key of KEY_ORDER) {
      if (padFlash[key]) padFlash[key] = Math.max(0, padFlash[key] - dt * 3.2);
    }

    // 音浪柱状条：真实频谱 + 每次敲击的冲击脉冲，各自快速上升、缓慢回落。
    if (analyser && freqData) analyser.getByteFrequencyData(freqData);
    for (let i = 0; i < barImpulses.length; i++) barImpulses[i].age += dt;
    for (let i = barImpulses.length - 1; i >= 0; i--) {
      if (barImpulses[i].age > 0.7) barImpulses.splice(i, 1);
    }
    for (let i = 0; i < BAR_COUNT; i++) {
      const t = (i + 0.5) / BAR_COUNT;
      let target = 0.05;
      if (freqData) {
        const bin = Math.min(freqData.length - 1, Math.floor(Math.pow(t, 1.6) * (freqData.length * 0.55)));
        target = Math.max(target, freqData[bin] / 255);
      }
      for (const pulse of barImpulses) {
        const decay = Math.max(0, 1 - pulse.age / 0.7);
        const d = Math.abs(t - pulse.center) / 0.11;
        target += Math.exp(-d * d) * pulse.power * decay * 0.9;
      }
      target = Math.min(1, target);
      const cur = barLevels[i];
      // 上升快（冲击响应），回落慢（余韵），让快速连击也能看出跳动。
      const rate = target > cur ? 22 : 6.5;
      barLevels[i] = cur + (target - cur) * Math.min(1, dt * rate);
    }
  }

  function loop(ts) {
    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 1 / 60;
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  function playSound(filename, key) {
    if (!filename) return;
    const gain = clamp(config.volume * (config.padGain[key] || 1), 0, 1.5);
    if (soundBuffers[filename]) {
      const ctxAudio = ensureAudio();
      if (!ctxAudio) return;
      const src = ctxAudio.createBufferSource();
      src.buffer = soundBuffers[filename];
      const gainNode = ctxAudio.createGain();
      gainNode.gain.value = gain;
      src.connect(gainNode);
      gainNode.connect(analyser);
      activeSources.add(src);
      src.onended = () => activeSources.delete(src);
      src.start();
      return;
    }
    try {
      const audio = new Audio("sounds/" + encodeURIComponent(filename));
      audio.volume = clamp(gain, 0, 1);
      fallbackAudios.add(audio);
      audio.onended = () => fallbackAudios.delete(audio);
      audio.play().catch(() => fallbackAudios.delete(audio));
    } catch (err) {
      // 音频不可用时仍保留视觉反馈。
    }
  }

  function stopLocal() {
    for (const src of activeSources) {
      try { src.stop(); } catch (err) { /* already stopped */ }
    }
    activeSources.clear();
    for (const audio of fallbackAudios) {
      try { audio.pause(); audio.currentTime = 0; } catch (err) { /* ignore */ }
    }
    fallbackAudios.clear();
    waves = [];
    waveEnergy = 0;
    stopNotice = 1.1;
    lastStop = { source: "local", ts: Date.now() };
  }

  function spawnWave(key, filename) {
    const pos = padRects[key] || { x: 400, y: 300 };
    waves.push({
      x: pos.x,
      y: pos.y,
      age: 0,
      amp: 0.75 + Math.random() * 0.35,
      freq: Math.floor(Math.random() * 3),
      phase: Math.random() * Math.PI * 2,
      color: colorForSound(filename),
    });
    if (waves.length > 18) waves.shift();
    waveEnergy = Math.min(1.5, waveEnergy + 0.8);
    padFlash[key] = 1;
    // 给音浪柱状条一次能量冲击：以该键对应的位置为中心向两侧扩散。
    barImpulses.push({ center: barCenterForKey(key), power: 0.9 + Math.random() * 0.3, age: 0 });
    if (barImpulses.length > 24) barImpulses.shift();
  }

  function barCenterForKey(key) {
    const idx = KEY_ORDER.indexOf(key);
    return idx < 0 ? 0.5 : (idx + 0.5) / KEY_ORDER.length;
  }

  function triggerKey(key, source = "local", play = true) {
    const filename = config.mapping[key];
    if (!filename) return false;
    if (play) playSound(filename, key);
    spawnWave(key, filename);
    hitCount += 1;
    lastHit = { key, sound: filename, source, ts: Date.now() };
    return true;
  }

  function persistConfig() {
    config.revision = (Number(config.revision) || 0) + 1;
    if (backend) {
      fetch("/api/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config),
      }).catch(() => {
        backend = false;
        localStorage.setItem("drum-hero-config", JSON.stringify(config));
      });
    } else {
      localStorage.setItem("drum-hero-config", JSON.stringify(config));
    }
  }

  function scheduleSave() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(persistConfig, 220);
  }

  function applyPreset(id) {
    const preset = (config.presets || []).find((item) => item.id === id);
    if (!preset) return false;
    config.mapping = { ...preset.mapping };
    for (const key of KEY_ORDER) config.padGain[key] = 1;
    config.activePreset = id;
    persistConfig();
    render();
    return true;
  }

  function assignSound(key, filename) {
    if (!KEY_ORDER.includes(key) || !soundNames.includes(filename)) return false;
    config.mapping[key] = filename;
    config.activePreset = "custom";
    persistConfig();
    render();
    return true;
  }

  function toggleActive() {
    config.keyboardActive = !config.keyboardActive;
    persistConfig();
    render();
    return config.keyboardActive;
  }

  function saveCurrentPreset() {
    const customCount = (config.presets || []).filter((p) => String(p.id).startsWith("custom")).length;
    const preset = {
      id: "custom-" + Date.now(),
      name: "自定义 " + (customCount + 1),
      mapping: { ...config.mapping },
    };
    config.presets.push(preset);
    config.activePreset = preset.id;
    persistConfig();
    render();
    return preset.id;
  }

  function handleRegion(region) {
    if (!region) return;
    ensureAudio();
    const data = region.data || {};
    switch (region.action) {
      case "pad":
        selectedKey = data.key;
        config.selectedKey = selectedKey;
        triggerKey(selectedKey, "local", true);
        scheduleSave();
        break;
      case "sound":
        assignSound(selectedKey, data.sound);
        triggerKey(selectedKey, "local", true);
        break;
      case "filter":
        activeFilter = data.filter || "all";
        libraryPage = 0;
        render();
        break;
      case "preset":
        applyPreset(data.id);
        break;
      case "savePreset":
        saveCurrentPreset();
        break;
      case "nav":
        if (data.pages) libraryPage = (libraryPage + data.delta + data.pages) % data.pages;
        render();
        break;
      case "toggle":
        toggleActive();
        break;
      case "stop":
        stopLocal();
        if (backend) fetch("/api/stop", { method: "POST" }).catch(() => {});
        break;
      default:
        break;
    }
  }

  function regionAt(x, y) {
    for (let i = hitRegions.length - 1; i >= 0; i--) {
      const r = hitRegions[i];
      if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return r;
    }
    return null;
  }

  function pointerPos(event) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * W,
      y: ((event.clientY - rect.top) / rect.height) * H,
    };
  }

  function applyDrag(pos) {
    if (!dragging) return;
    const rect = dragging.rect;
    const value = clamp((pos.x - rect.x) / rect.w, 0, 1);
    if (dragging.type === "volume") {
      config.volume = round(value, 3);
    } else if (dragging.type === "gain") {
      config.padGain[selectedKey] = round(value * 1.5, 3);
    }
    render();
  }

  canvas.addEventListener("pointerdown", (event) => {
    ensureAudio();
    const pos = pointerPos(event);
    const region = regionAt(pos.x, pos.y);
    if (!region) return;
    if (region.action === "volume" || region.action === "gain") {
      dragging = { type: region.action, rect: region.data.rect };
      canvas.setPointerCapture(event.pointerId);
      applyDrag(pos);
      return;
    }
    handleRegion(region);
  });

  canvas.addEventListener("pointermove", (event) => {
    if (!dragging) return;
    applyDrag(pointerPos(event));
  });

  canvas.addEventListener("pointerup", (event) => {
    if (!dragging) return;
    dragging = null;
    try { canvas.releasePointerCapture(event.pointerId); } catch (err) { /* ignore */ }
    persistConfig();
  });

  canvas.addEventListener("pointercancel", () => {
    dragging = null;
    persistConfig();
  });

  function normalizeKey(event) {
    if (event.code === "Space") return "space";
    if (event.key === "F1") return "f1";
    if (event.key && event.key.length === 1) return event.key.toLowerCase();
    return "";
  }

  window.addEventListener("keydown", (event) => {
    if (event.repeat) return;
    if (event.ctrlKey || event.altKey || event.metaKey) return;
    const key = normalizeKey(event);
    if (key === "f1") {
      event.preventDefault();
      toggleActive();
      return;
    }
    if (key === "s") {
      // 仅在键盘启用时 S 才是停止键；暂停时它是普通字母键，不拦截、不阻止输入。
      if (!config.keyboardActive) return;
      event.preventDefault();
      stopLocal();
      if (backend) fetch("/api/stop", { method: "POST" }).catch(() => {});
      return;
    }
    if (KEY_ORDER.includes(key) && config.keyboardActive) {
      event.preventDefault();
      ensureAudio();
      triggerKey(key, "local", true);
      if (backend) fetch("/api/focus", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ focused: true }) }).catch(() => {});
    }
  });

  function heartbeat() {
    if (!backend) return;
    const focused = focusOverride === null
      ? (document.hasFocus() && document.visibilityState === "visible")
      : focusOverride;
    fetch("/api/focus", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ focused }),
    }).catch(() => {});
  }

  function connectEvents() {
    if (!backend) return;
    const source = new EventSource("/api/events");
    source.onmessage = (event) => {
      let payload;
      try { payload = JSON.parse(event.data); } catch (err) { return; }
      if (payload.type === "note" && payload.source === "server") {
        triggerKey(payload.key, "server", false);
      } else if (payload.type === "status" && typeof payload.keyboardActive === "boolean") {
        const incomingRevision = Number(payload.revision || 0);
        if (incomingRevision < (Number(config.revision) || 0)) return;
        config.keyboardActive = payload.keyboardActive;
        config.revision = incomingRevision;
        render();
      } else if (payload.type === "stop") {
        stopLocal();
        render();
      }
    };
  }

  function mergeConfig(raw) {
    if (!raw || typeof raw !== "object") return;
    const merged = JSON.parse(JSON.stringify(FALLBACK_CONFIG));
    if (raw.mapping) {
      for (const key of KEY_ORDER) {
        if (soundNames.includes(raw.mapping[key])) merged.mapping[key] = raw.mapping[key];
      }
    }
    if (raw.padGain) {
      for (const key of KEY_ORDER) {
        const value = Number(raw.padGain[key]);
        if (Number.isFinite(value)) merged.padGain[key] = clamp(value, 0, 1.5);
      }
    }
    if (Array.isArray(raw.presets) && raw.presets.length) merged.presets = raw.presets;
    for (const key of ["keyboardActive", "volume", "activePreset", "selectedKey", "revision"]) {
      if (raw[key] !== undefined) merged[key] = raw[key];
    }
    merged.volume = clamp(Number(merged.volume) || 0, 0, 1);
    merged.keyboardActive = Boolean(merged.keyboardActive);
    if (!KEY_ORDER.includes(merged.selectedKey)) merged.selectedKey = "space";
    config = merged;
    for (const name of Object.values(merged.mapping || {})) {
      if (typeof name === "string" && !soundNames.includes(name)) soundNames.push(name);
    }
    selectedKey = config.selectedKey;
  }

  async function preloadSounds() {
    // file:// 下浏览器禁止 fetch 本地文件，无法预取为 AudioBuffer；
    // playSound 会自动改用 <audio> 标签播放本地 wav，因此这里直接跳过。
    if (location.protocol === "file:") return;
    getAudioContext();
    const entries = await Promise.all(soundNames.map(async (name) => {
      try {
        const response = await fetch("sounds/" + encodeURIComponent(name));
        if (!response.ok) return [name, null];
        const buffer = await response.arrayBuffer();
        const decoded = await audioCtx.decodeAudioData(buffer);
        return [name, decoded];
      } catch (err) {
        return [name, null];
      }
    }));
    for (const [name, buffer] of entries) {
      if (buffer) soundBuffers[name] = buffer;
    }
  }

  async function init() {
    // 内联完整数据：双击 index.html（file://）时也能得到 48 音色与 6 套预设。
    const embedded = window.DRUM_EMBEDDED || null;
    if (embedded && embedded.library) setSoundLibrary(embedded.library);

    const offline = location.protocol === "file:";
    let serverConfigOk = false;
    if (!offline) {
      try {
        const response = await fetch("/api/library");
        if (response.ok) setSoundLibrary(await response.json());
      } catch (err) {
        // 沿用内联音色库。
      }
      try {
        const response = await fetch("/api/config");
        if (!response.ok) throw new Error("bad status");
        mergeConfig(await response.json());
        serverConfigOk = true;
      } catch (err) {
        // 服务不可用时退回内联配置。
      }
    }
    backend = serverConfigOk;
    if (!backend) {
      // 先用内联完整配置打底，再用 localStorage 里的自定义配置覆盖。
      if (embedded && embedded.config) mergeConfig(embedded.config);
      try {
        const raw = localStorage.getItem("drum-hero-config");
        if (raw) mergeConfig(JSON.parse(raw));
      } catch (parseErr) {
        // 使用内联默认配置。
      }
    }

    render();
    await preloadSounds();
    connectEvents();
    heartbeat();
    setInterval(heartbeat, 1000);
    window.addEventListener("focus", heartbeat);
    window.addEventListener("blur", heartbeat);
    document.addEventListener("visibilitychange", heartbeat);
    requestAnimationFrame(loop);
  }

  function renderGameToText() {
    const payload = {
      coordinateSystem: "origin top-left, x right, y down; logical canvas 1180x680",
      mode: "drum-machine",
      keyboardActive: !!config.keyboardActive,
      volume: round(config.volume, 2),
      activePreset: config.activePreset,
      selectedKey,
      mapping: { ...config.mapping },
      padGain: { ...config.padGain },
      lastHit,
      waves: waves.length,
      waveEnergy: round(waveEnergy, 2),
      hitCount,
      barCount: BAR_COUNT,
      barMax: round(Math.max(...barLevels), 2),
      barAvg: round(barLevels.reduce((a, b) => a + b, 0) / BAR_COUNT, 3),
      stopNotice: round(stopNotice, 2),
      lastStop,
      libraryPage,
      activeFilter,
      libraryTotal: soundNames.length,
      libraryVisible: filteredSounds().length,
      visibleSounds: filteredSounds(),
      backend: backend ? "connected" : "standalone",
      pageFocused: document.hasFocus() && document.visibilityState === "visible",
      presets: (config.presets || []).map((p) => p.id),
      pads: KEY_ORDER.map((key) => ({
        key,
        sound: config.mapping[key],
        x: padRects[key] ? round(padRects[key].x) : null,
        y: padRects[key] ? round(padRects[key].y) : null,
      })),
      hitRegionCount: hitRegions.length,
    };
    return JSON.stringify(payload);
  }

  window.render_game_to_text = renderGameToText;
  window.advanceTime = (ms) => {
    const steps = Math.max(1, Math.round(ms / (1000 / 60)));
    for (let i = 0; i < steps; i++) update(1 / 60);
    render();
  };
  window.__game = {
    getConfig: () => JSON.parse(JSON.stringify(config)),
    getState: () => JSON.parse(renderGameToText()),
    hitRegions: () => hitRegions.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h, action: r.action, data: r.data })),
    triggerKey: (key, source = "test", play = true) => triggerKey(key, source, play),
    applyPreset,
    assignSound,
    setFilter: (filter) => { activeFilter = filter; libraryPage = 0; render(); return activeFilter; },
    getLibrary: () => JSON.parse(JSON.stringify(soundLibrary)),
    toggleActive,
    stopLocal,
    save: persistConfig,
    setFocusForTest: (focused) => {
      focusOverride = Boolean(focused);
      return fetch("/api/focus", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ focused: focusOverride }),
      });
    },
  };

  init();
})();
