const storeKey = "qingfei-demo-v1";

const defaultState = {
  activeTab: "home",
  profile: null,
  group: null,
  records: [],
  tasks: [],
  rescue: null,
  cheers: [],
};

let state = loadState();
let tickTimer = null;
let rescueTimer = null;

const $app = document.querySelector("#app");

const tabs = [
  { id: "home", label: "首页", icon: "⌁" },
  { id: "record", label: "记录", icon: "+" },
  { id: "team", label: "小队", icon: "队" },
  { id: "insights", label: "洞察", icon: "◎" },
  { id: "me", label: "我的", icon: "☉" },
];

const triggers = ["压力", "饭后", "无聊", "社交", "咖啡", "喝酒", "情绪低落", "习惯动作"];
const moods = ["平稳", "焦虑", "烦躁", "疲惫", "开心", "低落"];

const dailyTasks = [
  "今天把第一根烟推迟 15 分钟",
  "饭后走 5 分钟",
  "把烟和打火机移出视线",
  "想抽烟前先喝一杯水",
  "记录一次烟瘾出现的场景",
  "睡前看一次今天的进步",
  "给自己准备一个无烟替代动作",
];

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(storeKey));
    return normalizeState({ ...defaultState, ...saved });
  } catch {
    return normalizeState({ ...defaultState });
  }
}

function normalizeState(nextState) {
  if (nextState.profile && !nextState.group) {
    nextState.group = createDefaultGroup(nextState.profile.name || "我");
  }
  if (!Array.isArray(nextState.cheers)) nextState.cheers = [];
  if (nextState.activeTab === "badges") nextState.activeTab = "team";
  return nextState;
}

function saveState() {
  localStorage.setItem(storeKey, JSON.stringify(state));
}

function render() {
  clearTimers();
  ensureTasks();

  if (!state.profile) {
    $app.innerHTML = renderSetup();
    bindSetup();
    return;
  }

  $app.innerHTML = `
    <section class="screen">
      ${renderCurrentTab()}
    </section>
    ${renderNav()}
    ${state.rescue ? renderRescueModal() : ""}
  `;

  bindCommon();
  bindTab();
  if (state.rescue) bindRescue();
  if (state.activeTab === "home") {
    tickTimer = setInterval(updateLiveHome, 1000);
  }
}

function renderSetup() {
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  return `
    <section class="screen setup-screen">
      <div class="topbar">
        <div class="brand">
          <div class="mark">⌁</div>
          <div>
            <h1>清肺日记</h1>
            <p>从这一刻，给身体一点空间。</p>
          </div>
        </div>
      </div>
      <div class="hero-metric">
        <div class="breath-ring" style="--progress: 72%"></div>
        <div class="metric-copy">
          <div class="label">今天开始</div>
          <div class="value">无烟</div>
          <div class="sub">记录每个关键时刻</div>
        </div>
      </div>
      <form id="setupForm" class="form-panel">
        <div class="field">
          <label for="name">你的名字或昵称</label>
          <input id="name" name="name" type="text" maxlength="12" value="我" />
        </div>
        <div class="field">
          <label for="teamName">小队名称</label>
          <input id="teamName" name="teamName" type="text" maxlength="16" value="同学戒烟小队" />
        </div>
        <div class="field">
          <label for="mode">戒烟方式</label>
          <select id="mode" name="mode">
            <option value="quit">立即戒烟</option>
            <option value="reduce">逐步减少</option>
            <option value="observe">先观察记录</option>
          </select>
        </div>
        <div class="field">
          <label for="startedAt">开始时间</label>
          <input id="startedAt" name="startedAt" type="datetime-local" value="${now.toISOString().slice(0, 16)}" />
        </div>
        <div class="field">
          <label for="daily">以前每天大约几根</label>
          <input id="daily" name="daily" type="number" min="1" max="80" value="15" />
        </div>
        <div class="field">
          <label for="price">一包烟价格</label>
          <input id="price" name="price" type="number" min="1" step="0.5" value="40" />
        </div>
        <button class="primary-btn" type="submit">开始体验</button>
      </form>
    </section>
  `;
}

