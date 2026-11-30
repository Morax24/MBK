const MAX_LIVES = 3;
const MAX_TIMER = 30;
const HISTORY_KEY = "ai_sampah_organik_nonorganik_history_v1";

const TRASH_ITEMS = [
  { id: "sisa_makanan", name: "Sisa Nasi & Lauk", category: "organic" },
  { id: "kulit_pisang", name: "Kulit Pisang", category: "organic" },
  { id: "daun_kering", name: "Daun Kering", category: "organic" },
  { id: "inti_apel", name: "Inti Apel", category: "organic" },
  { id: "tulang_ayam", name: "Tulang Sisa", category: "organic" },
  { id: "ampas_kopi", name: "Ampas Kopi & Teh", category: "organic" },
  { id: "botol_plastik", name: "Botol Plastik", category: "inorganic" },
  { id: "kaleng_logam", name: "Kaleng / Logam", category: "inorganic" },
  { id: "bohlam_lampu", name: "Bohlam Bekas", category: "inorganic" },
  { id: "ban_karet", name: "Potongan Ban Karet", category: "inorganic" },
  { id: "gelas_plastik", name: "Gelas Plastik", category: "inorganic" },
  { id: "kaus_kaki", name: "Kaus Kaki Kain", category: "inorganic" }
];

const SoundFX = (() => {
  let ctx = null;
  function getCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === "suspended") ctx.resume();
    return ctx;
  }

  function tone(freq, duration = 0.11, type = "sine", gainVal = 0.12, delay = 0) {
    const c = getCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration);
  }

  return {
    correct() {
      tone(587.33, 0.08, "triangle", 0.13, 0);
      tone(880, 0.12, "triangle", 0.13, 0.06);
    },
    wrong() {
      tone(250, 0.14, "sawtooth", 0.12, 0);
      tone(175, 0.18, "sawtooth", 0.12, 0.08);
    },
    gameOver() {
      tone(392.0, 0.16, "sawtooth", 0.13, 0);
      tone(349.23, 0.16, "sawtooth", 0.13, 0.15);
      tone(311.13, 0.18, "sawtooth", 0.13, 0.3);
      tone(261.63, 0.35, "sawtooth", 0.14, 0.46);
    },
    levelUp() {
      tone(523.25, 0.09, "triangle", 0.14, 0);
      tone(659.25, 0.09, "triangle", 0.14, 0.08);
      tone(783.99, 0.15, "triangle", 0.14, 0.16);
    },
    click() {
      tone(620, 0.06, "sine", 0.1, 0);
    }
  };
})();

const state = {
  score: 0,
  levelStartScore: 0,
  level: 1,
  lives: MAX_LIVES,
  timeLeft: MAX_TIMER,
  currentItem: TRASH_ITEMS[0],
  mood: "normal",
  started: false,
  busy: false,
  timerInterval: null,
  historySavedForRun: false
};

const el = {
  app: document.getElementById("app"),
  timerPill: document.querySelector(".timer-pill"),
  timerValue: document.getElementById("timerValue"),
  livesPill: document.querySelector(".lives-pill"),
  livesValue: document.getElementById("livesValue"),
  levelPill: document.querySelector(".level-pill"),
  levelValue: document.getElementById("levelValue"),
  scorePill: document.querySelector(".score-pill"),
  scoreValue: document.getElementById("scoreValue"),
  minScoreValue: document.getElementById("minScoreValue"),
  tutorialBtn: document.getElementById("tutorialBtn"),
  historyBtn: document.getElementById("historyBtn"),
  resetBtn: document.getElementById("resetBtn"),
  tutorialModal: document.getElementById("tutorialModal"),
  startLevel1Btn: document.getElementById("startLevel1Btn"),
  gameOverModal: document.getElementById("gameOverModal"),
  gameOverAvatar: document.getElementById("gameOverAvatar"),
  gameOverReason: document.getElementById("gameOverReason"),
  finalLevelText: document.getElementById("finalLevelText"),
  finalScoreText: document.getElementById("finalScoreText"),
  retrySameLevelBtn: document.getElementById("retrySameLevelBtn"),
  restartAllBtn: document.getElementById("restartAllBtn"),
  gameOverHistoryBtn: document.getElementById("gameOverHistoryBtn"),
  historyModal: document.getElementById("historyModal"),
  closeHistoryBtn: document.getElementById("closeHistoryBtn"),
  historyList: document.getElementById("historyList"),
  clearHistoryBtn: document.getElementById("clearHistoryBtn"),
  aiBadge: document.getElementById("aiBadge"),
  personAvatar: document.getElementById("personAvatar"),
  personStatus: document.getElementById("personStatus"),
  activeTrashCard: document.getElementById("activeTrashCard"),
  trashVisual: document.getElementById("trashVisual"),
  trashName: document.getElementById("trashName"),
  flyingTrash: document.getElementById("flyingTrash"),
  binOrganic: document.getElementById("binOrganic"),
  binInorganic: document.getElementById("binInorganic"),
  binOrganicSvg: document.getElementById("binOrganicSvg"),
  binInorganicSvg: document.getElementById("binInorganicSvg"),
  chooseOrganicBtn: document.getElementById("chooseOrganicBtn"),
  chooseInorganicBtn: document.getElementById("chooseInorganicBtn"),
  captionBox: document.getElementById("captionBox"),
  nextLevelBtn: document.getElementById("nextLevelBtn")
};

