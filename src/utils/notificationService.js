import { getWebsiteSubdomain } from "../Pages/Partials/websiteStatusContext.js";
import HandleUnauthorized from "./HandleUnauthorized.jsx";
import { getActiveTranslations } from "./LanguageLoader.jsx";

/**
 * Centralized Notification Service for SavoryOps User Website
 * Keeps notification state strictly in memory + synchronized with backend MongoDB API
 * and cross-tab BroadcastChannel events (no notification data persisted in localStorage).
 */

const LEGACY_NOTIFICATION_STORAGE_KEYS = [
  "savoryops_customer_notifications",
  "savoryops_customer_notifications_server",
];
const NOTIFICATION_BROADCAST_CHANNEL = "savoryops_customer_notifications";

const BACKEND_URL = import.meta.env.VITE_BACKEND_URL;
const CUSTOMER_TOKEN_KEY = import.meta.env.VITE_CUSTOMERTOKEN_NAME;

const MIN_SYNC_INTERVAL_MS = 10000;
const BASE_BACKOFF_MS = 15000;
const MAX_BACKOFF_MS = 120000;

let inFlightSyncPromise = null;
let lastSyncAttemptAt = 0;
let nextAllowedSyncAt = 0;
let consecutiveSyncFailures = 0;
let serverNotifications = [];
let localNotifications = [];
let pendingPushNotifications = [];
let broadcastChannelInstance = null;

const getCustomerAuthToken = () => {
  if (typeof localStorage === "undefined" || !CUSTOMER_TOKEN_KEY) return "";
  return localStorage.getItem(CUSTOMER_TOKEN_KEY) || "";
};

const isServerNotificationId = (id) => /^[a-f\d]{24}$/i.test(String(id || ""));

const getBroadcastChannel = () => {
  if (typeof BroadcastChannel === "undefined") return null;
  if (!broadcastChannelInstance) {
    try {
      broadcastChannelInstance = new BroadcastChannel(NOTIFICATION_BROADCAST_CHANNEL);
    } catch {
      return null;
    }
  }
  return broadcastChannelInstance;
};

const postCrossTabSync = (type = "NOTIFICATIONS_UPDATED") => {
  try {
    getBroadcastChannel()?.postMessage({ type, timestamp: Date.now() });
  } catch {
    // Ignore BroadcastChannel restriction
  }
};

const buildCustomerHeaders = (token) => {
  const headers = {
    "Content-Type": "application/json",
    "x-user": "customer",
    Authorization: `Bearer ${token}`,
  };
  const subdomain = getWebsiteSubdomain();
  if (subdomain) {
    headers["x-subdomain"] = subdomain;
  }
  return headers;
};

/**
 * Normalize backend or payload notification type (and fallback URL) into a UI category.
 */
export const normalizeNotificationCategory = (rawType = "", rawUrlOrData = null) => {
  const normalized = String(rawType || "").toLowerCase();
  if (normalized.includes("membership")) return "membership";
  if (
    normalized.includes("loyalty") ||
    normalized.includes("reward") ||
    normalized.includes("birthday") ||
    normalized.includes("milestone") ||
    normalized.includes("points")
  ) {
    return "reward";
  }
  if (
    normalized.includes("gift_card") ||
    normalized.includes("giftcard") ||
    normalized.includes("gift-card")
  ) {
    return "giftcard";
  }
  if (normalized.includes("cashback") || normalized.includes("wallet")) return "cashback";
  if (normalized.includes("order") || normalized.includes("kot")) return "order";
  if (normalized.includes("reservation")) return "reservation";
  if (normalized.includes("table")) return "table";
  if (normalized.includes("offer")) return "offer";

  const resolvedPath = resolveNotificationPath(rawUrlOrData, "").toLowerCase();
  if (resolvedPath.includes("/rewards")) return "reward";
  if (resolvedPath.includes("/membership")) return "membership";
  if (resolvedPath.includes("/giftcards")) return "giftcard";
  if (resolvedPath.includes("/cashback")) return "cashback";
  if (resolvedPath.includes("/order")) return "order";
  if (resolvedPath.includes("/reservation")) return "reservation";
  if (resolvedPath.includes("/offers")) return "offer";

  return "general";
};

const NOTIFICATION_LABEL_KEY_MAP = {
  order: "orders",
  table: "tablelabel",
  offer: "offers",
  reservation: "tablereservation",
  reward: "loyaltyrewards",
  membership: "membership",
  giftcard: "giftcards",
  cashback: "cashback",
  general: "notification",
};

