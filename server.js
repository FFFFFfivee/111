const http = require("http");
const fs = require("fs/promises");
const path = require("path");
const crypto = require("crypto");

const root = __dirname;
const dataDir = process.env.DATA_DIR || path.join(root, "data");
const dataFile = path.join(dataDir, "teams.json");
const port = Number(process.env.PORT || 4173);

const mime = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

async function ensureStore() {
  await fs.mkdir(dataDir, { recursive: true });
  try {
    await fs.access(dataFile);
  } catch {
    await fs.writeFile(dataFile, JSON.stringify({ teams: {} }, null, 2));
  }
}

async function readStore() {
  await ensureStore();
  return JSON.parse(await fs.readFile(dataFile, "utf8"));
}

async function writeStore(store) {
  await ensureStore();
  await fs.writeFile(dataFile, JSON.stringify(store, null, 2));
}

function json(res, status, body) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  res.end(JSON.stringify(body));
}

function getBody(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) req.destroy();
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch (error) {
        reject(error);
      }
    });
  });
}

function makeCode() {
  return crypto.randomBytes(3).toString("hex").toUpperCase();
}

function makeId() {
  return crypto.randomUUID();
}

function cleanText(value, fallback, max = 18) {
  const text = String(value || "").trim().slice(0, max);
  return text || fallback;
}

function teamResponse(team) {
  const now = Date.now();
  const members = team.members.map((member) => {
    const ms = Math.max(0, now - new Date(member.startedAt).getTime());
    const days = ms / 86400000;
    const avoided = Math.max(0, Math.floor(days * Number(member.daily || 10)) - Number(member.smoked || 0));
    return {
      ...member,
      ms,
      avoided,
      smokeFreeToday: !member.todaySmoked,
    };
  });
  return {
    ...team,
    members,
    totalAvoided: members.reduce((sum, member) => sum + member.avoided, 0),
    smokeFreeToday: members.filter((member) => member.smokeFreeToday).length,
  };
}

async function handleApi(req, res, url) {
  if (req.method === "OPTIONS") return json(res, 204, {});
  if (url.pathname === "/api/health") return json(res, 200, { ok: true });

  const createMatch = url.pathname === "/api/teams" && req.method === "POST";
  if (createMatch) {
    const body = await getBody(req);
    const store = await readStore();
    let code = makeCode();
    while (store.teams[code]) code = makeCode();

    const userId = makeId();
    const team = {
      code,
      name: cleanText(body.teamName, "同学戒烟小队", 20),
      createdAt: new Date().toISOString(),
      members: [
        {
          id: userId,
          name: cleanText(body.name, "我", 12),
          startedAt: body.startedAt || new Date().toISOString(),
          daily: Number(body.daily || 10),
          mode: body.mode || "quit",
          smoked: 0,
          todaySmoked: false,
          joinedAt: new Date().toISOString(),
        },
      ],
      events: [
        {
          id: makeId(),
          type: "created",
          text: "小队创建成功",
          createdAt: new Date().toISOString(),
        },
      ],
    };
    store.teams[code] = team;
    await writeStore(store);
    return json(res, 200, { userId, team: teamResponse(team) });
  }

  const teamMatch = url.pathname.match(/^\/api\/teams\/([A-Z0-9]+)$/);
  if (teamMatch && req.method === "GET") {
    const store = await readStore();
    const team = store.teams[teamMatch[1]];
    if (!team) return json(res, 404, { error: "找不到这个小队" });
    return json(res, 200, { team: teamResponse(team) });
  }

  const joinMatch = url.pathname.match(/^\/api\/teams\/([A-Z0-9]+)\/join$/);
  if (joinMatch && req.method === "POST") {
    const body = await getBody(req);
    const store = await readStore();
    const team = store.teams[joinMatch[1]];
    if (!team) return json(res, 404, { error: "找不到这个小队" });
    const userId = makeId();
    const member = {
      id: userId,
      name: cleanText(body.name, "同学", 12),
      startedAt: body.startedAt || new Date().toISOString(),
      daily: Number(body.daily || 10),
      mode: body.mode || "quit",
      smoked: 0,
      todaySmoked: false,
      joinedAt: new Date().toISOString(),
    };
    team.members.push(member);
    team.events.unshift({
      id: makeId(),
      type: "joined",
      text: `${member.name} 加入了小队`,
      createdAt: new Date().toISOString(),
    });
    await writeStore(store);
    return json(res, 200, { userId, team: teamResponse(team) });
  }

  const updateMatch = url.pathname.match(/^\/api\/teams\/([A-Z0-9]+)\/members\/([a-f0-9-]+)$/);
  if (updateMatch && req.method === "PATCH") {
    const body = await getBody(req);
    const store = await readStore();
    const team = store.teams[updateMatch[1]];
    if (!team) return json(res, 404, { error: "找不到这个小队" });
    const member = team.members.find((item) => item.id === updateMatch[2]);
    if (!member) return json(res, 404, { error: "找不到这个成员" });
    if (body.name !== undefined) member.name = cleanText(body.name, member.name, 12);
    if (body.startedAt !== undefined) member.startedAt = body.startedAt;
    if (body.daily !== undefined) member.daily = Number(body.daily || member.daily);
    if (body.todaySmoked !== undefined) member.todaySmoked = Boolean(body.todaySmoked);
    if (body.smokedDelta) member.smoked = Math.max(0, Number(member.smoked || 0) + Number(body.smokedDelta));
    member.updatedAt = new Date().toISOString();
    await writeStore(store);
    return json(res, 200, { team: teamResponse(team) });
  }

  const eventMatch = url.pathname.match(/^\/api\/teams\/([A-Z0-9]+)\/events$/);
  if (eventMatch && req.method === "POST") {
    const body = await getBody(req);
    const store = await readStore();
    const team = store.teams[eventMatch[1]];
    if (!team) return json(res, 404, { error: "找不到这个小队" });
    const actor = team.members.find((member) => member.id === body.userId);
    const target = team.members.find((member) => member.id === body.targetId);
    const text = body.type === "cheer" && actor && target
      ? `${actor.name} 鼓励了 ${target.name}`
      : cleanText(body.text, "小队有了新动态", 40);
    team.events.unshift({
      id: makeId(),
      type: body.type || "note",
      text,
      createdAt: new Date().toISOString(),
    });
    team.events = team.events.slice(0, 30);
    await writeStore(store);
    return json(res, 200, { team: teamResponse(team) });
  }

  return json(res, 404, { error: "接口不存在" });
}

async function serveFile(req, res, url) {
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/online.html";
  const filePath = path.normalize(path.join(root, pathname));
  if (!filePath.startsWith(root)) {
    res.writeHead(403);
    return res.end("Forbidden");
  }
  try {
    const content = await fs.readFile(filePath);
    res.writeHead(200, { "Content-Type": mime[path.extname(filePath)] || "application/octet-stream" });
    res.end(content);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("Not found");
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  try {
    if (url.pathname.startsWith("/api/")) return await handleApi(req, res, url);
    return await serveFile(req, res, url);
  } catch (error) {
    return json(res, 500, { error: "服务器出错", detail: error.message });
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`Qingfei Team is running on http://localhost:${port}`);
});
