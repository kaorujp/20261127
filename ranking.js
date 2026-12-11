const params = new URLSearchParams(window.location.search);
const sessionCode = (params.get("session") || "tech-default").trim().slice(0, 64);

const liveSession = document.getElementById("liveSession");
const liveStatus = document.getElementById("liveStatus");
const liveRankingList = document.getElementById("liveRankingList");
const fullscreenButton = document.getElementById("fullscreenRanking");
const resetButton = document.getElementById("resetLiveRanking");
const hostSetupLink = document.getElementById("hostSetupLink");

liveSession.textContent = `開催回コード：${sessionCode}`;

function formatElapsed(seconds) {
  const value = Math.max(0, Number(seconds) || 0);
  const minutes = Math.floor(value / 60);
  const rest = value % 60;
  return minutes > 0 ? `${minutes}分${rest}秒` : `${rest}秒`;
}

async function fetchRanking() {
  try {
    const response = await fetch(`/api/scores?session=${encodeURIComponent(sessionCode)}`, {
      cache: "no-store"
    });

    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const data = await response.json();
    renderRanking(data.ranking || []);
    liveStatus.textContent = `最終更新：${new Date().toLocaleTimeString("ja-JP")}`;
  } catch (error) {
    liveStatus.textContent = "ランキングを取得できません。Vercel環境変数とNeon接続を確認してください。";
  }
}

function renderRanking(ranking) {
  liveRankingList.replaceChildren();

  if (ranking.length === 0) {
    const empty = document.createElement("li");
    empty.className = "live-empty";
    empty.textContent = "参加グループのスコアを待っています";
    liveRankingList.appendChild(empty);
    return;
  }

  ranking.slice(0, 8).forEach((record, index) => {
    const item = document.createElement("li");
    item.className = "live-ranking-item";

    const place = document.createElement("span");
    place.className = "live-place";
    place.textContent = String(index + 1);

    const team = document.createElement("strong");
    team.className = "live-team";
    team.textContent = record.group_name;

    const score = document.createElement("span");
    score.className = "live-score";
    score.textContent = `${record.score}/${record.total_questions}問正解`;

    const detail = document.createElement("span");
    detail.className = "live-detail";
    const accuracy = record.total_questions
      ? Math.round((record.score / record.total_questions) * 100)
      : 0;
    detail.textContent = `${record.rank_title} ｜ 正答率${accuracy}% ｜ ${formatElapsed(record.elapsed_seconds)}`;

    item.append(place, team, score, detail);
    liveRankingList.appendChild(item);
  });
}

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

resetButton.addEventListener("click", async () => {
  if (!window.confirm(`開催回「${sessionCode}」のランキングをすべて削除しますか？`)) return;

  if (!hostPin) {
    hostPin = window.prompt("ホストパスコードを入力してください") || "";
  }
  if (!hostPin) return;

  try {
    const response = await fetch(`/api/scores?session=${encodeURIComponent(sessionCode)}`, {
      method: "DELETE",
      headers: { "x-host-pin": hostPin },
      body: JSON.stringify({ hostPin })
    });
    if (response.status === 401) throw new Error("Unauthorized");
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    sessionStorage.setItem("techQuizHostPin", hostPin);
    await fetchRanking();
  } catch (error) {
    if (error.message === "Unauthorized") {
      hostPin = "";
      sessionStorage.removeItem("techQuizHostPin");
      liveStatus.textContent = "ホスト認証に失敗しました。パスコードを確認してください。";
    } else {
      liveStatus.textContent = "ランキングのリセットに失敗しました。";
    }
  }
});

const hostMode = params.get("host") === "1";
let hostPin = hostMode ? (sessionStorage.getItem("techQuizHostPin") || "") : "";

if (hostMode) {
  resetButton.hidden = false;
  hostSetupLink.hidden = false;
}

hostSetupLink.addEventListener("click", () => {
  window.location.href = `/?session=${encodeURIComponent(sessionCode)}&host=1`;
});

fetchRanking();
window.setInterval(fetchRanking, 2500);
