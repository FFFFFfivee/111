const sessionKey = "qingfei-team-session-v1";

let session = loadSession();
let team = null;
let view = session.code ? "team" : "welcome";
let liveTimer = null;

const $teamApp = document.querySelector("#teamApp");

function loadSession() {
  try {
    return JSON.parse(localStorage.getItem(sessionKey)) || {};
  } catch {
    return {};
  }
}

function saveSession() {
  localStorage.setItem(sessionKey, JSON.stringify(session));
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || "请求失败");
  return data;
}

async function boot() {
  const url = new URL(location.href);
  const codeFromUrl = url.searchParams.get("team");
  if (codeFromUrl && !session.code) {
    session.code = codeFromUrl.toUpperCase();
    view = "join";
    saveSession();
  }
  if (session.code && session.userId) {
    await refreshTeam();
  } else {
    render();
  }
}

async function refreshTeam() {
  clearInterval(liveTimer);
  try {
    const data = await api(`/api/teams/${session.code}`);
    team = data.team;
    view = session.userId ? "team" : "join";
  } catch {
    team = null;
    view = "welcome";
    session = {};
    saveSession();
  }
  render();
  if (view === "team") {
    liveTimer = setInterval(renderTeamTimes, 1000);
    setTimeout(refreshTeam, 15000);
  }
}

function render() {
  const views = {
    welcome: renderWelcome,
    join: renderJoin,
    team: renderTeam,
    settings: renderSettings,
  };
  $teamApp.innerHTML = `<section class="screen">${views[view]()}</section>`;
  bind();
}

function renderWelcome() {
  const now = localDateTimeValue();
  return `
    <div class="topbar">
      <div class="brand">
        <div class="mark">队</div>
        <div>
          <h1>戒烟小队</h1>
          <p>和同学一起看见坚持的天数。</p>
        </div>
      </div>
    </div>
    <section class="team-landing">
      <strong>一起戒，比一个人硬扛更容易。</strong>
      <span>创建小队后，把链接发给同学。大家加入后就能在线查看彼此已坚持多久、今天是否无烟、共同少抽了多少根。</span>
    </section>
    <form id="createForm" class="form-panel">
      <div class="field">
        <label for="teamName">小队名称</label>
        <input id="teamName" name="teamName" maxlength="20" value="同学戒烟小队" />
      </div>
      <div class="field">
        <label for="name">你的昵称</label>
        <input id="name" name="name" maxlength="12" value="我" />
      </div>
      <div class="field">
        <label for="startedAt">开始戒烟时间</label>
        <input id="startedAt" name="startedAt" type="datetime-local" value="${now}" />
      </div>
      <div class="field">
        <label for="daily">以前每天大约几根</label>
        <input id="daily" name="daily" type="number" min="1" max="80" value="10" />
      </div>
      <button class="primary-btn" type="submit">创建小队</button>
    </form>
    <form id="joinByCodeForm" class="form-panel">
      <div class="field">
        <label for="code">已有小队码</label>
        <input id="code" name="code" maxlength="8" placeholder="比如 A1B2C3" />
      </div>
      <button class="secondary-btn" type="submit">加入小队</button>
    </form>
  `;
}

function renderJoin() {
  const now = localDateTimeValue();
  return `
    <div class="view-title">
      <div>
        <h1>加入小队</h1>
        <p>小队码 ${escapeHtml(session.code || "")}</p>
      </div>
      <button class="icon-btn" data-action="backHome">←</button>
    </div>
    <form id="joinForm" class="form-panel">
      <div class="field">
        <label for="name">你的昵称</label>
        <input id="name" name="name" maxlength="12" value="同学" />
      </div>
      <div class="field">
        <label for="startedAt">开始戒烟时间</label>
        <input id="startedAt" name="startedAt" type="datetime-local" value="${now}" />
      </div>
      <div class="field">
        <label for="daily">以前每天大约几根</label>
        <input id="daily" name="daily" type="number" min="1" max="80" value="10" />
      </div>
      <button class="primary-btn" type="submit">确认加入</button>
    </form>
  `;
}

