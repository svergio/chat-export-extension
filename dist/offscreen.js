(() => {
  // src/folder/store.js
  var DB_NAME = "chat-export-fs-ext";
  var STORE = "handles";
  var KEY = "default";
  function openDb() {
    return new Promise(function(resolve, reject) {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function() {
        if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
      };
      req.onsuccess = function() {
        resolve(req.result);
      };
      req.onerror = function() {
        reject(req.error);
      };
    });
  }
  function tx(mode, fn) {
    return openDb().then(function(db) {
      return new Promise(function(resolve, reject) {
        const t = db.transaction(STORE, mode);
        const req = fn(t.objectStore(STORE));
        t.oncomplete = function() {
          db.close();
          resolve(req && req.result);
        };
        t.onerror = t.onabort = function() {
          db.close();
          reject(t.error);
        };
      });
    });
  }
  function loadHandle() {
    return tx("readonly", function(s) {
      return s.get(KEY);
    }).then(function(h) {
      return h || null;
    });
  }
  function saveHandle(handle) {
    return tx("readwrite", function(s) {
      return s.put(handle, KEY);
    });
  }
  function clearHandle() {
    return tx("readwrite", function(s) {
      return s.delete(KEY);
    });
  }
  function fsWritable() {
    return typeof FileSystemDirectoryHandle === "function";
  }
  async function folderState(handle) {
    if (!fsWritable()) return "unsupported";
    if (!handle) return "none";
    try {
      const p = await handle.queryPermission({ mode: "readwrite" });
      return p === "granted" ? "granted" : "prompt";
    } catch (e) {
      return "prompt";
    }
  }

  // src/offscreen/main.js
  function splitName(name) {
    const dot = name.lastIndexOf(".");
    if (dot <= 0) return [name, ""];
    return [name.slice(0, dot), name.slice(dot)];
  }
  function safeName(name, fallback) {
    const s = String(name || "").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "_").replace(/^[\s.]+|[\s.]+$/g, "");
    return s || fallback;
  }
  function splitRelPath(relPath) {
    const parts = String(relPath || "").replace(/\\/g, "/").split("/").map((p) => p.trim()).filter((p) => p && p !== "." && p !== "..");
    if (!parts.length) return { dirs: [], file: "file" };
    const file = safeName(parts[parts.length - 1], "file");
    const dirs = parts.slice(0, -1).map((p) => safeName(p, "dir"));
    return { dirs, file };
  }
  async function ensureDirPath(root, dirs) {
    let dir = root;
    for (const seg of dirs) {
      dir = await dir.getDirectoryHandle(seg, { create: true });
    }
    return dir;
  }
  async function exists(dir, name, kind) {
    try {
      if (kind === "dir") await dir.getDirectoryHandle(name);
      else await dir.getFileHandle(name);
      return true;
    } catch (e) {
      if (e && e.name === "NotFoundError") return false;
      if (e && e.name === "TypeMismatchError") return true;
      throw e;
    }
  }
  async function uniqueName(dir, name, kind) {
    if (!await exists(dir, name, kind)) return name;
    const parts = kind === "dir" ? [name, ""] : splitName(name);
    for (let n = 1; n < 1e4; n++) {
      const candidate = parts[0] + " (" + n + ")" + parts[1];
      if (!await exists(dir, candidate, kind)) return candidate;
    }
    throw new Error("no free name for " + name);
  }
  function b64ToBytes(b64) {
    const bin = atob(String(b64 || ""));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  async function prepareWritePath(dir, name) {
    const parts = splitRelPath(name);
    const parent = await ensureDirPath(dir, parts.dirs);
    const unique = await uniqueName(parent, parts.file, "file");
    return { parent, unique, rel: parts.dirs.concat([unique]).join("/"), top: parts.dirs[0] || unique };
  }
  var writeLock = Promise.resolve();
  function serial(fn) {
    const run = writeLock.then(fn, fn);
    writeLock = run.catch(function() {
    });
    return run;
  }
  async function removeQuietly(dir, name, recursive) {
    try {
      await dir.removeEntry(name, recursive ? { recursive: true } : void 0);
    } catch (e) {
      void e;
    }
  }
  async function writeNow(msg) {
    const root = await loadHandle();
    const state = await folderState(root);
    if (state !== "granted") {
      return {
        ok: false,
        reason: state === "none" ? "no-folder" : state === "unsupported" ? "unsupported" : "permission"
      };
    }
    const files = Array.isArray(msg.files) ? msg.files : [];
    let dir = root;
    let written = null;
    const names = [];
    try {
      if (msg.pack === "folder" && msg.subdir) {
        written = await uniqueName(root, safeName(msg.subdir, "chat"), "dir");
        dir = await root.getDirectoryHandle(written, { create: true });
      }
      for (const f of files) {
        const prepared = await prepareWritePath(dir, f.name);
        names.push(prepared.rel);
        const fh = await prepared.parent.getFileHandle(prepared.unique, { create: true });
        const w = await fh.createWritable();
        try {
          await w.write(new Blob([b64ToBytes(f.b64)], { type: f.mime || "application/octet-stream" }));
          await w.close();
        } catch (e) {
          try {
            await w.abort();
          } catch (e2) {
            void e2;
          }
          throw e;
        }
      }
    } catch (e) {
      if (written) await removeQuietly(root, written, true);
      else {
        const tops = /* @__PURE__ */ new Set();
        for (const n of names) tops.add(String(n).split("/")[0]);
        for (const top of tops) await removeQuietly(dir, top, true);
      }
      throw e;
    }
    return { ok: true, folder: root.name, name: written || names[0] || null, files: names };
  }
  function write(msg) {
    return serial(function() {
      return writeNow(msg);
    });
  }
  async function status() {
    const h = await loadHandle();
    return { ok: true, state: await folderState(h), name: h ? h.name : null };
  }
  async function store(msg) {
    const handle = msg && msg.handle;
    if (!handle || typeof handle.getFileHandle !== "function") {
      return { ok: false, reason: "error", error: "no handle" };
    }
    let perm = "prompt";
    try {
      perm = await handle.requestPermission({ mode: "readwrite" });
    } catch (e) {
      try {
        perm = await handle.queryPermission({ mode: "readwrite" });
      } catch (e2) {
        perm = "prompt";
      }
    }
    if (perm !== "granted") return { ok: false, reason: "permission", state: perm, name: handle.name || null };
    await saveHandle(handle);
    return { ok: true, state: "granted", name: handle.name || null };
  }
  async function tryGrant() {
    const h = await loadHandle();
    if (!h) return { ok: false, reason: "no-folder", state: "none" };
    let perm = await h.queryPermission({ mode: "readwrite" });
    if (perm === "granted") return { ok: true, state: "granted", name: h.name || null };
    try {
      perm = await h.requestPermission({ mode: "readwrite" });
    } catch (e) {
      return { ok: false, reason: "permission", state: "prompt", name: h.name || null };
    }
    if (perm === "granted") return { ok: true, state: "granted", name: h.name || null };
    return { ok: false, reason: "permission", state: perm || "prompt", name: h.name || null };
  }
  function errorReason(e) {
    const n = e && e.name;
    if (n === "NotAllowedError" || n === "SecurityError") return "permission";
    if (n === "NotFoundError") return "no-folder";
    return "error";
  }
  chrome.runtime.onMessage.addListener(function(msg, _sender, sendResponse) {
    if (!msg || msg.target !== "offscreen") return;
    let job;
    if (msg.op === "write") job = write(msg);
    else if (msg.op === "status") job = status();
    else if (msg.op === "store") job = store(msg);
    else if (msg.op === "tryGrant") job = tryGrant();
    else if (msg.op === "forget") job = clearHandle().then(() => ({ ok: true }));
    else return;
    job.then(sendResponse, function(e) {
      sendResponse({ ok: false, reason: errorReason(e), error: String(e && e.message || e) });
    });
    return true;
  });
})();