function bindSetup() {
  document.querySelector("#setupForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    state.profile = {
      name: form.get("name").trim() || "我",
      mode: form.get("mode"),
      startedAt: new Date(form.get("startedAt")).toISOString(),
      daily: Number(form.get("daily")) || 15,
      price: Number(form.get("price")) || 40,
    };
    state.group = createDefaultGroup(state.profile.name, form.get("teamName").trim() || "同学戒烟小队");
    state.activeTab = "home";
    saveState();
    render();
  });
}

function renderCurrentTab() {
  const views = {
    home: renderHome,
    record: renderRecord,
    team: renderTeam,
    insights: renderInsights,
    me: renderMe,
  };
  return views[state.activeTab]();
}

function renderHome() {
  const stats = getStats();
  const health = getHealthMilestones(stats.hours);
  const task = state.tasks[0];
  return `
    <div class="topbar">
      <div class="brand">
        <div class="mark">⌁</div>
        <div>
          <h1>清肺日记</h1>
          <p>${statusText()}</p>
        </div>
      </div>
      <span class="pill">${modeLabel(state.profile.mode)}</span>
    </div>
    <div class="hero-metric">
      <div class="breath-ring" style="--progress: ${Math.min(100, stats.days * 8 + 18)}%"></div>
      <div class="metric-copy">
        <div class="label">已坚持</div>
        <div class="value" id="liveTime">${formatDuration(stats.ms)}</div>
        <div class="sub">${stats.nextLabel}</div>
      </div>
    </div>
    <div class="stats-grid grid">
      <div class="stat"><strong>${stats.avoided}</strong><span>少抽根数</span></div>
      <div class="stat"><strong>¥${stats.saved}</strong><span>节省金额</span></div>
      <div class="stat"><strong>${stats.lifeHours}h</strong><span>身体时间</span></div>
    </div>
    <div class="cta-row">
      <button class="primary-btn" data-action="startRescue">我现在想抽烟</button>
      <button class="secondary-btn" data-action="quickRecord">记录一次</button>
    </div>
    <section class="panel">
      <h2>今日任务</h2>
      <div class="health-item">
        <div>
          <strong>${task.text}</strong>
          <span>${task.done ? "今天已完成" : "一点点就够了"}</span>
        </div>
        <button class="${task.done ? "ghost-btn" : "secondary-btn"}" data-action="toggleTask">${task.done ? "已完成" : "完成"}</button>
      </div>
    </section>
    <section class="panel">
      <h2>小队状态</h2>
      ${renderTeamSummary()}
    </section>
    <section class="panel">
      <h2>身体恢复</h2>
      <div class="health-list">
        ${health.map((item) => `
          <div class="health-item">
            <div>
              <strong>${item.title}</strong>
              <span>${item.detail}</span>
            </div>
            <div class="progress-bar" aria-label="${item.title}"><i style="--w:${item.progress}%"></i></div>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

function renderTeam() {
  const team = getTeamData();
  return `
    <div class="view-title">
      <div>
        <h1>${escapeHtml(state.group.name)}</h1>
        <p>小队码 ${state.group.code}，同学可以用它加入。</p>
      </div>
      <button class="icon-btn" data-action="shareTeam" aria-label="分享">↗</button>
    </div>
    <section class="team-hero">
      <div>
        <span>今日无烟</span>
        <strong>${team.smokeFreeToday}/${team.members.length}</strong>
      </div>
      <div>
        <span>共同少抽</span>
        <strong>${team.totalAvoided}</strong>
      </div>
      <div>
        <span>互相鼓励</span>
        <strong>${team.cheerCount}</strong>
      </div>
    </section>
    <section class="panel">
      <h2>同学状态</h2>
      <div class="member-list">
        ${team.members.map((member) => `
          <article class="member-card">
            <div class="avatar">${escapeHtml(member.name.slice(0, 1))}</div>
            <div>
              <strong>${escapeHtml(member.name)}</strong>
              <p class="muted">${member.status}</p>
              <div class="tag-row">
                <span class="tag">${member.streak}</span>
                <span class="tag ${member.risk === "高" ? "red" : ""}">${member.risk}风险</span>
              </div>
            </div>
            <button class="secondary-btn" data-action="cheerMember" data-member="${escapeHtml(member.name)}">鼓励</button>
          </article>
        `).join("")}
      </div>
    </section>
    <section class="panel">
      <h2>小队动态</h2>
      <div class="feed-list">
        ${team.feed.map((item) => `
          <div class="feed-item">
            <strong>${escapeHtml(item.title)}</strong>
            <span>${escapeHtml(item.detail)}</span>
          </div>
        `).join("")}
      </div>
    </section>
    <section class="panel">
      <h2>邀请同学</h2>
      <div class="share-box">
        <span>${location.origin}${location.pathname}?team=${state.group.code}</span>
        <button class="secondary-btn" data-action="shareTeam">复制</button>
      </div>
    </section>
  `;
}

function renderRecord() {
  return `
    <div class="view-title">
      <div>
        <h1>记录</h1>
        <p>把烟瘾变成可看见的数据。</p>
      </div>
      <button class="icon-btn" data-action="clearRecordForm" aria-label="清空">↺</button>
    </div>
    <form id="recordForm" class="form-panel">
      <div class="field">
        <label>这次是</label>
        <div class="segmented" data-segment="type">
          <button type="button" class="active" data-value="urge">想抽</button>
          <button type="button" data-value="resisted">忍住了</button>
          <button type="button" data-value="smoked">抽了</button>
        </div>
        <input type="hidden" name="type" value="urge" />
      </div>
      <div class="field">
        <label for="trigger">诱因</label>
        <select id="trigger" name="trigger">${triggers.map((item) => `<option>${item}</option>`).join("")}</select>
      </div>
      <div class="field">
        <label for="mood">情绪</label>
        <select id="mood" name="mood">${moods.map((item) => `<option>${item}</option>`).join("")}</select>
      </div>
      <div class="field">
        <label for="intensity">烟瘾强度</label>
        <div class="range-wrap">
          <input id="intensity" name="intensity" type="range" min="1" max="10" value="6" />
          <strong id="intensityValue">6</strong>
        </div>
      </div>
      <div class="field">
        <label for="note">备注</label>
        <textarea id="note" name="note" placeholder="比如：晚饭后，手里空下来就想抽。"></textarea>
      </div>
      <button class="primary-btn" type="submit">保存记录</button>
    </form>
    <section class="panel">
      <h2>最近记录</h2>
      ${renderRecordsList(5)}
    </section>
  `;
}

function renderInsights() {
  const insights = getInsights();
  return `
    <div class="view-title">
      <div>
        <h1>洞察</h1>
        <p>找到容易被点燃的时刻。</p>
      </div>
    </div>
    <div class="stats-grid grid">
      <div class="stat"><strong>${insights.successRate}%</strong><span>抵抗率</span></div>
      <div class="stat"><strong>${insights.topTrigger}</strong><span>高频诱因</span></div>
      <div class="stat"><strong>${insights.riskHour}</strong><span>高风险时段</span></div>
    </div>
    <section class="panel">
      <h2>诱因排行</h2>
      <div class="insight-list">
        ${insights.triggerRows.map((row) => `
          <div class="insight-row">
            <div><strong>${row.name}</strong><span>${row.count} 次</span></div>
            <div class="progress-bar"><i style="--w:${row.width}%"></i></div>
          </div>
        `).join("") || `<div class="empty">保存几次记录后，这里会长出你的规律。</div>`}
      </div>
    </section>
    <section class="panel">
      <h2>建议</h2>
      <div class="health-item">
        <div>
          <strong>${insights.tipTitle}</strong>
          <span>${insights.tip}</span>
        </div>
      </div>
    </section>
  `;
}

function renderBadges() {
  const stats = getStats();
  const badges = [
    { icon: "1", title: "第一天", desc: "已经正式开始", ok: stats.hours >= 24 },
    { icon: "3", title: "三天关口", desc: "撑过最难熬的早期", ok: stats.hours >= 72 },
    { icon: "7", title: "第一周", desc: "新的节奏正在出现", ok: stats.hours >= 168 },
    { icon: "¥", title: "省下 100 元", desc: "钱回到自己手里", ok: stats.saved >= 100 },
    { icon: "+", title: "少抽 100 根", desc: "身体少承受很多次刺激", ok: stats.avoided >= 100 },
    { icon: "✓", title: "抵抗 10 次", desc: "关键时刻赢了十次", ok: countType("resisted") >= 10 },
  ];
  return `
    <div class="view-title">
      <div>
        <h1>成就</h1>
        <p>每一步都算数。</p>
      </div>
    </div>
    <section class="panel">
      <h2>里程碑</h2>
      <div class="achievements-list">
        ${badges.map((badge) => `
          <div class="achievement ${badge.ok ? "" : "locked"}">
            <div class="badge">${badge.icon}</div>
            <div>
              <strong>${badge.title}</strong>
              <p class="muted">${badge.desc}</p>
            </div>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

function renderMe() {
  return `
    <div class="view-title">
      <div>
        <h1>我的</h1>
        <p>按你的节奏调整。</p>
      </div>
    </div>
    <form id="settingsForm" class="form-panel">
      <div class="field">
        <label for="name">你的名字或昵称</label>
        <input id="name" name="name" type="text" maxlength="12" value="${escapeHtml(state.profile.name || "我")}" />
      </div>
      <div class="field">
        <label for="teamName">小队名称</label>
        <input id="teamName" name="teamName" type="text" maxlength="16" value="${escapeHtml(state.group.name)}" />
      </div>
      <div class="field">
        <label for="mode">戒烟方式</label>
        <select id="mode" name="mode">
          ${["quit", "reduce", "observe"].map((mode) => `<option value="${mode}" ${state.profile.mode === mode ? "selected" : ""}>${modeLabel(mode)}</option>`).join("")}
        </select>
      </div>
      <div class="field">
        <label for="daily">以前每天大约几根</label>
        <input id="daily" name="daily" type="number" min="1" max="80" value="${state.profile.daily}" />
      </div>
      <div class="field">
        <label for="price">一包烟价格</label>
        <input id="price" name="price" type="number" min="1" step="0.5" value="${state.profile.price}" />
      </div>
      <button class="primary-btn" type="submit">保存设置</button>
      <button class="danger-btn" type="button" data-action="resetDemo">重置 Demo</button>
    </form>
    <section class="panel">
      <h2>说明</h2>
      <div class="health-item">
        <div>
          <strong>健康恢复为通用参考</strong>
          <span>如有戒断不适或基础疾病，请咨询医生。</span>
        </div>
      </div>
    </section>
  `;
}

function renderNav() {
  return `
    <nav class="bottom-nav" aria-label="主导航">
      ${tabs.map((tab) => `
        <button class="nav-btn ${state.activeTab === tab.id ? "active" : ""}" data-tab="${tab.id}">
          <i>${tab.icon}</i>${tab.label}
        </button>
      `).join("")}
    </nav>
  `;
}

function renderRecordsList(limit) {
  const records = state.records.slice(0, limit);
  if (!records.length) return `<div class="empty">还没有记录。下一次烟瘾出现时，把它留下来。</div>`;
  return `<div class="records-list">${records.map((record) => `
    <article class="record-item">
      <header>
        <strong>${typeLabel(record.type)}</strong>
        <span class="muted">${formatDate(record.createdAt)}</span>
      </header>
      <div class="tag-row">
        <span class="tag">${record.trigger}</span>
        <span class="tag">${record.mood}</span>
        <span class="tag ${record.type === "smoked" ? "red" : ""}">强度 ${record.intensity}</span>
      </div>
      ${record.note ? `<p class="muted">${escapeHtml(record.note)}</p>` : ""}
    </article>
  `).join("")}</div>`;
}

function renderRescueModal() {
  const remain = Math.max(0, state.rescue.endsAt - Date.now());
  const total = state.rescue.totalMs;
  const progress = Math.round(((total - remain) / total) * 100);
  return `
    <div class="modal-backdrop">
      <div class="modal">
        <div class="topbar">
          <div>
            <h1>撑过这一阵</h1>
            <p class="muted">只处理接下来的几分钟。</p>
          </div>
          <button class="icon-btn" data-action="closeRescue">×</button>
        </div>
        <div class="timer" id="rescueTimer" style="--timer:${progress}%">${formatClock(remain)}</div>
        <div class="form-panel">
          <div class="field">
            <label for="rescueTrigger">现在的诱因</label>
            <select id="rescueTrigger">${triggers.map((item) => `<option>${item}</option>`).join("")}</select>
          </div>
          <button class="primary-btn" data-action="finishRescue" data-result="resisted">我忍住了</button>
          <button class="secondary-btn" data-action="finishRescue" data-result="smoked">我抽了</button>
        </div>
      </div>
    </div>
  `;
}

function bindCommon() {
  document.querySelectorAll("[data-tab]").forEach((button) => {
    button.addEventListener("click", () => {
      state.activeTab = button.dataset.tab;
      saveState();
      render();
    });
  });

  document.querySelectorAll("[data-action]").forEach((button) => {
    button.addEventListener("click", (event) => {
      const action = button.dataset.action;
      if (action === "startRescue") startRescue();
      if (action === "quickRecord") {
        state.activeTab = "record";
        saveState();
        render();
      }
      if (action === "toggleTask") toggleTask();
      if (action === "resetDemo") resetDemo();
      if (action === "clearRecordForm") render();
      if (action === "shareTeam") shareTeam();
      if (action === "cheerMember") cheerMember(button.dataset.member);
    });
  });
}

function bindTab() {
  if (state.activeTab === "record") bindRecordForm();
  if (state.activeTab === "me") bindSettingsForm();
}

function bindRecordForm() {
  const form = document.querySelector("#recordForm");
  const intensity = document.querySelector("#intensity");
  const value = document.querySelector("#intensityValue");

  intensity.addEventListener("input", () => {
    value.textContent = intensity.value;
  });

  document.querySelectorAll("[data-segment='type'] button").forEach((button) => {
    button.addEventListener("click", () => {
      document.querySelectorAll("[data-segment='type'] button").forEach((item) => item.classList.remove("active"));
      button.classList.add("active");
      form.elements.type.value = button.dataset.value;
    });
  });

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(form);
    addRecord({
      type: formData.get("type"),
      trigger: formData.get("trigger"),
      mood: formData.get("mood"),
      intensity: Number(formData.get("intensity")),
      note: formData.get("note").trim(),
    });
    toast("已经保存");
    render();
  });
}

