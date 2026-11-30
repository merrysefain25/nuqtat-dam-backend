// Run with: npm test   (uses an in-memory MongoDB, no setup needed)
const { test, before, after } = require("node:test");
const assert = require("node:assert");
const { spawn } = require("node:child_process");
const path = require("node:path");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { io } = require("socket.io-client");

const PORT = 5055;
const BASE = `http://127.0.0.1:${PORT}`;
let mongod, server;

const call = async (method, url, body, token) => {
  const r = await fetch(BASE + url, {
    method,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: await r.json() };
};
const daysAgo = (n) => new Date(Date.now() - n * 86400000).toISOString();

const mkUser = async (name, role, extra) => {
  await call("POST", "/auth/register", { name, email: `${name}@t.com`, password: "Password123!", role });
  const l = await call("POST", "/auth/login", { email: `${name}@t.com`, password: "Password123!" });
  const token = l.body.token || l.body.accessToken;
  assert.ok(token, "login returned token: " + JSON.stringify(l.body));
  if (extra) await call("POST", "/donors", extra, token);
  return token;
};

before(async () => {
  mongod = await MongoMemoryServer.create();
  server = spawn("node", ["index.js"], {
    cwd: path.join(__dirname, ".."),
    env: { ...process.env, PORT, MONGO_URL: mongod.getUri("tests"), JWT_SECRET: "x".repeat(40), AUTH_RATE_LIMIT_MAX: "1000" },
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try { await fetch(BASE + "/"); break; } catch { await new Promise((r) => setTimeout(r, 200)); }
  }
});
after(async () => { server.kill(); await mongod.stop(); });

test("days since last donation is returned by profile without running the check", async () => {
  const t = await mkUser("dayd", "donor", { bloodType: "O", rh: "Negative", lastDonationDate: daysAgo(100) });
  const me = await call("GET", "/donors/me", null, t);
  assert.strictEqual(me.body.donor.daysSinceLastDonation, 100);
  assert.strictEqual(me.body.donor.eligibilityStatus, "Eligible");
});

test("emergency alert is stored for a donor who is logged out, then listed after login", async () => {
  const donor = await mkUser("don1", "donor", { bloodType: "O", rh: "Negative", lastDonationDate: daysAgo(90) });
  const recent = await mkUser("don2", "donor", { bloodType: "O", rh: "Negative", lastDonationDate: daysAgo(10) });
  const wrong = await mkUser("don3", "donor", { bloodType: "A", rh: "Positive" });
  const requester = await mkUser("req1", "requester");

  const r = await call("POST", "/blood-requests", { bloodType: "A", rh: "Positive", urgency: "emergency" }, requester);
  assert.strictEqual(r.status, 201, JSON.stringify(r.body));

  // donor logs in AFTER the request was created
  const list = await call("GET", "/notifications/me", null, donor);
  assert.strictEqual(list.body.unreadCount, 1);
  assert.match(list.body.notifications[0].message, /A\+/);
  // O- (eligible) and A+ (no donation) match; donor donated 10 days ago does not
  assert.strictEqual((await call("GET", "/notifications/me", null, recent)).body.unreadCount, 0);
  assert.strictEqual((await call("GET", "/notifications/me", null, wrong)).body.unreadCount, 1);

  // read + clear
  const id = list.body.notifications[0].id;
  assert.strictEqual((await call("PATCH", `/notifications/${id}/read`, null, donor)).status, 200);
  assert.strictEqual((await call("GET", "/notifications/me", null, donor)).body.unreadCount, 0);
  await call("DELETE", "/notifications/me", null, donor);
  assert.strictEqual((await call("GET", "/notifications/me", null, donor)).body.notifications.length, 0);
});

test("connected donor also gets the alert live over socket", async () => {
  const donor = await mkUser("live1", "donor", { bloodType: "B", rh: "Negative" });
  const requester = await mkUser("req2", "requester");
  const s = io(BASE, { auth: { token: donor } });
  await new Promise((res, rej) => { s.on("connect", res); s.on("connect_error", rej); });
  const got = new Promise((res) => s.on("emergency:new-request", res));
  await call("POST", "/blood-requests", { bloodType: "B", rh: "Positive", urgency: "emergency" }, requester);
  const n = await Promise.race([got, new Promise((_, rej) => setTimeout(() => rej(new Error("no live alert")), 3000))]);
  assert.match(n.message, /B\+/);
  s.close();
});

test("normal (non-emergency) requests create no alerts", async () => {
  const donor = await mkUser("quiet", "donor", { bloodType: "AB", rh: "Negative" });
  const requester = await mkUser("req3", "requester");
  await call("POST", "/blood-requests", { bloodType: "AB", rh: "Negative", urgency: "normal" }, requester);
  assert.strictEqual((await call("GET", "/notifications/me", null, donor)).body.unreadCount, 0);
});
