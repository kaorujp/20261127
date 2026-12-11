const questionText = document.getElementById("questionText");
const questionNumber = document.getElementById("questionNumber");
const choicesContainer = document.getElementById("choices");
const progressText = document.getElementById("progressText");
const progressPercent = document.getElementById("progressPercent");
const progressBar = document.getElementById("progressBar");
const prevButton = document.getElementById("prevButton");
const nextButton = document.getElementById("nextButton");
const resultSection = document.getElementById("result");
const scoreText = document.getElementById("scoreText");
const restartButton = document.getElementById("restartButton");
const teamResultName = document.getElementById("teamResultName");
const accuracyText = document.getElementById("accuracyText");
const rankBadge = document.getElementById("rankBadge");

const startScreen = document.getElementById("startScreen");
const quizScreen = document.getElementById("quizScreen");
const teamNameInput = document.getElementById("teamName");
const sessionCodeInput = document.getElementById("sessionCode");
const submitStatus = document.getElementById("submitStatus");
const startButton = document.getElementById("startButton");
const shuffleToggle = document.getElementById("shuffleToggle");
const timerToggle = document.getElementById("timerToggle");
const timerDuration = document.getElementById("timerDuration");
const timerPanel = document.getElementById("timerPanel");
const timerText = document.getElementById("timerText");
const timerBar = document.getElementById("timerBar");

const explanationBox = document.getElementById("explanationBox");
const explanationText = document.getElementById("explanationText");
const answerFeedback = document.getElementById("answerFeedback");
const confettiLayer = document.getElementById("confettiLayer");

const presentationButton = document.getElementById("presentationButton");
const fullscreenButton = document.getElementById("fullscreenButton");
const muteButton = document.getElementById("muteButton");

const rankingPanel = document.getElementById("rankingPanel");
const rankingList = document.getElementById("rankingList");
const showRankingStart = document.getElementById("showRankingStart");
const showRankingResult = document.getElementById("showRankingResult");
const closeRanking = document.getElementById("closeRanking");
const resetRanking = document.getElementById("resetRanking");

const RANKING_KEY = "techQuizRankingV1";
const sessionCodeField = document.getElementById("sessionCodeField");
const hostSetup = document.getElementById("hostSetup");
const hostLoginButton = document.getElementById("hostLoginButton");
const hostLoginDialog = document.getElementById("hostLoginDialog");
const hostLoginForm = document.getElementById("hostLoginForm");
const hostPinInput = document.getElementById("hostPinInput");
const hostLoginStatus = document.getElementById("hostLoginStatus");
const closeHostLogin = document.getElementById("closeHostLogin");
const saveHostSettings = document.getElementById("saveHostSettings");
const hostSettingsStatus = document.getElementById("hostSettingsStatus");

let activeQuestions = [];
let currentIndex = 0;
let answers = {};
let locked = {};
let teamName = "グループ名未設定";
let timerSeconds = 60;
let timerEnabled = true;
let remainingSeconds = timerSeconds;
let timerId = null;
let questionStartedAt = 0;
let elapsedMilliseconds = 0;
let muted = false;
let audioContext = null;
let sessionCode = "tech-default";

const urlSession = new URLSearchParams(window.location.search).get("session")?.trim();
if (urlSession) {
  sessionCode = urlSession.slice(0, 64);
  sessionCodeInput.value = sessionCode;
} else {
  sessionCodeInput.value = sessionCode;
}

const hostMode = new URLSearchParams(window.location.search).get("host") === "1";
let hostPin = hostMode ? (sessionStorage.getItem("techQuizHostPin") || "") : "";
let quizSettings = {
  course: "short",
  shuffleEnabled: false,
  timerEnabled: true,
  timerSeconds: 60
};

sessionCodeField.hidden = !hostMode;
hostLoginButton.hidden = !hostMode;
hostSetup.hidden = !(hostMode && hostPin);
showRankingStart.hidden = !hostMode;
showRankingResult.hidden = !hostMode;

function applySettings(settings) {
  quizSettings = {
    course: settings.course === "all" ? "all" : "short",
    shuffleEnabled: Boolean(settings.shuffleEnabled),
    timerEnabled: Boolean(settings.timerEnabled),
    timerSeconds: [30, 45, 60].includes(Number(settings.timerSeconds))
      ? Number(settings.timerSeconds)
      : 60
  };

  const courseInput = document.querySelector(`input[name="course"][value="${quizSettings.course}"]`);
  if (courseInput) courseInput.checked = true;
  shuffleToggle.checked = quizSettings.shuffleEnabled;
  timerToggle.checked = quizSettings.timerEnabled;
  timerDuration.value = String(quizSettings.timerSeconds);
}