const formatBadgeSentenceCase = (value = "") => {
  const text = String(value || "").trim();
  if (!text) return "";
  return text.charAt(0).toLocaleUpperCase() + text.slice(1).toLocaleLowerCase();
};

/**
 * Resolves the localized category badge label for a normalized notification category.
 */
export const getNotificationTypeLabel = (type = "general", translations = {}) => {
  const key = NOTIFICATION_LABEL_KEY_MAP[type] || NOTIFICATION_LABEL_KEY_MAP.general;
  return formatBadgeSentenceCase(translations[key] || translations.notification);
};

/**
 * Resolve an in-app React Router path from a notification URL/path/data payload.
 */
export const resolveNotificationPath = (rawUrlOrData, fallback = "") => {
  const dataObj =
    rawUrlOrData && typeof rawUrlOrData === "object" ? rawUrlOrData : null;
  const rawPath = dataObj ? dataObj.path : null;
  if (rawPath && typeof rawPath === "string" && rawPath.startsWith("/")) {
    return rawPath;
  }

  const candidate = dataObj ? dataObj.url : rawUrlOrData;
  if (candidate && typeof candidate === "string") {
    const trimmed = candidate.trim();
    if (!trimmed) return fallback;
    if (trimmed.startsWith("/")) return trimmed;
    try {
      const base =
        typeof window !== "undefined" ? window.location.origin : "http://localhost";
      const parsed = new URL(trimmed, base);
      return `${parsed.pathname}${parsed.search}${parsed.hash}`;
    } catch {
      return fallback || trimmed;
    }
  }

  return fallback;
};

const normalizeServerNotification = (item = {}) => {
  const rawCreatedAt = item.createdAtRaw || item.createdAt || new Date().toISOString();
  const resolvedUrl = resolveNotificationPath(item.url || item.data || "", "");
  return {
    id: String(item._id || item.id || ""),
    title: item.title || "",
    message: item.body ?? item.message ?? "",
    rawType: item.type || item.data?.type || "",
    type: normalizeNotificationCategory(
      item.type || item.data?.type || item.data?.cancelScope,
      resolvedUrl || item.data || item.url
    ),
    url: resolvedUrl,
    data: item.data || {},
    isRead: Boolean(item.isRead),
    createdAt: rawCreatedAt,
    createdAtFormatted: item.createdAtFormatted || "",
    source: "server",
  };
};

/**
 * Generate unique local session notification ID
 */
const generateNotificationId = () => {
  return `notif_${Date.now()}_${Math.floor(Math.random() * 100000)}`;
};

/**
 * Format relative time (e.g. "Just now", "5m ago", "2h ago", "Yesterday")
 */
export const formatTimeAgo = (dateStr, fallbackFormatted = "", translations = {}) => {
  if (!dateStr) return fallbackFormatted || "";
  try {
    const date = new Date(dateStr);
    if (Number.isNaN(date.getTime())) {
      return fallbackFormatted || String(dateStr);
    }

    const diffMs = Math.max(0, Date.now() - date.getTime());
    const diffSec = Math.floor(diffMs / 1000);
    const diffMin = Math.floor(diffSec / 60);
    const diffHour = Math.floor(diffMin / 60);
    const diffDay = Math.floor(diffHour / 24);

    if (diffMin < 1) return translations?.justnow;
    if (diffMin < 60) {
      return translations?.minutesago
        ? String(translations.minutesago).replace("{{count}}", String(diffMin))
        : "";
    }
    if (diffHour < 24) {
      return translations?.hoursago
        ? String(translations.hoursago).replace("{{count}}", String(diffHour))
        : "";
    }
    if (diffDay === 1) return translations?.yesterday;
    if (diffDay < 7) {
      return translations?.daysago
        ? String(translations.daysago).replace("{{count}}", String(diffDay))
        : "";
    }
    return fallbackFormatted || date.toLocaleDateString();
  } catch {
    return fallbackFormatted || "";
  }
};

/**
 * Dispatch notification change event for reactive component updating
 */
const notifyChange = (notifications) => {
  if (typeof window !== "undefined") {
    const unreadCount = (notifications || []).filter((n) => !n.isRead).length;
    window.dispatchEvent(
      new CustomEvent("notificationChange", {
        detail: {
          notifications: notifications || [],
          unreadCount,
        },
      })
    );
  }
};

/**
 * Apply an in-memory transform across all notification lists and notify listeners.
 */
const updateAllStores = (transform) => {
  serverNotifications = transform(serverNotifications);
  localNotifications = transform(localNotifications);
  pendingPushNotifications = transform(pendingPushNotifications);
  notifyChange(getNotifications());
};