function renderTeam() {
  if (!team) return `<div class="empty">正在加载小队...</div>`;
  const myMember = getMyMember();
  return `
    <div class="view-title">
      <div>
        <h1>${escapeHtml(team.name)}</h1>
        <p>小队码 ${team.code}</p>
      </div>
      <button class="icon-btn" data-action="share">↗</button>
    </div>
    <section class="team-hero">
      <div><span>今日无烟</span><strong>${team.smokeFreeToday}/${team.members.length}</strong></div>
      <div><span>共同少抽</span><strong>${team.totalAvoided}</strong></div>
      <div><span>成员</span><strong>${team.members.length}</strong></div>
    </section>
    ${myMember ? `
      <section class="panel">
        <h2>我的状态</h2>
        <div class="health-item">
          <div>
            <strong id="myLiveTime">${formatDuration(myMember.ms)}</strong>
            <span>${myMember.todaySmoked ? "今天记录过抽烟，计划继续" : "今天还保持无烟"}</span>
          </div>
          <button class="secondary-btn" data-action="toggleSmoke">${myMember.todaySmoked ? "改为无烟" : "今天抽了"}</button>
        </div>
      </section>
    ` : ""}
    <section class="panel">
      <h2>同学天数</h2>
      <div class="member-list">
        ${team.members
          .slice()
          .sort((a, b) => b.ms - a.ms)
          .map((member) => `
            <article class="member-card">
              <div class="avatar">${escapeHtml(member.name.slice(0, 1))}</div>
              <div>
                <strong>${escapeHtml(member.name)}</strong>
                <p class="muted"><span data-live-member="${member.id}">${formatDuration(member.ms)}</span></p>
                <div class="tag-row">
                  <span class="tag">${member.avoided} 根</span>
                  <span class="tag ${member.todaySmoked ? "red" : ""}">${member.todaySmoked ? "今日波动" : "今日无烟"}</span>
                </div>
              </div>
              ${member.id !== session.userId ? `<button class="secondary-btn" data-action="cheer" data-id="${member.id}">鼓励</button>` : `<button class="ghost-btn" data-action="settings">设置</button>`}
            </article>
          `).join("")}
      </div>
    </section>
    <section class="panel">
      <h2>小队动态</h2>
      <div class="feed-list">
        ${team.events.slice(0, 8).map((event) => `
          <div class="feed-item">
            <strong>${escapeHtml(event.text)}</strong>
            <span>${formatDate(event.createdAt)}</span>
          </div>
        `).join("") || `<div class="empty">还没有动态。</div>`}
      </div>
    </section>
    <section class="panel">
      <h2>邀请链接</h2>
      <div class="share-box">
        <span>${shareUrl()}</span>
        <button class="secondary-btn" data-action="share">复制</button>
      </div>
    </section>
  `;
}

function renderSettings() {
  const member = getMyMember();
  if (!member) return renderWelcome();
  return `
    <div class="view-title">
      <div>
        <h1>我的设置</h1>
        <p>调整后小队会看到新的天数。</p>
      </div>
      <button class="icon-btn" data-action="team">←</button>
    </div>
    <form id="settingsForm" class="form-panel">
      <div class="field">
        <label for="name">昵称</label>
        <input id="name" name="name" maxlength="12" value="${escapeHtml(member.name)}" />
      </div>
      <div class="field">
        <label for="startedAt">开始戒烟时间</label>
        <input id="startedAt" name="startedAt" type="datetime-local" value="${toInputDate(member.startedAt)}" />
      </div>
      <div class="field">
        <label for="daily">以前每天大约几根</label>
        <input id="daily" name="daily" type="number" min="1" max="80" value="${member.daily}" />
      </div>
      <button class="primary-btn" type="submit">保存</button>
      <button class="danger-btn" type="button" data-action="leave">退出当前小队</button>
    </form>
  `;
}

