const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const WALLET_SESSION_KEY = "appliedWebsiteCashbackWallet";

const safeParse = (raw, fallback = null) => {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const getWebsiteWalletSession = () => {
  if (typeof localStorage === "undefined") return 0;
  const parsed = safeParse(localStorage.getItem(WALLET_SESSION_KEY), null);
  if (typeof parsed === "number") return Math.max(0, parsed);
  return Math.max(0, Number(parsed?.walletAmountUsed || 0) || 0);
};

export const saveWebsiteWalletSession = (walletAmountUsed = 0) => {
  if (typeof localStorage === "undefined") return;
  const amount = Math.max(0, Number(walletAmountUsed || 0) || 0);
  try {
    if (amount > 0) {
      localStorage.setItem(WALLET_SESSION_KEY, JSON.stringify({ walletAmountUsed: amount }));
    } else {
      localStorage.removeItem(WALLET_SESSION_KEY);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("cashbackWalletUpdated", { detail: { walletAmountUsed: amount } }));
    }
  } catch {
    // ignore storage quota errors
  }
};

export const clearWebsiteWalletSession = () => {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(WALLET_SESSION_KEY);
    if (typeof window !== "undefined") {
      window.dispatchEvent(
        new CustomEvent("cashbackWalletUpdated", { detail: { walletAmountUsed: 0 } })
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

export const fetchWebsiteCashbackConfig = async ({ subdomain = "", businessId = null, branchId = null } = {}) => {
  if (!adminPanelBackendPath) return null;
  const params = new URLSearchParams();
  if (businessId) params.set("businessId", String(businessId));
  if (branchId) params.set("branchId", String(branchId));
  const qs = params.toString();
  const res = await fetch(`${adminPanelBackendPath}/Website/Cashback/GetCashbackConfig${qs ? `?${qs}` : ""}`, {
    method: "GET",
    headers: buildHeaders(subdomain),
  });
  const data = await res.json().catch(() => null);
  return res.ok ? data : null;
};

export const fetchMyCashbackWallet = async ({ subdomain = "", branchId = null, page = null, limit = null } = {}) => {
  if (!adminPanelBackendPath) return null;
  const params = new URLSearchParams();
  if (branchId) params.set("branchId", String(branchId));
  if (page != null) params.set("page", String(Math.max(1, Number(page) || 1)));
  if (limit != null) params.set("limit", String(Math.max(1, Number(limit) || 15)));
  const qs = params.toString();
  const res = await fetch(`${adminPanelBackendPath}/Website/Cashback/MyWallet${qs ? `?${qs}` : ""}`, {
    method: "GET",
    headers: buildHeaders(subdomain),
  });
  const data = await res.json().catch(() => null);
  return res.ok ? data : null;
};
