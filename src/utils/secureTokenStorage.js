/**
 * Secure token storage bootstrap for SavoryOps UserWebsite.
 * - Moves Customer JWT out of persistent localStorage into sessionStorage and scrubs localStorage.
 * - Synchronizes active session across browser tabs via BroadcastChannel without persisting tokens to localStorage.
 * - Injects `credentials: "include"` on API requests (and routes cross-origin dev API calls through Vite's `/__api` proxy)
 *   so the backend HttpOnly `customer_token` cookie authenticates seamlessly across tabs and restarts.
 */

const COOKIE_SESSION_MARKER = "cookie_session";
const SESSION_SYNC_CHANNEL = "savoryops_customer_session";

let sessionChannel = null;
let isApplyingRemoteSync = false;
let pendingSyncPromise = null;
let pendingSyncResolve = null;

const isExternalRequestUrl = (url = "") =>
  url.includes("googleapis.com") ||
  url.includes("google.com") ||
  url.includes("firebase") ||
  url.includes("razorpay.com") ||
  url.includes("amazonaws.com") ||
  url.includes("stripe.com") ||
  url.includes("paypal.com");

const isBackendRequest = (url = "", backendUrl = "") => {
  if (!url) return false;
  if (isExternalRequestUrl(url)) return false;
  if (url === "/__api" || url.startsWith("/__api/")) return true;
  if (backendUrl && url.startsWith(backendUrl)) return true;
  return !/^https?:\/\//i.test(url);
};

/**
 * Waits briefly on initial tab load for an existing open tab to share the active session
 * over BroadcastChannel before falling back to `/Website/General/verify-token`.
 */
export const waitForTabSessionSync = (timeoutMs = 150) => {
  if (!pendingSyncPromise) return Promise.resolve(false);
  return Promise.race([
    pendingSyncPromise,
    new Promise((resolve) => setTimeout(() => resolve(false), timeoutMs)),
  ]);
};

