const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const GC_SESSION_KEY = "appliedWebsiteGiftCards";

const safeParse = (raw, fallback = null) => {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const getWebsiteGiftCardSession = () => {
  if (typeof localStorage === "undefined") {
    return [];
  }
  const parsed = safeParse(localStorage.getItem(GC_SESSION_KEY), null);
  if (Array.isArray(parsed)) return parsed;
  return Array.isArray(parsed?.appliedGiftCards) ? parsed.appliedGiftCards : [];
};

export const saveWebsiteGiftCardSession = (appliedGiftCards = []) => {
  if (typeof localStorage === "undefined") return;
  const list = Array.isArray(appliedGiftCards) ? appliedGiftCards : [];
  try {
    if (list.length > 0) {
      localStorage.setItem(GC_SESSION_KEY, JSON.stringify(list));
    } else {
      localStorage.removeItem(GC_SESSION_KEY);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("giftCardSessionUpdated", { detail: list }));
    }
  } catch {
    // ignore storage quota errors
  }
};

export const clearWebsiteGiftCardSession = () => {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(GC_SESSION_KEY);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("giftCardSessionUpdated", {
          detail: [],
        })
      );
    }
  } catch {
    // ignore
  }
};

const buildHeaders = (subdomain = "") => {
  const tokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
  const token = typeof localStorage !== "undefined" && tokenName ? localStorage.getItem(tokenName) : null;
  return {
    "Content-Type": "application/json",
    "x-user": "admin",
    ...(subdomain ? { "x-subdomain": subdomain } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const fetchWebsiteGiftCardConfig = async ({ subdomain = "", businessId = null, branchId = null } = {}) => {
  if (!adminPanelBackendPath) return null;
  const params = new URLSearchParams();
  if (businessId) params.set("businessId", String(businessId));
  if (branchId) params.set("branchId", String(branchId));
  const qs = params.toString();
  const res = await fetch(`${adminPanelBackendPath}/Website/GiftCards/GetGiftCardConfig${qs ? `?${qs}` : ""}`, {
    method: "GET",
    headers: buildHeaders(subdomain),
  });
  const data = await res.json().catch(() => null);
  return res.ok ? data : null;
};

export const fetchMyGiftCards = async ({ subdomain = "", branchId = null } = {}) => {
  if (!adminPanelBackendPath) return null;
  const params = new URLSearchParams();
  if (branchId) params.set("branchId", String(branchId));
  const qs = params.toString();
  const res = await fetch(`${adminPanelBackendPath}/Website/GiftCards/MyGiftCards${qs ? `?${qs}` : ""}`, {
    method: "GET",
    headers: buildHeaders(subdomain),
  });
  const data = await res.json().catch(() => null);
  return res.ok ? data : null;
};

export const checkWebsiteGiftCardBalance = async ({
  subdomain = "",
  businessId = null,
  branchId = null,
  code = "",
  qrToken = "",
  giftCardId = null,
  pin = "",
  validateCurrency = false,
} = {}) => {
  const res = await fetch(`${adminPanelBackendPath}/Website/GiftCards/CheckGiftCardBalance`, {
    method: "POST",
    headers: buildHeaders(subdomain),
    body: JSON.stringify({ businessId, branchId, code, qrToken, giftCardId, pin, validateCurrency }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
};

export const claimWebsiteGiftCard = async ({
  subdomain = "",
  businessId = null,
  branchId = null,
  code = "",
  qrToken = "",
  giftCardId = null,
  pin = "",
} = {}) => {
  const res = await fetch(`${adminPanelBackendPath}/Website/GiftCards/ClaimGiftCard`, {
    method: "POST",
    headers: buildHeaders(subdomain),
    body: JSON.stringify({ businessId, branchId, code, qrToken, giftCardId, pin }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
};

export const createWebsiteGiftCardPaymentSession = async ({ subdomain = "", ...payload } = {}) => {
  const res = await fetch(`${adminPanelBackendPath}/Website/GiftCards/CreateGiftCardPaymentSession`, {
    method: "POST",
    headers: buildHeaders(subdomain),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
};

export const verifyWebsiteGiftCardPayment = async ({ subdomain = "", ...payload } = {}) => {
  const res = await fetch(`${adminPanelBackendPath}/Website/GiftCards/VerifyGiftCardPayment`, {
    method: "POST",
    headers: buildHeaders(subdomain),
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
};

export const revealWebsiteGiftCardCode = async ({
  subdomain = "",
  giftCardId,
  businessId = null,
  branchId = null,
} = {}) => {
  if (!giftCardId) return { ok: false, status: 400, data: {} };
  const res = await fetch(`${adminPanelBackendPath}/Website/GiftCards/RevealCode/${encodeURIComponent(giftCardId)}`, {
    method: "POST",
    headers: buildHeaders(subdomain),
    body: JSON.stringify({ businessId, branchId }),
  });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
};
