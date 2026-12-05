import "./style.css";
import { Game } from "./game";
import { getLevel, LEVEL_COUNT, REWARD, TREADMILL_MULT, type LevelDef } from "./levels";
import { loadSave, writeSave, formatFull, formatShort } from "./save";
import { clampSpeed, formatSpeed, moveSpeedFor, BASE_MOVE } from "./speed";
import type { TrailStyle } from "./effects";

interface ShopItem {
  id: string;
  name: string;
  icon: string;
  desc: string;
  price: bigint;
  trail?: TrailStyle;
}

const SHOP: ShopItem[] = [
  { id: "footprints", name: "발자국", icon: "👣", desc: "걸어가면 뒤에 발자국이 남아요", price: 1n },
  { id: "rainbow", name: "무지개 꼬리", icon: "🌈", desc: "앞으로 가면 뒤에 무지개가 따라와요", price: 1n, trail: "rainbow" },
  { id: "fire", name: "불꽃 꼬리", icon: "🔥", desc: "앞으로 가면 뒤에 불꽃이 피어올라요", price: 1n, trail: "fire" },
  { id: "star", name: "별가루 꼬리", icon: "✨", desc: "앞으로 가면 뒤에 반짝이 가루가 흩날려요", price: 1n, trail: "star" },
];

const save = loadSave();
save.speed = clampSpeed(save.speed);

const app = document.getElementById("app")!;
const game = new Game(app);

// ---------- HUD ----------
const hud = document.createElement("div");
hud.id = "hud";
hud.innerHTML = `
  <div class="top-left panel">
    <div id="levelName">⌨️ 키보드 월드</div>
    <div id="deaths" class="sub"></div>
  </div>
  <div class="top-right">
    <div class="panel trophy" id="trophy" title=""></div>
    <button id="btnShop">🛒 상점</button>
    <button id="btnLevels">🗺️ 레벨</button>
  </div>
  <div class="help">키보드를 누를수록 빨라져요 · WASD/방향키: 이동 · Space: 장애물 점프 · 드래그: 시점 · R: 처음부터</div>
  <div id="toast"></div>
  <div class="speedbar panel">
    <div class="speed-row">
      <span class="label">⚡ 속도</span>
      <b id="speedValue" class="speed-value">1</b>
      <span id="tapPop" class="tap-pop"></span>
    </div>
    <div class="speed-now" id="speedNow"></div>
  </div>
  <div class="touch">
    <div class="pad">
      <button data-k="KeyW">▲</button><button data-k="KeyA">◀</button><button data-k="KeyS">▼</button><button data-k="KeyD">▶</button>
    </div>
    <button class="jump" data-k="Space">점프</button>
    <button class="tap" data-tap>⌨️ 누르기</button>
  </div>
`;
app.appendChild(hud);

const overlay = document.createElement("div");
overlay.id = "overlay";
app.appendChild(overlay);

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
let currentLevel: LevelDef | null = null;

function persist(): void {
  writeSave(save);
}

function refreshTrophies(): void {
  const el = $("trophy");
  el.textContent = `🏆 ${formatShort(save.trophies)}`;
  el.title = `${formatFull(save.trophies)} 트로피`;
}

function refreshSpeed(): void {
  const mult = moveSpeedFor(save.speed) / BASE_MOVE;
  $("speedValue").textContent = formatSpeed(save.speed);
  const onMill = game.onTreadmill() > 1;
  $("speedNow").innerHTML = onMill
    ? `<span class="mill">🏃 ${TREADMILL_MULT}× 런닝기구 위! 키 한 번에 +${TREADMILL_MULT}</span> · 이동 ×${mult.toFixed(2)}`
    : `키 한 번에 +1 · 이동 ×${mult.toFixed(2)} · <span class="order">${TREADMILL_MULT}× 런닝기구 위에서 누르면 ${TREADMILL_MULT}배!</span>`;
  game.setMoveSpeed(moveSpeedFor(save.speed));
}

let lastSaved = 0;
let popTimer = 0;
/** 키를 누를 때마다 속도가 올라간다 */
function tapSpeed(): void {
  const gain = game.tapGain();
  save.speed = clampSpeed(save.speed + gain);
  const now = performance.now();
  if (now - lastSaved > 500) {
    lastSaved = now;
    persist();
  }
  refreshSpeed();
  const pop = $("tapPop");
  pop.textContent = `+${formatSpeed(gain)}`;
  pop.classList.remove("show");
  void pop.offsetWidth;
  pop.classList.add("show");
  clearTimeout(popTimer);
  popTimer = window.setTimeout(() => pop.classList.remove("show"), 400);
}

function applyCosmetics(): void {
  const trailItem = SHOP.find((s) => s.trail && save.equipped.includes(s.id));
  game.setCosmetics(save.equipped.includes("footprints"), trailItem?.trail ?? null);
}

let toastTimer = 0;
function toast(msg: string): void {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove("show"), 1600);
}

// 터치 버튼
document.querySelectorAll<HTMLButtonElement>(".touch [data-k]").forEach((b) => {
  const k = b.dataset.k!;
  b.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    game.setVirtualKey(k, true);
  });
  for (const ev of ["pointerup", "pointerleave", "pointercancel"]) b.addEventListener(ev, () => game.setVirtualKey(k, false));
});

