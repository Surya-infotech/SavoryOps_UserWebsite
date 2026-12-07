const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const GC_WALLET_SESSION_KEY = "appliedWebsiteGiftCardWallet";

const safeParse = (raw, fallback = null) => {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const getWebsiteGiftCardWalletSession = () => {
  if (typeof localStorage === "undefined") {
    return { appliedGiftCards: [], walletAmountUsed: 0 };
  }
  const parsed = safeParse(localStorage.getItem(GC_WALLET_SESSION_KEY), null);
  return {
    appliedGiftCards: Array.isArray(parsed?.appliedGiftCards) ? parsed.appliedGiftCards : [],
    walletAmountUsed: Number(parsed?.walletAmountUsed || 0) || 0,
  };
};

export const saveWebsiteGiftCardWalletSession = (sessionData) => {
  if (typeof localStorage === "undefined") return;
  const payload = {
    appliedGiftCards: Array.isArray(sessionData?.appliedGiftCards) ? sessionData.appliedGiftCards : [],
    walletAmountUsed: Math.max(0, Number(sessionData?.walletAmountUsed || 0) || 0),
  };
  try {
    if (payload.appliedGiftCards.length > 0 || payload.walletAmountUsed > 0) {
      localStorage.setItem(GC_WALLET_SESSION_KEY, JSON.stringify(payload));
    } else {
      localStorage.removeItem(GC_WALLET_SESSION_KEY);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("giftCardWalletUpdated", { detail: payload }));
    }
  } catch {
    // ignore storage quota errors
  }
};

export const clearGiftCardWalletSession = () => {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(GC_WALLET_SESSION_KEY);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("giftCardWalletUpdated", {
          detail: { appliedGiftCards: [], walletAmountUsed: 0 },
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

export const fetchMyGiftCardsAndWallet = async ({ subdomain = "", branchId = null } = {}) => {
  if (!adminPanelBackendPath) return null;
  const params = new URLSearchParams();
  if (branchId) params.set("branchId", String(branchId));
  const qs = params.toString();
  const res = await fetch(`${adminPanelBackendPath}/Website/GiftCards/MyGiftCardsAndWallet${qs ? `?${qs}` : ""}`, {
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
} = {}) => {
  const res = await fetch(`${adminPanelBackendPath}/Website/GiftCards/CheckGiftCardBalance`, {
    method: "POST",
    headers: buildHeaders(subdomain),
    body: JSON.stringify({ businessId, branchId, code, qrToken, giftCardId, pin }),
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