async function loadQuizSettings() {
  try {
    const response = await fetch(`/api/settings?session=${encodeURIComponent(sessionCode)}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    applySettings(data.settings || quizSettings);
  } catch (error) {
    applySettings(quizSettings);
  }
}

function getHostSettingsPayload() {
  const course = document.querySelector('input[name="course"]:checked')?.value || "short";
  return {
    course,
    shuffleEnabled: shuffleToggle.checked,
    timerEnabled: timerToggle.checked,
    timerSeconds: Number(timerDuration.value) || 60
  };
}

async function saveHostSettingsToServer(pin) {
  const settings = getHostSettingsPayload();
  const response = await fetch(`/api/settings?session=${encodeURIComponent(sessionCode)}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-host-pin": pin
    },
    body: JSON.stringify({ ...settings, hostPin: pin })
  });

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `HTTP ${response.status}`);
  }

  const data = await response.json();
  applySettings(data.settings);
  return data.settings;
}

function shuffleArray(items) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

function stopTimer() {
  if (timerId !== null) {
    window.clearInterval(timerId);
    timerId = null;
  }
}

function startTimer() {
  stopTimer();
  if (!timerEnabled || locked[activeQuestions[currentIndex].id]) {
    timerPanel.hidden = !timerEnabled;
    return;
  }

  remainingSeconds = timerSeconds;
  questionStartedAt = Date.now();
  timerPanel.hidden = false;
  updateTimerDisplay();

  timerId = window.setInterval(() => {
    remainingSeconds -= 0.1;
    if (remainingSeconds <= 0) {
      remainingSeconds = 0;
      updateTimerDisplay();
      handleTimeout();
      return;
    }
    updateTimerDisplay();
  }, 100);
}

function updateTimerDisplay() {
  const shown = Math.max(0, Math.ceil(remainingSeconds));
  timerText.textContent = `${shown}秒`;
  const percent = timerSeconds > 0 ? (remainingSeconds / timerSeconds) * 100 : 0;
  timerBar.style.width = `${percent}%`;
  timerPanel.classList.toggle("urgent", remainingSeconds <= 10);
}

function handleTimeout() {
  stopTimer();
  const question = activeQuestions[currentIndex];
  locked[question.id] = true;
  answers[question.id] = null;
  elapsedMilliseconds += timerSeconds * 1000;

  answerFeedback.hidden = false;
  answerFeedback.className = "answer-feedback timeout";
  answerFeedback.textContent = "タイムアップ！ グループで答えを確認しましょう。";
  choicesContainer.querySelectorAll("button").forEach((button) => {
    button.disabled = true;
  });
  nextButton.disabled = false;
  playTimeoutSound();
}

function renderQuestion() {
  stopTimer();
  const question = activeQuestions[currentIndex];
  const total = activeQuestions.length;
  const progress = ((currentIndex + 1) / total) * 100;

  questionNumber.textContent = `Q${currentIndex + 1}`;
  questionText.textContent = question.question;
  progressText.textContent = `問題 ${currentIndex + 1} / ${total}`;
  progressPercent.textContent = `${progress}%`;
  progressBar.style.width = `${progress}%`;

  choicesContainer.replaceChildren();
  answerFeedback.hidden = true;
  answerFeedback.textContent = "";
  explanationBox.hidden = true;
  explanationBox.open = false;
  explanationText.textContent = "";

  const explanation = question.explanation ?? question.description ?? question.onePoint ?? question["ワンポイント"];
  if (typeof explanation === "string" && explanation.trim()) {
    explanationText.textContent = explanation;
  }

  Object.entries(question.choices).forEach(([choiceId, choiceText]) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "choice";

    if (answers[question.id] === choiceId) {
      button.classList.add("selected");
    }

    const id = document.createElement("span");
    id.className = "choice-id";
    id.textContent = choiceId;

    const label = document.createElement("span");
    label.textContent = choiceText;

    button.append(id, label);

    if (locked[question.id]) {
      button.disabled = true;
      if (choiceId === question.answer) button.classList.add("correct-choice");
      if (answers[question.id] === choiceId && choiceId !== question.answer) {
        button.classList.add("wrong-choice");
      }
    }

    button.addEventListener("click", () => selectAnswer(choiceId));
    choicesContainer.appendChild(button);
  });

  if (locked[question.id]) {
    if (answers[question.id] === question.answer) {
      answerFeedback.hidden = false;
      answerFeedback.className = "answer-feedback correct";
      answerFeedback.textContent = "正解！";
    } else if (answers[question.id] == null) {
      answerFeedback.hidden = false;
      answerFeedback.className = "answer-feedback timeout";
      answerFeedback.textContent = "タイムアップ！ グループで答えを確認しましょう。";
    } else {
      answerFeedback.hidden = false;
      answerFeedback.className = "answer-feedback wrong";
      answerFeedback.textContent = `不正解。正解は「${question.answer}」です。`;
    }

    if (typeof explanation === "string" && explanation.trim()) {
      explanationBox.hidden = false;
    }
  }

  prevButton.disabled = currentIndex === 0;
  nextButton.disabled = !locked[question.id];
  nextButton.textContent = currentIndex === total - 1 ? "結果を見る" : "次へ";

  if (!locked[question.id]) startTimer();
  else timerPanel.hidden = true;
}