function bindSettingsForm() {
  document.querySelector("#settingsForm").addEventListener("submit", (event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    state.profile = {
      ...state.profile,
      name: formData.get("name").trim() || "我",
      mode: formData.get("mode"),
      daily: Number(formData.get("daily")) || state.profile.daily,
      price: Number(formData.get("price")) || state.profile.price,
    };
    state.group = {
      ...state.group,
      name: formData.get("teamName").trim() || state.group.name,
    };
    saveState();
    toast("设置已保存");
    render();
  });
}

function bindRescue() {
  rescueTimer = setInterval(() => {
    const timer = document.querySelector("#rescueTimer");
    if (!timer || !state.rescue) return;
    const remain = Math.max(0, state.rescue.endsAt - Date.now());
    const progress = Math.round(((state.rescue.totalMs - remain) / state.rescue.totalMs) * 100);
    timer.textContent = formatClock(remain);
    timer.style.setProperty("--timer", `${progress}%`);
    if (remain <= 0) {
      finishRescue("resisted");
    }
  }, 1000);

  document.querySelectorAll(".modal [data-action]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.action === "closeRescue") {
        state.rescue = null;
        saveState();
        render();
      }
      if (button.dataset.action === "finishRescue") {
        finishRescue(button.dataset.result);
      }
    });
  });
}