function getMinScoreForLevel(level) {
  return level * 50 + (level - 1) * 20;
}

function getPenaltyForLevel(level) {
  return 10 + (level - 1) * 5;
}

function getRewardForLevel(level) {
  return 15 + (level - 1) * 5;
}

function bumpPill(pill) {
  pill.classList.remove("bump");
  void pill.offsetWidth;
  pill.classList.add("bump");
}

function updateHud() {
  const minScore = getMinScoreForLevel(state.level);
  el.timerValue.textContent = `${state.timeLeft}s`;
  el.timerPill.classList.toggle("danger", state.timeLeft <= 7);
  el.livesValue.textContent = "♥".repeat(Math.max(0, state.lives)) || "0";
  el.levelValue.textContent = state.level;
  el.scoreValue.textContent = state.score;
  el.scorePill.classList.toggle("negative", state.score < 0);
  el.minScoreValue.textContent = minScore;
  el.nextLevelBtn.disabled = state.score < minScore || state.lives <= 0;
}

function renderPersonSvg(mood = "normal", size = 105) {
  const mouth =
    mood === "happy"
      ? `<path d="M42 54 Q50 63 58 54" fill="none" stroke="#1e293b" stroke-width="2.8" stroke-linecap="round"/>`
      : mood === "crying"
      ? `<path d="M41 60 Q50 51 59 60" fill="none" stroke="#1e293b" stroke-width="2.8" stroke-linecap="round"/>`
      : `<line x1="43" y1="56" x2="57" y2="56" stroke="#1e293b" stroke-width="2.6" stroke-linecap="round"/>`;

  const tears =
    mood === "crying"
      ? `
        <path d="M39 46 Q36 53 39 57 Q42 53 39 46 Z" fill="#38bdf8"/>
        <path d="M61 46 Q58 53 61 57 Q64 53 61 46 Z" fill="#38bdf8"/>
      `
      : "";

  const brows =
    mood === "crying"
      ? `
        <line x1="34" y1="38" x2="44" y2="34" stroke="#1e293b" stroke-width="2.5" stroke-linecap="round"/>
        <line x1="66" y1="38" x2="56" y2="34" stroke="#1e293b" stroke-width="2.5" stroke-linecap="round"/>
      `
      : "";

  return `
    <svg width="${size}" height="${Math.round(size * 1.18)}" viewBox="0 0 100 120">
      <path d="M22 114 C22 86 78 86 78 114 Z" fill="#2563eb"/>
      <circle cx="50" cy="46" r="24" fill="#fde68a" stroke="#1e293b" stroke-width="2.2"/>
      <path d="M26 42 C28 20 72 20 74 42 C66 31 34 31 26 42 Z" fill="#1e293b"/>
      ${brows}
      <circle cx="40" cy="44" r="3.4" fill="#0f172a"/>
      <circle cx="60" cy="44" r="3.4" fill="#0f172a"/>
      ${tears}
      ${mouth}
    </svg>
  `;
}