function selectAnswer(choiceId) {
  const question = activeQuestions[currentIndex];
  if (locked[question.id]) return;

  stopTimer();
  elapsedMilliseconds += questionStartedAt ? Date.now() - questionStartedAt : 0;
  answers[question.id] = choiceId;
  locked[question.id] = true;

  if (choiceId === question.answer) {
    playCorrectSound();
    createConfetti();
  } else {
    playWrongSound();
  }

  renderQuestion();
}

prevButton.addEventListener("click", () => {
  if (currentIndex > 0) {
    currentIndex -= 1;
    renderQuestion();
  }
});

nextButton.addEventListener("click", () => {
  const question = activeQuestions[currentIndex];
  if (!locked[question.id]) return;

  if (currentIndex < activeQuestions.length - 1) {
    currentIndex += 1;
    renderQuestion();
  } else {
    showResult();
  }
});

function getScore() {
  return activeQuestions.reduce((score, question) => {
    return score + (answers[question.id] === question.answer ? 1 : 0);
  }, 0);
}

function getRank(score, total) {
  const accuracy = total ? score / total : 0;
  if (accuracy === 1) {
    return { title: "テックマスター チーム", badge: "Sランク" };
  }
  if (accuracy >= 0.8) {
    return { title: "未来のテッククリエイター", badge: "Aランク" };
  }
  if (accuracy >= 0.6) {
    return { title: "テックチャレンジャー", badge: "Bランク" };
  }
  return { title: "テック探検チーム", badge: "Cランク" };
}

function showResult() {
  stopTimer();
  quizScreen.hidden = true;
  rankingPanel.hidden = true;
  resultSection.hidden = false;

  const total = activeQuestions.length;
  const score = getScore();
  const accuracy = total ? Math.round((score / total) * 100) : 0;
  const rank = getRank(score, total);

  rankBadge.textContent = rank.badge;
  rankBadge.dataset.rank = rank.badge;
  scoreText.textContent = `${rank.title}`;
  teamResultName.textContent = `${teamName}：${total}問中 ${score}問正解！`;
  accuracyText.textContent = `正答率 ${accuracy}% ｜ 回答時間 ${formatElapsed(elapsedMilliseconds)}`;

  const localRecord = { teamName, score, total, accuracy, elapsedMilliseconds };
  saveRanking(localRecord);
  submitScore(localRecord, rank.title);

  if (accuracy === 100) createConfetti(90);
}

function formatElapsed(milliseconds) {
  const seconds = Math.max(0, Math.round(milliseconds / 1000));
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes > 0 ? `${minutes}分${rest}秒` : `${rest}秒`;
}

restartButton.addEventListener("click", () => {
  stopTimer();
  currentIndex = 0;
  answers = {};
  locked = {};
  elapsedMilliseconds = 0;
  resultSection.hidden = true;
  quizScreen.hidden = true;
  startScreen.hidden = false;
  confettiLayer.replaceChildren();
});