/**
 * Get all merged notifications from memory (server DB records + in-session local/push events)
 */
export const getNotifications = () => {
  const token = getCustomerAuthToken();
  const activeServerList = token ? serverNotifications : [];

  const seenIds = new Set();
  const combined = [];

  for (const item of activeServerList) {
    if (!item?.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    combined.push(item);
  }

  for (const item of pendingPushNotifications) {
    if (!item?.id || seenIds.has(item.id)) continue;
    const matchesServer = activeServerList.some(
      (srv) => srv.title === item.title && srv.message === item.message
    );
    if (matchesServer) continue;
    seenIds.add(item.id);
    combined.push(item);
  }

  for (const item of localNotifications) {
    if (!item?.id || seenIds.has(item.id)) continue;
    seenIds.add(item.id);
    combined.push(item);
  }

  combined.sort((a, b) => {
    const ta = new Date(a.createdAt).getTime();
    const tb = new Date(b.createdAt).getTime();
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });

  return combined;
};

/**
 * Replace in-session local notifications list in memory
 */
const saveNotifications = (notifications) => {
  localNotifications = Array.isArray(notifications) ? notifications : [];
  notifyChange(getNotifications());
  return true;
};

const scheduleSyncBackoff = () => {
  consecutiveSyncFailures += 1;
  const delay = Math.min(
    MAX_BACKOFF_MS,
    BASE_BACKOFF_MS * 2 ** Math.min(consecutiveSyncFailures - 1, 3)
  );
  nextAllowedSyncAt = Date.now() + delay;
};

const resetSyncBackoff = () => {
  consecutiveSyncFailures = 0;
  nextAllowedSyncAt = 0;
};

/**
 * Fetch authenticated customer's notifications from backend MongoDB into memory.
 */
export const syncNotificationsFromServer = async ({ force = false } = {}) => {
  const token = getCustomerAuthToken();
  if (!token || !BACKEND_URL) {
    resetSyncBackoff();
    serverNotifications = [];
    pendingPushNotifications = [];
    const current = getNotifications();
    notifyChange(current);
    return current;
  }

  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    return getNotifications();
  }

  if (inFlightSyncPromise && !force) {
    return inFlightSyncPromise;
  }

  const now = Date.now();
  if (!force && (now < nextAllowedSyncAt || now - lastSyncAttemptAt < MIN_SYNC_INTERVAL_MS)) {
    return getNotifications();
  }

  const runSync = async () => {
    lastSyncAttemptAt = Date.now();
    try {
      const response = await fetch(
        `${BACKEND_URL}/Website/General/notifications?limit=50`,
        {
          method: "GET",
          headers: buildCustomerHeaders(token),
        }
      );

      if (response.status === 502 || response.status === 503 || response.status === 504) {
        scheduleSyncBackoff();
        return getNotifications();
      }

      if (!response.ok) {
        const errData = await response.json().catch(() => null);
        if (errData && HandleUnauthorized(errData)) return [];
        return getNotifications();
      }

      const data = await response.json();
      resetSyncBackoff();
      if (!data?.success || !Array.isArray(data.notifications)) {
        return getNotifications();
      }

      const normalizedServer = data.notifications
        .map(normalizeServerNotification)
        .filter((item) => item.id);

      serverNotifications = normalizedServer;

      // Drop optimistic push previews once backend confirms or ages out
      const syncedAt = Date.now();
      pendingPushNotifications = pendingPushNotifications.filter((pending) => {
        const syncedById = normalizedServer.some((s) => s.id === pending.id);
        const syncedByContent = normalizedServer.some(
          (s) => s.title === pending.title && s.message === pending.message
        );
        const ageMs = syncedAt - new Date(pending.createdAt).getTime();
        return !syncedById && !syncedByContent && ageMs < 120000;
      });

      const merged = getNotifications();
      notifyChange(merged);
      return merged;
    } catch (error) {
      scheduleSyncBackoff();
      if (import.meta.env?.DEV) {
        console.warn("Notification sync deferred (server unreachable):", error?.message || error);
      }
      return getNotifications();
    }
  };

  inFlightSyncPromise = runSync().finally(() => {
    inFlightSyncPromise = null;
  });

  return inFlightSyncPromise;
};

/**
 * Add an in-memory notification for the active session
 * @param {Object} notif - { title, message, type: 'order'|'table'|'offer'|'reservation'|'general', url }
 */