export const initSecureTokenStorage = ({
  customerTokenKey = "savoryopscustomer_token",
  customerIdKey = "",
  backendUrl = "",
  isDev = Boolean(import.meta.env?.DEV),
} = {}) => {
  if (typeof window === "undefined") return;

  const trimmedBackend = backendUrl ? String(backendUrl).replace(/\/+$/, "") : "";
  const tokenKeys = new Set([customerTokenKey].filter(Boolean));
  let shouldUseDevProxy = false;
  if (isDev && trimmedBackend) {
    try {
      shouldUseDevProxy = window.location.origin !== new URL(trimmedBackend).origin;
    } catch {
      shouldUseDevProxy = false;
    }
  }

  let origProtoGet = Storage.prototype.getItem;
  let origProtoSet = Storage.prototype.setItem;
  let origProtoRemove = Storage.prototype.removeItem;
  let rawRemove = () => { };

  const dispatchAuthSyncEvent = (isLoggedIn, customerId = null) => {
    try {
      window.dispatchEvent(
        new CustomEvent("customerAuthChange", {
          detail: {
            isLoggedIn: Boolean(isLoggedIn),
            customerId: customerId ? String(customerId) : null,
          },
        })
      );
    } catch {
      /* ignore event dispatch errors */
    }
  };

  try {
    const rawGet = Storage.prototype.getItem.bind(window.localStorage);
    rawRemove = Storage.prototype.removeItem.bind(window.localStorage);

    for (const key of tokenKeys) {
      const legacyVal = rawGet(key);
      if (legacyVal) {
        if (!window.sessionStorage.getItem(key)) {
          window.sessionStorage.setItem(key, legacyVal);
        }
        rawRemove(key);
      }
    }

    const broadcastCurrentSession = () => {
      if (!sessionChannel) return;
      const token = customerTokenKey ? window.sessionStorage.getItem(customerTokenKey) : null;
      if (!token) return;
      const customerId = customerIdKey ? origProtoGet.call(window.localStorage, customerIdKey) : null;
      try {
        sessionChannel.postMessage({
          type: "SESSION_SYNC",
          token,
          customerId: customerId ? String(customerId) : null,
        });
      } catch {
        /* ignore channel post errors */
      }
    };

    Storage.prototype.getItem = function (key) {
      if (this === window.localStorage && tokenKeys.has(key)) {
        return window.sessionStorage.getItem(key);
      }
      return origProtoGet.call(this, key);
    };

    Storage.prototype.setItem = function (key, value) {
      if (this === window.localStorage && tokenKeys.has(key)) {
        rawRemove(key);
        const result = window.sessionStorage.setItem(key, String(value));
        if (!isApplyingRemoteSync && sessionChannel) {
          queueMicrotask(broadcastCurrentSession);
        }
        return result;
      }
      return origProtoSet.call(this, key, value);
    };

    Storage.prototype.removeItem = function (key) {
      if (this === window.localStorage && tokenKeys.has(key)) {
        rawRemove(key);
        window.sessionStorage.removeItem(key);
        if (!isApplyingRemoteSync && sessionChannel) {
          try {
            sessionChannel.postMessage({ type: "LOGOUT" });
          } catch {
            /* ignore channel post errors */
          }
        }
        return undefined;
      }
      return origProtoRemove.call(this, key);
    };
  } catch {
    /* ignore storage proxy errors */
  }

  try {
    if (!sessionChannel && typeof BroadcastChannel !== "undefined") {
      sessionChannel = new BroadcastChannel(SESSION_SYNC_CHANNEL);

      sessionChannel.onmessage = (event) => {
        const msg = event?.data;
        if (!msg || typeof msg !== "object") return;

        if (msg.type === "REQUEST_SESSION") {
          const token = customerTokenKey ? window.sessionStorage.getItem(customerTokenKey) : null;
          if (!token) return;
          const customerId = customerIdKey
            ? origProtoGet.call(window.localStorage, customerIdKey)
            : null;
          try {
            sessionChannel.postMessage({
              type: "SESSION_SYNC",
              token,
              customerId: customerId ? String(customerId) : null,
            });
          } catch {
            /* ignore channel post errors */
          }
          return;
        }

        if (msg.type === "SESSION_SYNC" && msg.token) {
          isApplyingRemoteSync = true;
          try {
            if (customerTokenKey) {
              window.sessionStorage.setItem(customerTokenKey, String(msg.token));
            }
            if (customerIdKey && msg.customerId) {
              origProtoSet.call(window.localStorage, customerIdKey, String(msg.customerId));
            }
          } finally {
            isApplyingRemoteSync = false;
          }

          if (pendingSyncResolve) {
            pendingSyncResolve(true);
            pendingSyncResolve = null;
          }
          dispatchAuthSyncEvent(true, msg.customerId);
          return;
        }

        if (msg.type === "LOGOUT") {
          isApplyingRemoteSync = true;
          try {
            if (customerTokenKey) {
              rawRemove(customerTokenKey);
              window.sessionStorage.removeItem(customerTokenKey);
            }
            if (customerIdKey) {
              origProtoRemove.call(window.localStorage, customerIdKey);
            }
          } finally {
            isApplyingRemoteSync = false;
          }
          dispatchAuthSyncEvent(false, null);
        }
      };

      const hasSessionToken = Boolean(
        customerTokenKey && window.sessionStorage.getItem(customerTokenKey)
      );
      if (!hasSessionToken) {
        pendingSyncPromise = new Promise((resolve) => {
          pendingSyncResolve = resolve;
        });
        try {
          sessionChannel.postMessage({ type: "REQUEST_SESSION" });
        } catch {
          if (pendingSyncResolve) {
            pendingSyncResolve(false);
            pendingSyncResolve = null;
          }
        }
      }
    }
  } catch {
    /* ignore BroadcastChannel setup errors */
  }

  try {
    if (window.__savoryopsCustomerFetchWrapped) return;
    window.__savoryopsCustomerFetchWrapped = true;

    const baseFetch = window.fetch.bind(window);
    window.fetch = function (resource, config = {}) {
      try {
        const url =
          typeof resource === "string"
            ? resource
            : resource && resource.url
              ? resource.url
              : "";

        if (!isBackendRequest(url, trimmedBackend)) {
          return baseFetch(resource, config);
        }

        let targetResource = resource;
        if (shouldUseDevProxy && trimmedBackend && url.startsWith(trimmedBackend)) {
          const suffix = url.slice(trimmedBackend.length);
          const proxiedUrl = `/__api${suffix.startsWith("/") ? suffix : `/${suffix}`}`;
          if (typeof resource === "string") {
            targetResource = proxiedUrl;
          } else if (typeof Request !== "undefined" && resource instanceof Request) {
            try {
              targetResource = new Request(proxiedUrl, resource);
            } catch {
              targetResource = resource;
            }
          }
        }

        const nextConfig = { ...config };
        if (!nextConfig.credentials) {
          nextConfig.credentials = "include";
        }

        const sessionToken = customerTokenKey
          ? window.sessionStorage.getItem(customerTokenKey)
          : null;
        const hasRealSessionToken = Boolean(
          sessionToken &&
          sessionToken !== COOKIE_SESSION_MARKER &&
          sessionToken !== "null" &&
          sessionToken !== "undefined"
        );

        let headers = nextConfig.headers;
        if (headers instanceof Headers) {
          const auth = headers.get("Authorization");
          if (
            auth &&
            (auth.includes(COOKIE_SESSION_MARKER) ||
              auth === "Bearer null" ||
              auth === "Bearer undefined")
          ) {
            headers.delete("Authorization");
          }
          if (!headers.get("Authorization") && hasRealSessionToken) {
            headers.set("Authorization", `Bearer ${sessionToken}`);
          }
        } else if (Array.isArray(headers)) {
          headers = headers.filter(([k, v]) => {
            if (!k || k.toLowerCase() !== "authorization") return true;
            return !(
              typeof v === "string" &&
              (v.includes(COOKIE_SESSION_MARKER) ||
                v === "Bearer null" ||
                v === "Bearer undefined")
            );
          });
          const hasAuth = headers.some(([k]) => String(k).toLowerCase() === "authorization");
          if (!hasAuth && hasRealSessionToken) {
            headers = [...headers, ["Authorization", `Bearer ${sessionToken}`]];
          }
        } else {
          const nextHeaders = headers && typeof headers === "object" ? { ...headers } : {};
          const authKey = Object.keys(nextHeaders).find(
            (k) => k.toLowerCase() === "authorization"
          );
          if (authKey) {
            const authVal = String(nextHeaders[authKey] || "");
            if (
              authVal.includes(COOKIE_SESSION_MARKER) ||
              authVal === "Bearer null" ||
              authVal === "Bearer undefined"
            ) {
              delete nextHeaders[authKey];
            }
          }
          const stillHasAuth = Object.keys(nextHeaders).some(
            (k) => k.toLowerCase() === "authorization"
          );
          if (!stillHasAuth && hasRealSessionToken) {
            nextHeaders.Authorization = `Bearer ${sessionToken}`;
          }
          headers = nextHeaders;
        }

        return baseFetch(targetResource, {
          ...nextConfig,
          headers,
        });
      } catch {
        return baseFetch(resource, config);
      }
    };
  } catch {
    /* ignore fetch wrapper errors */
  }
};