function bind() {
  document.querySelector("#createForm")?.addEventListener("submit", onCreate);
  document.querySelector("#joinByCodeForm")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code").trim().toUpperCase();
    if (!code) return toast("请输入小队码");
    session = { code };
    saveSession();
    view = "join";
    render();
  });
  document.querySelector("#joinForm")?.addEventListener("submit", onJoin);
  document.querySelector("#settingsForm")?.addEventListener("submit", onSettings);
  document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", () => onAction(button));
  });
}

async function onCreate(event) {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(event.currentTarget));
  try {
    const data = await api("/api/teams", {
      method: "POST",
      body: JSON.stringify({ ...form, startedAt: new Date(form.startedAt).toISOString() }),
    });
    session = { code: data.team.code, userId: data.userId };
    team = data.team;
    saveSession();
    view = "team";
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function onJoin(event) {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(event.currentTarget));
  try {
    const data = await api(`/api/teams/${session.code}/join`, {
      method: "POST",
      body: JSON.stringify({ ...form, startedAt: new Date(form.startedAt).toISOString() }),
    });
    session.userId = data.userId;
    team = data.team;
    saveSession();
    view = "team";
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function onSettings(event) {
  event.preventDefault();
  const form = Object.fromEntries(new FormData(event.currentTarget));
  try {
    const data = await api(`/api/teams/${session.code}/members/${session.userId}`, {
      method: "PATCH",
      body: JSON.stringify({ ...form, startedAt: new Date(form.startedAt).toISOString() }),
    });
    team = data.team;
    view = "team";
    render();
  } catch (error) {
    toast(error.message);
  }
}

async function onAction(button) {
  const action = button.dataset.action;
  if (action === "backHome") {
    session = {};
    saveSession();
    view = "welcome";
    render();
  }
  if (action === "team") {
    view = "team";
    render();
  }
  if (action === "settings") {
    view = "settings";
    render();
  }
  if (action === "leave") {
    session = {};
    saveSession();
    team = null;
    view = "welcome";
    render();
  }
  if (action === "share") {
    await navigator.clipboard?.writeText(shareUrl());
    toast("邀请链接已复制");
  }
  if (action === "cheer") {
    try {
      const data = await api(`/api/teams/${session.code}/events`, {
        method: "POST",
        body: JSON.stringify({ type: "cheer", userId: session.userId, targetId: button.dataset.id }),
      });
      team = data.team;
      toast("已经鼓励");
      render();
    } catch (error) {
      toast(error.message);
    }
  }
  if (action === "toggleSmoke") {
    const member = getMyMember();
    try {
      const data = await api(`/api/teams/${session.code}/members/${session.userId}`, {
        method: "PATCH",
        body: JSON.stringify({
          todaySmoked: !member.todaySmoked,
          smokedDelta: member.todaySmoked ? -1 : 1,
        }),
      });
      team = data.team;
      render();
    } catch (error) {
      toast(error.message);
    }
  }
}

function getMyMember() {
  return team?.members.find((member) => member.id === session.userId);
}

function renderTeamTimes() {
  if (!team) return;
  const now = Date.now();
  team.members.forEach((member) => {
    member.ms = Math.max(0, now - new Date(member.startedAt).getTime());
    document.querySelector(`[data-live-member="${member.id}"]`)?.replaceChildren(formatDuration(member.ms));
  });
  const myMember = getMyMember();
  const myTime = document.querySelector("#myLiveTime");
  if (myMember && myTime) myTime.textContent = formatDuration(myMember.ms);
}

function shareUrl() {
  return `${location.origin}${location.pathname}?team=${team?.code || session.code}`;
}

function localDateTimeValue() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return now.toISOString().slice(0, 16);
}

function toInputDate(date) {
  const next = new Date(date);
  next.setMinutes(next.getMinutes() - next.getTimezoneOffset());
  return next.toISOString().slice(0, 16);
}

function formatDuration(ms) {
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}天${hours}时`;
  if (hours > 0) return `${hours}时${minutes}分`;
  return `${Math.max(0, minutes)}分钟`;
}

function formatDate(date) {
  const d = new Date(date);
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[char]));
}

function toast(message) {
  const existing = document.querySelector(".toast");
  if (existing) existing.remove();
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1800);
}

boot();