function renderTrashSvg(item, size = 86) {
  const art = {
    sisa_makanan: `
      <ellipse cx="45" cy="54" rx="28" ry="14" fill="#e2e8f0" stroke="#334155" stroke-width="2"/>
      <path d="M24 50 C28 36 62 36 66 50 Z" fill="#ffffff"/>
      <circle cx="38" cy="45" r="3.5" fill="#84cc16"/>
      <circle cx="50" cy="43" r="3.5" fill="#f97316"/>
    `,
    kulit_pisang: `
      <path d="M22 58 Q45 20 68 58" fill="none" stroke="#eab308" stroke-width="11" stroke-linecap="round"/>
      <path d="M45 34 L34 52 M45 34 L56 52" stroke="#ca8a04" stroke-width="4" stroke-linecap="round"/>
    `,
    daun_kering: `
      <path d="M20 56 C24 26 62 22 72 34 C66 56 44 66 20 56 Z" fill="#a16207"/>
      <path d="M24 54 L64 36" stroke="#fef08a" stroke-width="2.2"/>
    `,
    inti_apel: `
      <path d="M30 26 C22 30 22 56 35 66 L45 58 L55 66 C68 56 68 30 60 26 L50 34 L40 34 Z" fill="#dc2626"/>
      <path d="M45 26 L48 15" stroke="#713f12" stroke-width="3.5" stroke-linecap="round"/>
    `,
    tulang_ayam: `
      <path d="M24 28 L66 62" stroke="#cbd5e1" stroke-width="11" stroke-linecap="round"/>
      <circle cx="22" cy="25" r="7" fill="#cbd5e1"/>
      <circle cx="68" cy="65" r="7" fill="#cbd5e1"/>
    `,
    ampas_kopi: `
      <polygon points="26,34 64,34 56,68 34,68" fill="#78350f"/>
      <ellipse cx="45" cy="34" rx="19" ry="5" fill="#451a03"/>
    `,
    botol_plastik: `
      <rect x="31" y="28" width="28" height="44" rx="6" fill="#38bdf8" stroke="#0284c7" stroke-width="2"/>
      <rect x="39" y="16" width="12" height="12" rx="2" fill="#bae6fd"/>
      <rect x="38" y="13" width="14" height="5" rx="2" fill="#0369a1"/>
    `,
    kaleng_logam: `
      <rect x="28" y="24" width="34" height="46" rx="5" fill="#94a3b8" stroke="#475569" stroke-width="2"/>
      <ellipse cx="45" cy="24" rx="17" ry="5" fill="#cbd5e1"/>
    `,
    bohlam_lampu: `
      <circle cx="45" cy="36" r="17" fill="#fef08a" stroke="#eab308" stroke-width="2"/>
      <rect x="37" y="53" width="16" height="14" rx="3" fill="#64748b"/>
    `,
    ban_karet: `
      <circle cx="45" cy="45" r="24" fill="none" stroke="#1e293b" stroke-width="11"/>
      <circle cx="45" cy="45" r="11" fill="none" stroke="#94a3b8" stroke-width="3"/>
    `,
    gelas_plastik: `
      <polygon points="28,28 62,28 56,70 34,70" fill="#e0f2fe" stroke="#0284c7" stroke-width="2.2"/>
      <path d="M47 28 L58 13 L67 15" fill="none" stroke="#ef4444" stroke-width="3.5" stroke-linecap="round"/>
    `,
    kaus_kaki: `
      <path d="M35 18 L53 18 L50 50 L68 58 L61 72 L33 58 Z" fill="#a855f7" stroke="#6b21a8" stroke-width="2"/>
    `
  };

  return `<svg width="${size}" height="${size}" viewBox="0 0 90 90">${art[item.id] || art.botol_plastik}</svg>`;
}

function renderBinSvg(type) {
  const isOrganic = type === "organic";
  const bodyColor = isOrganic ? "#16a34a" : "#eab308";
  const lidColor = isOrganic ? "#15803d" : "#ca8a04";
  const label = isOrganic ? "ORG" : "NON";

  return `
    <svg width="72" height="84" viewBox="0 0 80 95">
      <rect x="14" y="14" width="52" height="9" rx="3" fill="${lidColor}"/>
      <rect x="33" y="8" width="14" height="6" rx="2" fill="${lidColor}"/>
      <polygon points="18,23 62,23 57,86 23,86" fill="${bodyColor}" stroke="#0f172a" stroke-width="2.2"/>
      <text x="40" y="58" text-anchor="middle" fill="#ffffff" font-size="13" font-weight="800">${label}</text>
    </svg>
  `;
}