document.querySelector<HTMLButtonElement>("[data-tap]")!.addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (currentLevel && !overlay.classList.contains("show")) tapSpeed();
});
window.addEventListener("keydown", (e) => {
  if (e.repeat || !currentLevel || overlay.classList.contains("show")) return;
  tapSpeed();
});
window.addEventListener("beforeunload", persist);
// 런닝기구에 올라가고 내려올 때 안내 문구 갱신
let wasOnMill = false;
setInterval(() => {
  const on = game.onTreadmill() > 1;
  if (on !== wasOnMill) {
    wasOnMill = on;
    refreshSpeed();
    if (on) toast(`🏃 ${TREADMILL_MULT}× 런닝기구! 키보드를 마구 누르세요`);
  }
}, 150);

// ---------- 화면들 ----------
function showOverlay(html: string): void {
  overlay.innerHTML = `<div class="modal">${html}</div>`;
  overlay.classList.add("show");
  game.paused = true;
}

function hideOverlay(): void {
  overlay.classList.remove("show");
  overlay.innerHTML = "";
  game.paused = false;
}

function isUnlocked(id: number): boolean {
  return id === 1 || save.cleared.includes(id - 1);
}

const PER_PAGE = 24;
const PAGES = Math.ceil(LEVEL_COUNT / PER_PAGE);
/** 아직 깨지 않은 가장 앞 레벨 */
function frontierLevel(): number {
  let id = 1;
  while (id < LEVEL_COUNT && save.cleared.includes(id)) id++;
  return id;
}
let menuPage = -1;

function showMenu(page?: number): void {
  if (page !== undefined) menuPage = page;
  if (menuPage < 0) menuPage = Math.floor((frontierLevel() - 1) / PER_PAGE);
  menuPage = Math.max(0, Math.min(PAGES - 1, menuPage));
  const first = menuPage * PER_PAGE + 1;
  const last = Math.min(LEVEL_COUNT, first + PER_PAGE - 1);
  let cards = "";
  for (let id = first; id <= last; id++) {
    const lv = getLevel(id)!;
    const unlocked = isUnlocked(id);
    const cleared = save.cleared.includes(id);
    cards += `<button class="level-card ${unlocked ? "" : "locked"}" data-level="${id}" ${unlocked ? "" : "disabled"} style="--c:${lv.color}">
      <span class="lv">Lv.${id}</span>
      <span class="name">${lv.name}</span>
      <span class="desc">${unlocked ? lv.desc : "이전 레벨을 성공하면 열려요"}</span>
      <span class="status">${cleared ? "✅ 성공" : unlocked ? "▶ 도전" : "🔒 잠김"}</span>
    </button>`;
  }
  showOverlay(`
    <h1>⌨️ 키보드 월드</h1>
    <p class="lead">키보드를 누를수록 빨라져요! 장애물은 점프로 넘고 <b class="enter">Enter</b> 키에 도착하면 성공!<br/>
    성공 보상: <b class="gold">${formatFull(REWARD)} 🏆</b> · 레벨 ${LEVEL_COUNT}개 (성공 ${save.cleared.length}개)</p>
    <div class="pager">
      <button id="pgFirst" class="ghost" ${menuPage === 0 ? "disabled" : ""}>⏮</button>
      <button id="pgPrev" class="ghost" ${menuPage === 0 ? "disabled" : ""}>◀</button>
      <span>Lv.${first} – ${last} <small>(${menuPage + 1}/${PAGES})</small></span>
      <button id="pgNext" class="ghost" ${menuPage === PAGES - 1 ? "disabled" : ""}>▶</button>
      <button id="pgLast" class="ghost" ${menuPage === PAGES - 1 ? "disabled" : ""}>⏭</button>
      <button id="pgFront">도전할 레벨로</button>
    </div>
    <div class="levels">${cards}</div>
    <div class="actions">
      <button id="menuShop">🛒 상점</button>
      ${currentLevel ? `<button id="menuBack" class="ghost">계속하기</button>` : ""}
    </div>
  `);
  overlay.querySelectorAll<HTMLButtonElement>("[data-level]").forEach((b) =>
    b.addEventListener("click", () => startLevel(getLevel(Number(b.dataset.level))!)),
  );
  $("pgFirst").addEventListener("click", () => showMenu(0));
  $("pgPrev").addEventListener("click", () => showMenu(menuPage - 1));
  $("pgNext").addEventListener("click", () => showMenu(menuPage + 1));
  $("pgLast").addEventListener("click", () => showMenu(PAGES - 1));
  $("pgFront").addEventListener("click", () => showMenu(Math.floor((frontierLevel() - 1) / PER_PAGE)));
  $("menuShop").addEventListener("click", () => showShop(() => showMenu()));
  document.getElementById("menuBack")?.addEventListener("click", hideOverlay);
}

