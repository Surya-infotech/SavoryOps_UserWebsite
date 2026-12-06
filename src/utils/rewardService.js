const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;

const APPLIED_REWARD_KEY = "appliedWebsiteReward";

const safeJsonParse = (raw, fallback = null) => {
  try {
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
};

export const getAppliedWebsiteReward = () => {
  try {
    if (typeof localStorage === "undefined") return null;
    return safeJsonParse(localStorage.getItem(APPLIED_REWARD_KEY), null);
  } catch {
    return null;
  }
};

export const saveAppliedWebsiteReward = (rewardData) => {
  try {
    if (typeof localStorage === "undefined") return;
    if (rewardData && rewardData.valid) {
      localStorage.setItem(APPLIED_REWARD_KEY, JSON.stringify(rewardData));
    } else {
      localStorage.removeItem(APPLIED_REWARD_KEY);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("rewardUpdated", { detail: rewardData || null }));
    }
  } catch {
    // ignore storage errors
  }
};

export const clearRewardSessionState = () => {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(APPLIED_REWARD_KEY);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("rewardUpdated", { detail: null }));
    }
  } catch {
    // ignore storage errors
  }
};

const buildHeaders = (subdomain) => {
  const tokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
  const token = typeof localStorage !== "undefined" && tokenName ? localStorage.getItem(tokenName) : null;
  return {
    "Content-Type": "application/json",
    "x-user": "admin",
    ...(subdomain ? { "x-subdomain": subdomain } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

export const fetchWebsiteRewardProgramAndBalance = async ({
  subdomain = "",
  branchId = null,
  customerId = null,
  phone = "",
  orderType = "",
} = {}) => {
  if (!adminPanelBackendPath || !subdomain) {
    return { enabled: false, eligible: false, availablePoints: 0, program: null, account: null, catalog: [] };
  }
  const params = new URLSearchParams();
  if (branchId) params.set("branchId", String(branchId));
  if (customerId) params.set("customerId", String(customerId));
  if (phone) params.set("phone", String(phone));
  if (orderType) params.set("ordertype", String(orderType));
  const qs = params.toString();
  const res = await fetch(`${adminPanelBackendPath}/Website/Rewards/GetProgramAndBalance${qs ? `?${qs}` : ""}`, {
    method: "GET",
    headers: buildHeaders(subdomain),
  });
  const data = await res.json().catch(() => ({}));
  return res.ok
    ? data
    : { enabled: false, eligible: false, availablePoints: 0, program: null, account: null, catalog: [] };
};

export const fetchWebsiteRewardHistory = async ({
  subdomain = "",
  branchId = null,
  customerId = null,
  phone = "",
  type = "all",
  page = 1,
  limit = 15,
} = {}) => {
  if (!adminPanelBackendPath || !subdomain) {
    return { enabled: false, account: null, ledger: [], pagination: { totalRecords: 0, currentPage: 1, totalPages: 1 } };
  }
  const params = new URLSearchParams({
    type: String(type || "all"),
    page: String(page || 1),
    limit: String(limit || 15),
  });
  if (branchId) params.set("branchId", String(branchId));
  if (customerId) params.set("customerId", String(customerId));
  if (phone) params.set("phone", String(phone));
  const res = await fetch(`${adminPanelBackendPath}/Website/Rewards/GetHistory?${params.toString()}`, {
    method: "GET",
    headers: buildHeaders(subdomain),
  });
  const data = await res.json().catch(() => ({}));
  return res.ok
    ? data
    : { enabled: false, account: null, ledger: [], pagination: { totalRecords: 0, currentPage: 1, totalPages: 1 } };
};

export const validateWebsiteRewardForCart = async ({
  subdomain = "",
  branchId = null,
  customerId = null,
  phone = "",
  orderType = "",
  subtotalprice = 0,
  subtotalAfterCouponAndMember = null,
  items = [],
  pointsToRedeem = 0,
  rewardId = "",
  hasCoupon = false,
  hasMembership = false,
} = {}) => {
  if (!adminPanelBackendPath || !subdomain) {
    return { valid: false, eligible: false, message: "Reward service unavailable." };
  }
  const res = await fetch(`${adminPanelBackendPath}/Website/Rewards/ValidateCheckoutReward`, {
    method: "POST",
    headers: buildHeaders(subdomain),
    body: JSON.stringify({
      branchId,
      customerId,
      phone,
      ordertype: orderType,
      subtotalprice: Number(subtotalprice) || 0,
      subtotalAfterCouponAndMember:
        subtotalAfterCouponAndMember != null ? Number(subtotalAfterCouponAndMember) : undefined,
      items: Array.isArray(items) ? items : [],
      pointsToRedeem: Number(pointsToRedeem || 0),
      rewardId: String(rewardId || ""),
      hasCoupon: Boolean(hasCoupon),
      hasMembership: Boolean(hasMembership),
    }),
  });
  const data = await res.json().catch(() => ({}));
  return res.ok
    ? data
    : { valid: false, eligible: false, message: data?.message || "Could not validate reward." };
};

export const computeEstimatedEarnPoints = ({
  program = null,
  subtotal = 0,
  netSubtotal = 0,
  grandTotal = 0,
} = {}) => {
  if (!program || Number(subtotal) <= 0) return 0;
  const ptsPerUnit = Number(program.pointsPerCurrencyUnit || 0);
  const currencyUnit = Math.max(0.01, Number(program.currencyUnitAmount || 1));
  if (ptsPerUnit <= 0) return 0;

  const basis = String(program.earnBasis || "subtotal_after_discount");
  const base =
    basis === "subtotal"
      ? Number(subtotal || 0)
      : basis === "grand_total"
        ? Number(grandTotal || 0)
        : Number(netSubtotal || 0);

  const minSpend = Number(program.minOrderAmountToEarn || 0);
  if (base < minSpend || base <= 0) return 0;

  const raw = (base / currencyUnit) * ptsPerUnit;
  if (program.earnRounding === "ceil") return Math.ceil(raw);
  if (program.earnRounding === "round") return Math.round(raw);
  return Math.floor(raw);
};