function setPersonMood(mood, statusText) {
  state.mood = mood;
  el.personAvatar.innerHTML = renderPersonSvg(mood);
  el.personStatus.textContent = statusText;
  if (mood === "crying") {
    el.personAvatar.classList.remove("shake");
    void el.personAvatar.offsetWidth;
    el.personAvatar.classList.add("shake");
  }
}

function pickNextTrash() {
  const candidates = TRASH_ITEMS.filter((i) => i.id !== state.currentItem.id);
  state.currentItem = candidates[Math.floor(Math.random() * candidates.length)];
  el.trashVisual.innerHTML = renderTrashSvg(state.currentItem, 92);
  el.trashName.textContent = state.currentItem.name;
}

function stopTimer() {
  if (state.timerInterval) {
    clearInterval(state.timerInterval);
    state.timerInterval = null;
  }
}

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function saveHistory(status) {
  if (state.historySavedForRun) return;
  const list = loadHistory();
  list.unshift({
    id: Date.now(),
    score: state.score,
    level: state.level,
    status,
    date: new Date().toLocaleString("id-ID", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    })
  });
  localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 30)));
  state.historySavedForRun = true;
}

function renderHistoryModal() {
  const list = loadHistory();
  if (!list.length) {
    el.historyList.innerHTML = `<div class="history-row"><span>Belum ada riwayat score tersimpan.</span></div>`;
    return;
  }
  el.historyList.innerHTML = list
    .map(
      (item) => `
      <div class="history-row">
        <div>
          <div><strong>Level ${item.level}</strong> • ${item.status}</div>
          <div class="history-meta">${item.date}</div>
        </div>
        <div class="history-score">${item.score} pts</div>
      </div>
    `
    )
    .join("");
}

function triggerGameOver(reasonMessage) {
  stopTimer();
  state.started = false;
  state.busy = false;
  el.chooseOrganicBtn.disabled = true;
  el.chooseInorganicBtn.disabled = true;
  el.nextLevelBtn.disabled = true;

  setPersonMood("crying", "Gagal! Nyawa habis");
  el.aiBadge.className = "ai-status-banner error";
  el.aiBadge.textContent = "🤖 Deteksi AI: Nyawa habis! Permainan gagal.";
  el.captionBox.innerHTML = `Gagal di Level <strong>${state.level}</strong> dengan score akhir <strong>${state.score}</strong>.`;

  saveHistory("Gagal (Game Over)");
  SoundFX.gameOver();

  el.app.classList.remove("screen-fail-flash");
  void el.app.offsetWidth;
  el.app.classList.add("screen-fail-flash");

  el.gameOverAvatar.innerHTML = renderPersonSvg("crying", 110);
  el.gameOverReason.textContent = reasonMessage;
  el.finalLevelText.textContent = `Level ${state.level}`;
  el.finalScoreText.textContent = `${state.score} pts`;
  el.gameOverModal.classList.remove("hidden");
}

function startRoundTimer() {
  stopTimer();
  state.timeLeft = MAX_TIMER;
  updateHud();

  state.timerInterval = setInterval(() => {
    if (!state.started || state.busy) return;
    state.timeLeft -= 1;
    updateHud();

    if (state.timeLeft <= 0) {
      stopTimer();
      state.lives = Math.max(0, state.lives - 1);
      state.score -= getPenaltyForLevel(state.level);
      setPersonMood("crying", "Kehabisan waktu!");
      updateHud();
      bumpPill(el.livesPill);

      if (state.lives <= 0) {
        triggerGameOver("Waktu 30 detik habis dan nyawamu telah mencapai 0!");
      } else {
        SoundFX.wrong();
        el.aiBadge.className = "ai-status-banner error";
        el.aiBadge.textContent = `🤖 Deteksi AI: Waktu 30 detik habis! Nyawa berkurang (${state.lives}).`;
        startRoundTimer();
      }
    }
  }, 1000);
}