function showShop(back: () => void): void {
  const items = SHOP.map((it) => {
    const owned = save.owned.includes(it.id);
    const equipped = save.equipped.includes(it.id);
    const canBuy = save.trophies >= it.price;
    let btn: string;
    if (!owned) btn = `<button data-buy="${it.id}" ${canBuy ? "" : "disabled"}>${canBuy ? "구매" : "트로피 부족"}</button>`;
    else btn = `<button data-equip="${it.id}" class="${equipped ? "on" : "ghost"}">${equipped ? "장착 중 ✔" : "장착"}</button>`;
    return `<div class="shop-item">
      <div class="icon">${it.icon}</div>
      <div class="info"><div class="name">${it.name}</div><div class="desc">${it.desc}</div></div>
      <div class="price">${formatFull(it.price)} 🏆</div>
      ${btn}
    </div>`;
  }).join("");
  showOverlay(`
    <h2>🛒 상점</h2>
    <p class="lead">보유 트로피: <b class="gold">${formatFull(save.trophies)} 🏆</b></p>
    <div class="shop">${items}</div>
    <p class="hint">꼬리 효과는 한 번에 하나만 장착돼요. 발자국은 함께 쓸 수 있어요.</p>
    <div class="actions"><button id="shopBack" class="ghost">돌아가기</button></div>
  `);
  overlay.querySelectorAll<HTMLButtonElement>("[data-buy]").forEach((b) =>
    b.addEventListener("click", () => {
      const it = SHOP.find((s) => s.id === b.dataset.buy)!;
      if (save.trophies < it.price || save.owned.includes(it.id)) return;
      save.trophies -= it.price;
      save.owned.push(it.id);
      equip(it);
      persist();
      refreshTrophies();
      showShop(back);
    }),
  );
  overlay.querySelectorAll<HTMLButtonElement>("[data-equip]").forEach((b) =>
    b.addEventListener("click", () => {
      const it = SHOP.find((s) => s.id === b.dataset.equip)!;
      if (save.equipped.includes(it.id)) save.equipped = save.equipped.filter((id) => id !== it.id);
      else equip(it);
      persist();
      applyCosmetics();
      showShop(back);
    }),
  );
  $("shopBack").addEventListener("click", back);
}

function equip(it: ShopItem): void {
  if (it.trail) save.equipped = save.equipped.filter((id) => !SHOP.find((s) => s.id === id)?.trail);
  if (!save.equipped.includes(it.id)) save.equipped.push(it.id);
  applyCosmetics();
}

function startLevel(lv: LevelDef): void {
  currentLevel = lv;
  menuPage = Math.floor((lv.id - 1) / PER_PAGE);
  game.loadLevel(lv);
  $("levelName").textContent = `Lv.${lv.id} ${lv.name}`;
  $("deaths").textContent = "떨어진 횟수 0";
  hideOverlay();
}

function showWin(): void {
  const lv = currentLevel!;
  save.trophies += REWARD;
  if (!save.cleared.includes(lv.id)) save.cleared.push(lv.id);
  persist();
  refreshTrophies();
  const next = getLevel(lv.id + 1);
  showOverlay(`
    <h1>🎉 성공!</h1>
    <p class="lead">Lv.${lv.id} ${lv.name} 클리어 · 떨어진 횟수 ${game.deaths}</p>
    <div class="reward">+${formatFull(REWARD)} 🏆</div>
    <p class="lead">보유 트로피: <b class="gold">${formatFull(save.trophies)}</b></p>
    <div class="actions">
      ${next ? `<button id="winNext">다음 레벨 ▶</button>` : `<div class="lead">🏁 모든 레벨 완료!</div>`}
      <button id="winRetry" class="ghost">다시 하기</button>
      <button id="winShop" class="ghost">🛒 상점</button>
      <button id="winMenu" class="ghost">레벨 선택</button>
    </div>
  `);
  if (next) $("winNext").addEventListener("click", () => startLevel(next));
  $("winRetry").addEventListener("click", () => startLevel(lv));
  // 상점에서 돌아오면 레벨 선택으로 (보상 중복 방지)
  $("winShop").addEventListener("click", () => showShop(() => showMenu()));
  $("winMenu").addEventListener("click", () => showMenu());
}

game.onWin = showWin;
game.onDeath = (d) => {
  $("deaths").textContent = `떨어진 횟수 ${d}`;
  toast("💥 떨어졌다! 다시 시작");
};
game.onCheckpoint = () => toast("🚩 체크포인트!");

$("btnShop").addEventListener("click", (e) => {
  (e.currentTarget as HTMLElement).blur();
  showShop(() => (currentLevel ? hideOverlay() : showMenu()));
});
$("btnLevels").addEventListener("click", (e) => {
  (e.currentTarget as HTMLElement).blur();
  showMenu();
});
window.addEventListener("keydown", (e) => {
  if (e.code === "Escape" && overlay.classList.contains("show") && currentLevel) hideOverlay();
  else if (e.code === "KeyR" && !overlay.classList.contains("show") && currentLevel) {
    game.restart();
    $("deaths").textContent = "떨어진 횟수 0";
  }
});

refreshTrophies();
refreshSpeed();
applyCosmetics();
game.loadLevel(getLevel(1)!);
showMenu();