function clearTimers() {
  clearInterval(tickTimer);
  clearInterval(rescueTimer);
}

function startRescue() {
  state.rescue = {
    startedAt: Date.now(),
    endsAt: Date.now() + 5 * 60 * 1000,
    totalMs: 5 * 60 * 1000,
  };
  saveState();
  render();
}

function finishRescue(result) {
  const trigger = document.querySelector("#rescueTrigger")?.value || "压力";
  addRecord({
    type: result,
    trigger,
    mood: result === "smoked" ? "烦躁" : "平稳",
    intensity: result === "smoked" ? 8 : 6,
    note: result === "smoked" ? "急救中记录为复吸，继续原计划。" : "完成 5 分钟急救。",
  });
  state.rescue = null;
  saveState();
  toast(result === "smoked" ? "已经记录，计划继续" : "这一次撑过去了");
  render();
}

function addRecord(record) {
  state.records.unshift({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    createdAt: new Date().toISOString(),
    ...record,
  });
  saveState();
}

function toggleTask() {
  state.tasks[0].done = !state.tasks[0].done;
  saveState();
  render();
}

function resetDemo() {
  if (!confirm("确定重置当前 Demo 数据吗？")) return;
  state = { ...defaultState, records: [], tasks: [], cheers: [] };
  localStorage.removeItem(storeKey);
  render();
}

