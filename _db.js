import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "kabirunrun-db.json");

let storeCache = null;
let writeQueue = Promise.resolve();

function ensureLoadedSync() {
  if (storeCache !== null) return storeCache;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(DB_FILE)) {
      const raw = fs.readFileSync(DB_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      storeCache = parsed && typeof parsed === "object" ? parsed : {};
    } else {
      storeCache = {};
    }
  } catch {
    storeCache = {};
  }
  return storeCache;
}

function schedulePersist() {
  writeQueue = writeQueue
    .then(async () => {
      const data = ensureLoadedSync();
      await fsp.mkdir(DATA_DIR, { recursive: true });
      const tmpFile = DB_FILE + ".tmp." + process.pid + "." + Date.now();
      await fsp.writeFile(tmpFile, JSON.stringify(data), "utf-8");
      await fsp.rename(tmpFile, DB_FILE);
    })
    .catch((err) => {
      console.error("[DB persist error]", err);
    });
  return writeQueue;
}

export function getDb() {
  return {
    async get(key, opts = {}) {
      const data = ensureLoadedSync();
      if (!Object.prototype.hasOwnProperty.call(data, key)) return null;
      const val = data[key];
      if (opts && opts.type === "json") {
        return val === undefined ? null : structuredClone(val);
      }
      return typeof val === "string" ? val : JSON.stringify(val);
    },
    async setJSON(key, val) {
      const data = ensureLoadedSync();
      data[key] = structuredClone(val);
      await schedulePersist();
    },
    async delete(key) {
      const data = ensureLoadedSync();
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        delete data[key];
        await schedulePersist();
      }
    },
    async list({ prefix = "" } = {}) {
      const data = ensureLoadedSync();
      const blobs = Object.keys(data)
        .filter((k) => k.startsWith(prefix))
        .map((key) => ({ key }));
      return { blobs };
    }
  };
}

export function json(body, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...extraHeaders
    }
  });
}

export function checkAdmin(key) {
  const clean = String(key || "").trim().replace(/[×x]/g, "*").replace(/\s/g, "");
  return clean === "115638" || clean === "114514+810+314";
}

export async function dbGetJson(db, key) {
  try {
    return await db.get(key, { type: "json" });
  } catch {
    return null;
  }
}

export async function dbPutJson(db, key, val) {
  await db.setJSON(key, val);
}

export async function dbDelete(db, key) {
  await db.delete(key);
}

export async function getUserIds(db) {
  const idx = await dbGetJson(db, "users:index:v1");
  if (idx && Array.isArray(idx.ids)) {
    return [...new Set(idx.ids.filter((x) => typeof x === "string" && x))];
  }
  const { blobs } = await db.list({ prefix: "user:" });
  const ids = (blobs || []).map((b) => b.key.slice(5)).filter(Boolean);
  await dbPutJson(db, "users:index:v1", { ids });
  return ids;
}

export async function addUserIdToIndex(db, id) {
  const ids = await getUserIds(db);
  if (!ids.includes(id)) {
    ids.push(id);
    await dbPutJson(db, "users:index:v1", { ids });
  }
}

export async function removeUserIdFromIndex(db, id) {
  const ids = await getUserIds(db);
  const next = ids.filter((x) => x !== id);
  await dbPutJson(db, "users:index:v1", { ids: next });
}

export async function verifyUser(db, id, password) {
  if (id === "admin" && checkAdmin(password)) {
    return { id: "admin", status: "approved" };
  }
  const user = await dbGetJson(db, "user:" + id);
  if (!user || user.password !== password) return null;
  if (user.status !== "approved") return null;
  return user;
}
