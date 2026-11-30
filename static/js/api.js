/**
 * CONNECT OS — API Client with JWT, Offline Cache & Auto-Sync
 */
import { idbSet, idbGet, enqueueOfflineOp, getOfflineQueue, removeOfflineOp } from "./storage.js";

const TOKEN_KEY = "connect_os_jwt";

export function getToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function setToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest(path, options = {}) {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
  const isFormData = options.body instanceof FormData;
  if (!isFormData && options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const method = (options.method || "GET").toUpperCase();
  const cacheStore = options.cacheStore;
  const cacheKey = options.cacheKey || path;

  try {
    const res = await fetch(path, {
      ...options,
      method,
      headers,
    });
    const isJson = (res.headers.get("content-type") || "").includes("application/json");
    const data = isJson ? await res.json() : await res.text();

    if (!res.ok) {
      const errMsg = (data && data.error) || `Request failed (${res.status})`;
      const err = new Error(errMsg);
      err.status = res.status;
      throw err;
    }

    if (method === "GET" && cacheStore) {
      await idbSet(cacheStore, cacheKey, data);
    }
    return data;
  } catch (err) {
    // Offline fallback for GET requests
    if (method === "GET" && cacheStore && !err.status) {
      const cached = await idbGet(cacheStore, cacheKey);
      if (cached) {
        return { ...cached, _fromOfflineCache: true };
      }
    }
    // Queue mutating JSON requests when offline
    if (method !== "GET" && options.queueOffline && !isFormData && !err.status) {
      await enqueueOfflineOp({ path, method, body: options.body });
      return { _queuedOffline: true };
    }
    throw err;
  }
}

export async function flushOfflineQueue() {
  if (!navigator.onLine || !getToken()) return 0;
  const ops = await getOfflineQueue();
  let synced = 0;
  for (const op of ops) {
    try {
      await apiRequest(op.path, { method: op.method, body: op.body });
      await removeOfflineOp(op.key);
      synced += 1;
    } catch {
      // Stop on network or auth error
      break;
    }
  }
  return synced;
}