function shareTeam() {
  const text = `加入我的戒烟小队：${state.group.name}，小队码 ${state.group.code}`;
  navigator.clipboard?.writeText(text);
  toast("小队邀请已复制");
}

function cheerMember(name) {
  state.cheers.unshift({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    name,
    createdAt: new Date().toISOString(),
  });
  saveState();
  toast(`已鼓励 ${name}`);
  render();
}

function ensureTasks() {
  const today = new Date().toDateString();
  if (state.tasks[0]?.date === today) return;
  const index = Math.floor(Date.now() / 86400000) % dailyTasks.length;
  state.tasks = [{ date: today, text: dailyTasks[index], done: false }];
  saveState();
}

function getStats() {
  const startedAt = new Date(state.profile.startedAt).getTime();
  const ms = Math.max(0, Date.now() - startedAt);
  const days = ms / 86400000;
  const hours = ms / 3600000;
  const smoked = countType("smoked");
  const expected = Math.floor(days * state.profile.daily);
  const avoided = Math.max(0, expected - smoked);
  const pricePerStick = state.profile.price / 20;
  const saved = Math.max(0, Math.round(avoided * pricePerStick));
  const lifeHours = Math.round((avoided * 11 / 60) * 10) / 10;
  return {
    ms,
    days,
    hours,
    avoided,
    saved,
    lifeHours,
    nextLabel: hours < 24 ? "今天先撑住" : `${Math.floor(days)} 天的选择正在累积`,
  };
}