startButton.addEventListener("click", async () => {
  teamName = teamNameInput.value.trim() || "グループ名未設定";
  sessionCode = hostMode
    ? (sessionCodeInput.value.trim() || "tech-default")
    : sessionCode;

  await loadQuizSettings();

  timerEnabled = quizSettings.timerEnabled;
  timerSeconds = quizSettings.timerSeconds;
  remainingSeconds = timerSeconds;

  const course = quizSettings.course;
  activeQuestions = course === "short"
    ? (quizSettings.shuffleEnabled ? shuffleArray(questions).slice(0, Math.min(5, questions.length)) : questions.slice(0, Math.min(5, questions.length)))
    : (quizSettings.shuffleEnabled ? shuffleArray(questions) : [...questions]);

  currentIndex = 0;
  answers = {};
  locked = {};
  elapsedMilliseconds = 0;
  startScreen.hidden = true;
  resultSection.hidden = true;
  quizScreen.hidden = false;
  rankingPanel.hidden = true;
  renderQuestion();
});

function getTodayKey() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function loadRanking() {
  try {
    return JSON.parse(localStorage.getItem(RANKING_KEY)) || [];
  } catch (error) {
    return [];
  }
}

function saveRanking(record) {
  const ranking = loadRanking();
  ranking.push({
    ...record,
    date: getTodayKey(),
    createdAt: Date.now()
  });
  localStorage.setItem(RANKING_KEY, JSON.stringify(ranking));
}

function renderRanking() {
  const today = getTodayKey();
  const ranking = loadRanking()
    .filter((record) => record.date === today)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
      return a.elapsedMilliseconds - b.elapsedMilliseconds;
    });

  rankingList.replaceChildren();

  if (ranking.length === 0) {
    const empty = document.createElement("li");
    empty.className = "ranking-empty";
    empty.textContent = "まだ記録がありません。";
    rankingList.appendChild(empty);
    return;
  }

  ranking.forEach((record, index) => {
    const item = document.createElement("li");
    item.className = "ranking-item";

    const rank = document.createElement("span");
    rank.className = "ranking-place";
    rank.textContent = `${index + 1}`;

    const team = document.createElement("strong");
    team.textContent = record.teamName;

    const detail = document.createElement("span");
    detail.textContent = `${record.score}/${record.total}問正解・正答率${record.accuracy}%・${formatElapsed(record.elapsedMilliseconds)}`;

    item.append(rank, team, detail);
    rankingList.appendChild(item);
  });
}

function openRanking() {
  renderRanking();
  rankingPanel.hidden = false;
}

showRankingStart.addEventListener("click", () => {
  window.location.href = `ranking.html?session=${encodeURIComponent(sessionCodeInput.value.trim() || "tech-default")}`;
});
showRankingResult.addEventListener("click", () => {
  window.location.href = `ranking.html?session=${encodeURIComponent(sessionCode)}`;
});

closeRanking.addEventListener("click", () => {
  rankingPanel.hidden = true;
});
resetRanking.addEventListener("click", () => {
  if (window.confirm("本日のランキングをすべて削除しますか？")) {
    localStorage.removeItem(RANKING_KEY);
    renderRanking();
  }
});

presentationButton.addEventListener("click", () => {
  document.body.classList.toggle("presentation-mode");
  const active = document.body.classList.contains("presentation-mode");
  presentationButton.setAttribute("aria-pressed", String(active));
  presentationButton.textContent = active ? "通常モード" : "プレゼンモード";
});

fullscreenButton.addEventListener("click", async () => {
  try {
    if (!document.fullscreenElement) {
      await document.documentElement.requestFullscreen();
      fullscreenButton.textContent = "全画面解除";
    } else {
      await document.exitFullscreen();
      fullscreenButton.textContent = "全画面表示";
    }
  } catch (error) {
    fullscreenButton.textContent = "全画面不可";
  }
});

document.addEventListener("fullscreenchange", () => {
  fullscreenButton.textContent = document.fullscreenElement ? "全画面解除" : "全画面表示";
});

muteButton.addEventListener("click", () => {
  muted = !muted;
  muteButton.setAttribute("aria-pressed", String(muted));
  muteButton.textContent = muted ? "効果音 OFF" : "効果音 ON";
  if (!muted) playUiSound();
});

function ensureAudioContext() {
  if (!audioContext) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) audioContext = new AudioContextClass();
  }
  if (audioContext?.state === "suspended") audioContext.resume();
  return audioContext;
}

function playTone(frequency, startOffset, duration, volume = 0.08, type = "sine") {
  if (muted) return;
  const context = ensureAudioContext();
  if (!context) return;

  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = type;
  oscillator.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, context.currentTime + startOffset);
  gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + startOffset + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(context.currentTime + startOffset);
  oscillator.stop(context.currentTime + startOffset + duration);
}