function animateThrowToBin(item, chosenCategory, onDone) {
  const cardRect = el.activeTrashCard.getBoundingClientRect();
  const targetBin = chosenCategory === "organic" ? el.binOrganic : el.binInorganic;
  const binRect = targetBin.getBoundingClientRect();

  targetBin.classList.add(chosenCategory === "organic" ? "highlight-organic" : "highlight-inorganic");
  el.flyingTrash.classList.remove("hidden");
  el.flyingTrash.style.width = `${cardRect.width}px`;
  el.flyingTrash.style.left = `${cardRect.left}px`;
  el.flyingTrash.style.top = `${cardRect.top}px`;
  el.flyingTrash.style.transform = "translate(0px, 0px) scale(1) rotate(0deg)";
  el.flyingTrash.style.opacity = "1";
  el.flyingTrash.innerHTML = renderTrashSvg(item, 86);

  requestAnimationFrame(() => {
    const dx = binRect.left + binRect.width * 0.5 - (cardRect.left + cardRect.width * 0.5);
    const dy = binRect.top + binRect.height * 0.35 - (cardRect.top + cardRect.height * 0.5);
    el.flyingTrash.style.transform = `translate(${dx}px, ${dy}px) scale(0.45) rotate(26deg)`;
    el.flyingTrash.style.opacity = "0.2";
  });

  setTimeout(() => {
    el.flyingTrash.classList.add("hidden");
    targetBin.classList.remove("highlight-organic", "highlight-inorganic");
    onDone();
  }, 480);
}

function handleChoice(chosenCategory) {
  if (!state.started || state.busy || state.lives <= 0) return;
  state.busy = true;

  const item = state.currentItem;
  const isCorrect = item.category === chosenCategory;
  const actualLabel = item.category === "organic" ? "Sampah Organik" : "Sampah Nonorganik";

  if (isCorrect) {
    SoundFX.correct();
    setPersonMood("happy", "Pilihan tepat!");
    state.score += getRewardForLevel(state.level);
    updateHud();
    bumpPill(el.scorePill);

    el.aiBadge.className = "ai-status-banner success";
    el.aiBadge.textContent = `🤖 Deteksi AI: BENAR! "${item.name}" adalah ${actualLabel}.`;

    animateThrowToBin(item, chosenCategory, () => {
      pickNextTrash();
      setPersonMood("normal", "Siap memilah");
      state.busy = false;
    });
  } else {
    setPersonMood("crying", "Salah! Menangis");
    state.score -= getPenaltyForLevel(state.level);
    state.lives = Math.max(0, state.lives - 1);
    updateHud();
    bumpPill(el.scorePill);
    bumpPill(el.livesPill);

    if (state.lives <= 0) {
      triggerGameOver(`Salah memilih kategori untuk "${item.name}" (${actualLabel}) dan seluruh nyawamu habis!`);
      return;
    }

    SoundFX.wrong();
    el.aiBadge.className = "ai-status-banner error";
    el.aiBadge.textContent = `🤖 Deteksi AI: SALAH! "${item.name}" bukan ${chosenCategory === "organic" ? "Sampah Organik" : "Sampah Nonorganik"}. Ulangi sampah ini sampai benar!`;
    el.captionBox.innerHTML = `Score dikurangi <strong>-${getPenaltyForLevel(state.level)}</strong> (bisa minus). Pilih ulang <strong>${item.name}</strong> sampai tepat.`;

    setTimeout(() => {
      state.busy = false;
    }, 350);
  }
}

function advanceLevel() {
  const minScore = getMinScoreForLevel(state.level);
  if (state.score < minScore || state.lives <= 0) return;

  saveHistory(`Lulus Lv.${state.level}`);
  state.historySavedForRun = false;

  SoundFX.levelUp();
  state.level += 1;
  state.levelStartScore = state.score;
  state.lives = Math.min(MAX_LIVES, state.lives + 1);
  setPersonMood("happy", `Naik ke Level ${state.level}!`);
  updateHud();
  bumpPill(el.levelPill);

  el.aiBadge.className = "ai-status-banner success";
  el.aiBadge.textContent = `🤖 Deteksi AI: Selamat! Masuk ke Level ${state.level} (Target Min Score: ${getMinScoreForLevel(state.level)}).`;
  el.captionBox.innerHTML = `Level <strong>${state.level}</strong> dimulai! Waktu <strong>30 detik</strong> direset.`;

  pickNextTrash();
  startRoundTimer();
}