function createDefaultGroup(ownerName, teamName = "同学戒烟小队") {
  return {
    code: Math.random().toString(36).slice(2, 7).toUpperCase(),
    name: teamName,
    ownerName,
    createdAt: new Date().toISOString(),
  };
}

function getTeamData() {
  const stats = getStats();
  const smokedToday = state.records.some((record) => record.type === "smoked" && new Date(record.createdAt).toDateString() === new Date().toDateString());
  const members = [
    {
      name: state.profile.name || "我",
      status: smokedToday ? "今天有一次波动，计划继续" : "今天还保持无烟",
      streak: formatDuration(stats.ms),
      risk: smokedToday ? "中" : "低",
      avoided: stats.avoided,
    },
    { name: "阿杰", status: "饭后烟瘾比较明显", streak: "2天4时", risk: "中", avoided: 28 },
    { name: "小林", status: "今天完成急救挑战", streak: "5天1时", risk: "低", avoided: 74 },
    { name: "晨晨", status: "晚上需要多一点提醒", streak: "18小时", risk: "高", avoided: 9 },
  ];
  const feed = [
    ...state.cheers.slice(0, 3).map((cheer) => ({
      title: `${state.profile.name || "我"} 鼓励了 ${cheer.name}`,
      detail: "同学之间的一句话，有时候很管用。",
    })),
    { title: "小林刚刚忍住了一次烟瘾", detail: "触发点：饭后，强度 7。" },
    { title: "阿杰完成了今日任务", detail: "把第一根烟推迟了 15 分钟。" },
    { title: "小队目标更新", detail: "今天一起少抽 30 根。" },
  ].slice(0, 5);
  return {
    members,
    feed,
    smokeFreeToday: members.filter((member) => member.risk !== "高").length,
    totalAvoided: members.reduce((sum, member) => sum + member.avoided, 0),
    cheerCount: state.cheers.length + 12,
  };
}