const addNotification = ({ title, message, type = "general", url = "" }) => {
  if (!title) return null;

  // Deduplicate recent identical notification (within 30 seconds)
  const isDuplicate = localNotifications.some(
    (n) =>
      n.title === title &&
      n.message === message &&
      Date.now() - new Date(n.createdAt).getTime() < 30000
  );
  if (isDuplicate) return null;

  const newEntry = {
    id: generateNotificationId(),
    title,
    message: message || "",
    type: normalizeNotificationCategory(type, url),
    url: url || "",
    isRead: false,
    createdAt: new Date().toISOString(),
    source: "local",
  };

  const updated = [newEntry, ...localNotifications].slice(0, 50);
  saveNotifications(updated);
  return newEntry;
};

/**
 * Show an incoming push immediately when received in foreground, then confirm via server sync.
 */
export const addPushPreviewNotification = ({
  id = "",
  title,
  message = "",
  type = "order",
  url = "",
}) => {
  if (!title) return null;

  if (!getCustomerAuthToken()) {
    return addNotification({ title, message, type, url });
  }

  const previewId = id ? String(id) : `pending_${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const existing = getNotifications().some(
    (n) =>
      n.id === previewId ||
      (n.title === title &&
        n.message === message &&
        Date.now() - new Date(n.createdAt).getTime() < 30000)
  );
  if (existing) return null;

  const previewUrl = resolveNotificationPath(url, "");
  const previewEntry = {
    id: previewId,
    title,
    message,
    type: normalizeNotificationCategory(type, previewUrl || url),
    url: previewUrl,
    isRead: false,
    createdAt: new Date().toISOString(),
    source: "push_preview",
  };

  pendingPushNotifications = [previewEntry, ...pendingPushNotifications].slice(0, 20);
  notifyChange(getNotifications());
  return previewEntry;
};

/**
 * Mark a single notification as read
 */
export const markAsRead = async (notificationId) => {
  if (!notificationId) return;

  updateAllStores((list) =>
    list.map((n) => (n.id === notificationId ? { ...n, isRead: true } : n))
  );

  const token = getCustomerAuthToken();
  if (token && BACKEND_URL && isServerNotificationId(notificationId)) {
    try {
      await fetch(`${BACKEND_URL}/Website/General/notifications/read/${notificationId}`, {
        method: "PUT",
        headers: buildCustomerHeaders(token),
      });
      postCrossTabSync("NOTIFICATIONS_UPDATED");
    } catch (error) {
      console.error("Error marking server notification as read:", error);
    }
  }
};

/**
 * Delete a single notification
 */
export const deleteNotification = async (notificationId) => {
  if (!notificationId) return;

  updateAllStores((list) => list.filter((n) => n.id !== notificationId));

  const token = getCustomerAuthToken();
  if (token && BACKEND_URL && isServerNotificationId(notificationId)) {
    try {
      await fetch(`${BACKEND_URL}/Website/General/notifications/${notificationId}`, {
        method: "DELETE",
        headers: buildCustomerHeaders(token),
      });
      postCrossTabSync("NOTIFICATIONS_UPDATED");
    } catch (error) {
      console.error("Error deleting server notification:", error);
    }
  }
};

/**
 * Clear all notifications
 */
export const clearAllNotifications = async () => {
  updateAllStores(() => []);

  const token = getCustomerAuthToken();
  if (token && BACKEND_URL) {
    try {
      await fetch(`${BACKEND_URL}/Website/General/notifications/clear-all`, {
        method: "DELETE",
        headers: buildCustomerHeaders(token),
      });
      postCrossTabSync("NOTIFICATIONS_UPDATED");
    } catch (error) {
      console.error("Error clearing server notifications:", error);
    }
  }
};

const activeSubscribers = new Map();
let sharedPollTimerId = null;
let sharedPollIntervalMs = 0;
let sharedListenersAttached = false;

const emitToAllSubscribers = (list) => {
  const payload = Array.isArray(list) ? list : getNotifications();
  for (const callback of activeSubscribers.keys()) {
    if (typeof callback === "function") {
      callback(payload);
    }
  }
};

const handleSharedNotificationChange = (event) => {
  emitToAllSubscribers(event?.detail?.notifications || getNotifications());
};

const handleSharedAuthStorageChange = (event) => {
  if (!event?.key || event.key === CUSTOMER_TOKEN_KEY) {
    syncNotificationsFromServer({ force: true });
  }
};

const handleSharedFocusOrVisible = () => {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
  syncNotificationsFromServer();
};

const handleSharedOnline = () => {
  resetSyncBackoff();
  syncNotificationsFromServer();
};

const syncSharedPollingTimer = () => {
  const positiveIntervals = Array.from(activeSubscribers.values()).filter((ms) => ms > 0);
  const nextInterval = positiveIntervals.length > 0 ? Math.min(...positiveIntervals) : 0;

  if (nextInterval === sharedPollIntervalMs) return;

  if (sharedPollTimerId !== null) {
    window.clearInterval(sharedPollTimerId);
    sharedPollTimerId = null;
  }
  sharedPollIntervalMs = nextInterval;

  if (nextInterval > 0) {
    sharedPollTimerId = window.setInterval(() => {
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      syncNotificationsFromServer();
    }, nextInterval);
  }
};

const attachSharedListeners = () => {
  if (sharedListenersAttached || typeof window === "undefined") return;
  sharedListenersAttached = true;
  window.addEventListener("notificationChange", handleSharedNotificationChange);
  window.addEventListener("storage", handleSharedAuthStorageChange);
  window.addEventListener("focus", handleSharedFocusOrVisible);
  window.addEventListener("online", handleSharedOnline);
  document.addEventListener("visibilitychange", handleSharedFocusOrVisible);
};

const detachSharedListenersIfEmpty = () => {
  if (activeSubscribers.size > 0 || !sharedListenersAttached || typeof window === "undefined") return;
  sharedListenersAttached = false;
  window.removeEventListener("notificationChange", handleSharedNotificationChange);
  window.removeEventListener("storage", handleSharedAuthStorageChange);
  window.removeEventListener("focus", handleSharedFocusOrVisible);
  window.removeEventListener("online", handleSharedOnline);
  document.removeEventListener("visibilitychange", handleSharedFocusOrVisible);
  if (sharedPollTimerId !== null) {
    window.clearInterval(sharedPollTimerId);
    sharedPollTimerId = null;
  }
  sharedPollIntervalMs = 0;
};

/**
 * Subscribe a UI component to real-time notification changes, initial server sync,
 * focus/visibility refreshes, auth storage changes, and optional periodic polling.
 *
 * @param {Function} onChange - Callback invoked with updated notifications array
 * @param {Object} [options]
 * @param {number} [options.pollIntervalMs=60000] - Background refresh interval (0 to disable)
 * @returns {Function} Unsubscribe cleanup function
 */
export const subscribeToNotifications = (onChange, { pollIntervalMs = 60000 } = {}) => {
  if (typeof window === "undefined") return () => {};

  const normalizedInterval = Number(pollIntervalMs) > 0 ? Number(pollIntervalMs) : 0;
  activeSubscribers.set(onChange, normalizedInterval);
  attachSharedListeners();
  syncSharedPollingTimer();

  // Sync with backend (coalesced and rate-limited across subscribers)
  syncNotificationsFromServer();

  return () => {
    activeSubscribers.delete(onChange);
    syncSharedPollingTimer();
    detachSharedListenersIfEmpty();
  };
};

// Auto-wire event listeners and remove any legacy notification keys from localStorage
if (typeof window !== "undefined") {
  if (typeof localStorage !== "undefined") {
    for (const key of LEGACY_NOTIFICATION_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
  }

  window.addEventListener("tableChange", (event) => {
    const tableNo = event?.detail?.tableNo || event?.detail?.tableno;
    if (tableNo) {
      const translations = getActiveTranslations();
      addNotification({
        title: `${translations.connectedtotable} ${tableNo}`,
        message: `${translations.youareconnectedtotable} ${tableNo}. ${translations.browsemenuplaceorders}`,
        type: "table",
        url: "/cart",
      });
    }
  });

  window.addEventListener("orderPlaced", (event) => {
    const orderNo = event?.detail?.orderNo || event?.detail?.orderno;
    const orderId = event?.detail?.orderId || event?.detail?.orderid;
    if (orderNo) {
      const translations = getActiveTranslations();
      addNotification({
        title: `${translations.orderno} #${orderNo} ${translations.orderplacedshort}`,
        message: translations.orderreceivedpreparing,
        type: "order",
        url: orderId ? `/orderdetails/${orderId}` : "/orders",
      });
    }
  });

  window.addEventListener("savoryops_customer_notification", () => {
    syncNotificationsFromServer({ force: true });
  });

  window.addEventListener("customerAuthChange", () => {
    syncNotificationsFromServer({ force: true });
  });

  const channel = getBroadcastChannel();
  if (channel) {
    channel.addEventListener("message", (event) => {
      if (
        event?.data?.type === "NOTIFICATION_RECEIVED" ||
        event?.data?.type === "NOTIFICATIONS_UPDATED"
      ) {
        syncNotificationsFromServer({ force: true });
      }
    });
  }
}