function retryCurrentLevel() {
  stopTimer();
  el.gameOverModal.classList.add("hidden");
  state.score = state.levelStartScore;
  state.lives = MAX_LIVES;
  state.timeLeft = MAX_TIMER;
  state.started = true;
  state.busy = false;
  state.historySavedForRun = false;

  el.chooseOrganicBtn.disabled = false;
  el.chooseInorganicBtn.disabled = false;
  pickNextTrash();
  setPersonMood("normal", "Siap memilah");
  updateHud();

  el.aiBadge.className = "ai-status-banner";
  el.aiBadge.textContent = `🤖 Deteksi AI: Mengulang Level ${state.level}. Ayo coba lagi!`;
  el.captionBox.innerHTML = `Capai minimal <strong>${getMinScoreForLevel(state.level)}</strong> score untuk naik level.`;
  startRoundTimer();
}

function resetGame(showTutorial = false) {
  stopTimer();
  el.gameOverModal.classList.add("hidden");
  state.score = 0;
  state.levelStartScore = 0;
  state.level = 1;
  state.lives = MAX_LIVES;
  state.timeLeft = MAX_TIMER;
  state.started = !showTutorial;
  state.busy = false;
  state.historySavedForRun = false;
  state.currentItem = TRASH_ITEMS[0];

  el.chooseOrganicBtn.disabled = false;
  el.chooseInorganicBtn.disabled = false;
  el.trashVisual.innerHTML = renderTrashSvg(state.currentItem, 92);
  el.trashName.textContent = state.currentItem.name;
  setPersonMood("normal", "Siap memilah");
  updateHud();

  el.aiBadge.className = "ai-status-banner";
  el.aiBadge.textContent = "🤖 Deteksi AI: Siap memeriksa pilihan sampahmu.";
  el.captionBox.innerHTML = `Capai minimal <strong>${getMinScoreForLevel(1)}</strong> score untuk naik ke Level 2.`;

  if (showTutorial) {
    el.tutorialModal.classList.remove("hidden");
  } else {
    startRoundTimer();
  }
}

// Event Listeners
el.startLevel1Btn.addEventListener("click", () => {
  SoundFX.click();
  el.tutorialModal.classList.add("hidden");
  state.started = true;
  el.aiBadge.textContent = "🤖 Deteksi AI: Level 1 dimulai! Pilah sampah ke kategori yang benar.";
  startRoundTimer();
});

el.tutorialBtn.addEventListener("click", () => {
  SoundFX.click();
  stopTimer();
  state.started = false;
  el.tutorialModal.classList.remove("hidden");
});

el.chooseOrganicBtn.addEventListener("click", () => handleChoice("organic"));
el.chooseInorganicBtn.addEventListener("click", () => handleChoice("inorganic"));
el.binOrganic.addEventListener("click", () => handleChoice("organic"));
el.binInorganic.addEventListener("click", () => handleChoice("inorganic"));

el.nextLevelBtn.addEventListener("click", advanceLevel);

el.retrySameLevelBtn.addEventListener("click", () => {
  SoundFX.click();
  retryCurrentLevel();
});

el.restartAllBtn.addEventListener("click", () => {
  SoundFX.click();
  resetGame(false);
});

el.gameOverHistoryBtn.addEventListener("click", () => {
  SoundFX.click();
  renderHistoryModal();
  el.historyModal.classList.remove("hidden");
});

el.historyBtn.addEventListener("click", () => {
  SoundFX.click();
  renderHistoryModal();
  el.historyModal.classList.remove("hidden");
});

el.closeHistoryBtn.addEventListener("click", () => {
  SoundFX.click();
  el.historyModal.classList.add("hidden");
});

el.clearHistoryBtn.addEventListener("click", () => {
  SoundFX.wrong();
  localStorage.removeItem(HISTORY_KEY);
  renderHistoryModal();
});

el.resetBtn.addEventListener("click", () => {
  SoundFX.wrong();
  saveHistory("Direset");
  resetGame(false);
});

// Inisialisasi awal
el.binOrganicSvg.innerHTML = renderBinSvg("organic");
el.binInorganicSvg.innerHTML = renderBinSvg("inorganic");
el.personAvatar.innerHTML = renderPersonSvg("normal");
el.trashVisual.innerHTML = renderTrashSvg(state.currentItem, 92);
el.trashName.textContent = state.currentItem.name;
updateHud();