function renderTeamSummary() {
  const team = getTeamData();
  return `
    <div class="health-item">
      <div>
        <strong>${escapeHtml(state.group.name)}</strong>
        <span>${team.smokeFreeToday} 位同学今天保持无烟，共同少抽 ${team.totalAvoided} 根</span>
      </div>
      <button class="secondary-btn" data-tab="team">查看</button>
    </div>
  `;
}

function getHealthMilestones(hours) {
  return [
    { title: "20 分钟", detail: "心率开始回落", target: 20 / 60 },
    { title: "12 小时", detail: "一氧化碳水平下降", target: 12 },
    { title: "48 小时", detail: "嗅觉和味觉更敏锐", target: 48 },
    { title: "2 周", detail: "循环和肺功能改善", target: 336 },
  ].map((item) => ({
    ...item,
    progress: Math.min(100, Math.round((hours / item.target) * 100)),
  }));
}

function getInsights() {
  const relevant = state.records;
  const resisted = countType("resisted");
  const smoked = countType("smoked");
  const successRate = resisted + smoked ? Math.round((resisted / (resisted + smoked)) * 100) : 0;
  const triggerMap = countBy(relevant, "trigger");
  const hourMap = relevant.reduce((acc, record) => {
    const hour = new Date(record.createdAt).getHours();
    const bucket = `${String(hour).padStart(2, "0")}:00`;
    acc[bucket] = (acc[bucket] || 0) + 1;
    return acc;
  }, {});
  const triggerRows = Object.entries(triggerMap)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, count], _, arr) => ({ name, count, width: Math.round((count / arr[0][1]) * 100) }));
  const topTrigger = triggerRows[0]?.name || "暂无";
  const riskHour = Object.entries(hourMap).sort((a, b) => b[1] - a[1])[0]?.[0] || "暂无";
  return {
    successRate,
    topTrigger,
    riskHour,
    triggerRows,
    tipTitle: topTrigger === "暂无" ? "先积累几次记录" : `提前处理「${topTrigger}」`,
    tip: topTrigger === "暂无" ? "下一次烟瘾出现时，记录诱因、情绪和强度。" : `当它出现时，先离开原场景 3 分钟，再决定要不要抽。`,
  };
}

function countBy(items, key) {
  return items.reduce((acc, item) => {
    acc[item[key]] = (acc[item[key]] || 0) + 1;
    return acc;
  }, {});
}

function countType(type) {
  return state.records.filter((record) => record.type === type).length;
}

function updateLiveHome() {
  const target = document.querySelector("#liveTime");
  if (target) target.textContent = formatDuration(getStats().ms);
}

function modeLabel(mode) {
  return { quit: "立即戒烟", reduce: "逐步减少", observe: "观察记录" }[mode] || "立即戒烟";
}

function statusText() {
  const smokedToday = state.records.some((record) => record.type === "smoked" && new Date(record.createdAt).toDateString() === new Date().toDateString());
  if (smokedToday) return "今天有波动，计划继续。";
  if (state.records[0]?.type === "resisted") return "最近一次烟瘾已经过去。";
  return "今天保持清醒的节奏。";
}

function typeLabel(type) {
  return { urge: "想抽烟", resisted: "忍住了", smoked: "抽了" }[type] || "记录";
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

function formatClock(ms) {
  const total = Math.ceil(ms / 1000);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

function formatDate(date) {
  const d = new Date(date);
  return `${String(d.getMonth() + 1).padStart(2, "0")}/${String(d.getDate()).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (char) => ({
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

render();