function playCorrectSound() {
  [523, 659, 784, 1047].forEach((frequency, index) => playTone(frequency, index * 0.09, 0.35, 0.09, "triangle"));
}

function playWrongSound() {
  playTone(180, 0, 0.28, 0.08, "sawtooth");
  playTone(140, 0.22, 0.35, 0.07, "sawtooth");
}

function playTimeoutSound() {
  playTone(220, 0, 0.18, 0.06, "square");
  playTone(180, 0.2, 0.18, 0.06, "square");
}

function playUiSound() {
  playTone(660, 0, 0.08, 0.05, "sine");
}

function createConfetti(count = 55) {
  confettiLayer.replaceChildren();
  const colors = ["#3159d9", "#ffca28", "#ff5a67", "#31b67a", "#9b67d6"];

  for (let i = 0; i < count; i += 1) {
    const piece = document.createElement("i");
    piece.style.setProperty("--x", `${Math.random() * 100}vw`);
    piece.style.setProperty("--drift", `${Math.random() * 240 - 120}px`);
    piece.style.setProperty("--delay", `${Math.random() * 0.35}s`);
    piece.style.setProperty("--duration", `${1.8 + Math.random() * 1.5}s`);
    piece.style.background = colors[i % colors.length];
    confettiLayer.appendChild(piece);
  }

  window.setTimeout(() => confettiLayer.replaceChildren(), 3600);
}

async function submitScore(record, rankTitle) {
  submitStatus.textContent = "ランキングへスコア送信中...";
  submitStatus.className = "submit-status sending";

  try {
    const response = await fetch(`/api/scores?session=${encodeURIComponent(sessionCode)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        groupName: record.teamName,
        score: record.score,
        totalQuestions: record.total,
        elapsedSeconds: Math.round(record.elapsedMilliseconds / 1000),
        rankTitle
      })
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();

    submitStatus.textContent = data.saved
      ? "ランキングへの送信が完了しました。"
      : "このグループのより良い記録はすでに登録されています。";
    submitStatus.className = "submit-status success";
  } catch (error) {
    submitStatus.textContent = "サーバーへの送信に失敗しました。ローカルランキングには保存済みです。";
    submitStatus.className = "submit-status error";
  }
}

hostLoginButton.addEventListener("click", () => {
  hostLoginStatus.textContent = "";
  hostPinInput.value = "";
  hostLoginDialog.showModal();
  hostPinInput.focus();
});

closeHostLogin.addEventListener("click", () => hostLoginDialog.close());

hostLoginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const pin = hostPinInput.value.trim();
  if (!pin) {
    hostLoginStatus.textContent = "パスコードを入力してください。";
    hostLoginStatus.className = "submit-status error";
    return;
  }

  sessionCode = sessionCodeInput.value.trim() || "tech-default";
  hostLoginStatus.textContent = "認証中...";

  try {
    await saveHostSettingsToServer(pin);
    hostPin = pin;
    sessionStorage.setItem("techQuizHostPin", pin);
    hostSetup.hidden = false;
    hostLoginStatus.textContent = "ホスト認証が完了しました。";
    hostLoginStatus.className = "submit-status success";
    hostLoginDialog.close();
  } catch (error) {
    hostLoginStatus.textContent = error.message === "Unauthorized"
      ? "パスコードが違います。"
      : "ホスト認証に失敗しました。";
    hostLoginStatus.className = "submit-status error";
  }
});

saveHostSettings.addEventListener("click", async () => {
  if (!hostPin) {
    hostSettingsStatus.textContent = "ホスト認証が必要です。";
    hostSettingsStatus.className = "submit-status error";
    return;
  }

  sessionCode = sessionCodeInput.value.trim() || "tech-default";
  hostSettingsStatus.textContent = "設定を保存中...";

  try {
    await saveHostSettingsToServer(hostPin);
    hostSettingsStatus.textContent = "開催回設定を保存しました。";
    hostSettingsStatus.className = "submit-status success";
  } catch (error) {
    hostSettingsStatus.textContent = error.message === "Unauthorized"
      ? "ホスト認証が無効です。再認証してください。"
      : "設定の保存に失敗しました。";
    hostSettingsStatus.className = "submit-status error";
  }
});

loadQuizSettings();
