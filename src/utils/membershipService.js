/**
 * Centralized Membership Storage & API Helper for SavoryOps User Website
 */
import moment from "moment-timezone";

const APPLIED_MEMBERSHIP_KEY = "appliedWebsiteMembership";
const REMOVED_MEMBERSHIP_KEY = "removedWebsiteMembership";
const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;

const normalizeCustomerDateFormat = (fmt) => {
  if (!fmt || typeof fmt !== "string") return "DD/MM/YYYY";
  return fmt.replace(/yyyy/g, "YYYY").replace(/yy/g, "YY").replace(/dd/g, "DD");
};

/**
 * Formats an ISO timestamp using backend-resolved Customer DB datetime and timezone settings.
 */
export const formatMembershipDateValue = (value, settings = null, includeTime = false) => {
  if (!value) return "";
  const dateFmt = normalizeCustomerDateFormat(
    settings?.dateformat || settings?.dateFormat || "DD/MM/YYYY"
  );
  const timeFmt = settings?.timeformat || settings?.timeFormat || "hh:mm A";
  const tz = settings?.timezone || settings?.timeZone || "Asia/Kolkata";
  const formatStr = includeTime ? `${dateFmt} ${timeFmt}` : dateFmt;
  try {
    const m = moment(value);
    if (!m.isValid()) return String(value);
    return moment.tz.zone(tz) ? m.tz(tz).format(formatStr) : m.format(formatStr);
  } catch {
    return String(value);
  }
};

export const formatAllowancePeriod = (period) => {
  const map = {
    daily: "Daily",
    weekly: "Weekly",
    monthly: "Monthly",
    per_visit: "Per Visit",
  };
  const key = String(period || "monthly").trim().toLowerCase();
  return map[key] || String(period || "Monthly").replace(/_/g, " ");
};

export const getAppliedWebsiteMembership = () => {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(APPLIED_MEMBERSHIP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && (parsed.memberCode || parsed.membership?.memberCode) ? parsed : null;
  } catch {
    return null;
  }
};

export const saveAppliedWebsiteMembership = (membershipData) => {
  try {
    if (typeof localStorage === "undefined") return false;
    if (!membershipData) {
      localStorage.removeItem(APPLIED_MEMBERSHIP_KEY);
    } else {
      localStorage.setItem(APPLIED_MEMBERSHIP_KEY, JSON.stringify(membershipData));
      localStorage.removeItem(REMOVED_MEMBERSHIP_KEY);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("membershipUpdated", { detail: membershipData || null }));
    }
    return true;
  } catch {
    return false;
  }
};

export const isMembershipOptedOut = () => {
  try {
    if (typeof localStorage === "undefined") return false;
    return localStorage.getItem(REMOVED_MEMBERSHIP_KEY) === "1";
  } catch {
    return false;
  }
};

export const setMembershipOptedOut = (optedOut) => {
  try {
    if (typeof localStorage === "undefined") return;
    if (optedOut) {
      localStorage.setItem(REMOVED_MEMBERSHIP_KEY, "1");
      localStorage.removeItem(APPLIED_MEMBERSHIP_KEY);
    } else {
      localStorage.removeItem(REMOVED_MEMBERSHIP_KEY);
    }
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("membershipUpdated", { detail: null }));
    }
  } catch {
    // ignore storage errors
  }
};

export const clearMembershipSessionState = () => {
  try {
    if (typeof localStorage === "undefined") return;
    localStorage.removeItem(APPLIED_MEMBERSHIP_KEY);
    localStorage.removeItem(REMOVED_MEMBERSHIP_KEY);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("membershipUpdated", { detail: null }));
    }
  } catch {
    // ignore
  }
};

const buildHeaders = (subdomain) => ({
  "Content-Type": "application/json",
  "x-user": "admin",
  ...(subdomain ? { "x-subdomain": subdomain } : {}),
});

export const fetchWebsiteMembershipPlans = async ({ subdomain = "", branchId = null, allCurrencies = false } = {}) => {
  if (!adminPanelBackendPath || !subdomain) return { enabled: false, plans: [] };
  const params = new URLSearchParams();
  if (branchId) params.set("branchId", String(branchId));
  if (allCurrencies) params.set("allCurrencies", "1");
  const qs = params.toString();
  const url = `${adminPanelBackendPath}/Website/Membership/GetPlans${qs ? `?${qs}` : ""}`;
  const res = await fetch(url, { method: "GET", headers: buildHeaders(subdomain) });
  const data = await res.json().catch(() => ({}));
  return res.ok ? data : { enabled: false, plans: [], message: data?.message };
};

export const fetchWebsiteMembershipHistory = async ({ customerId = "", branchId = null, subdomain = "" } = {}) => {
  if (!adminPanelBackendPath || !subdomain) return { enabled: false, activeMembership: null, memberships: [] };
  const params = new URLSearchParams();
  if (branchId) params.set("branchId", String(branchId));
  const path = customerId
    ? `${adminPanelBackendPath}/Website/Membership/MembershipHistory/${encodeURIComponent(customerId)}`
    : `${adminPanelBackendPath}/Website/Membership/MembershipHistory`;
  const res = await fetch(`${path}${params.toString() ? `?${params.toString()}` : ""}`, {
    method: "GET",
    headers: buildHeaders(subdomain),
  });
  const data = await res.json().catch(() => ({}));
  return res.ok ? data : { enabled: false, activeMembership: null, memberships: [] };
};

export const validateWebsiteMembershipForCart = async ({
  branchId,
  customerId = null,
  orderType = "",
  subtotalprice = 0,
  items = [],
  memberCode = "",
  subdomain = "",
} = {}) => {
  if (!adminPanelBackendPath || !branchId || !subdomain) {
    return { enabled: false, valid: false, membership: null };
  }
  const path = customerId
    ? `${adminPanelBackendPath}/Website/Membership/ValidateForCart/${encodeURIComponent(customerId)}/${encodeURIComponent(branchId)}`
    : `${adminPanelBackendPath}/Website/Membership/ValidateForCart/${encodeURIComponent(branchId)}`;

  const res = await fetch(path, {
    method: "POST",
    headers: buildHeaders(subdomain),
    body: JSON.stringify({
      branchId,
      customerId,
      ordertype: orderType,
      subtotalprice: Number(subtotalprice) || 0,
      items: Array.isArray(items) ? items : [],
      memberCode,
    }),
  });
  const data = await res.json().catch(() => ({}));
  return res.ok ? data : { enabled: Boolean(data?.enabled), valid: false, membership: null, message: data?.message };
};

export const fetchWebsitePaymentGateways = async ({ branchId, subdomain = "" } = {}) => {
  if (!adminPanelBackendPath || !branchId) return { onlineEnabled: false, gateways: [] };
  const res = await fetch(`${adminPanelBackendPath}/Website/Setting/GetActivePaymentGateways/${encodeURIComponent(branchId)}`, {
    method: "GET",
    headers: buildHeaders(subdomain),
  });
  const data = await res.json().catch(() => ({}));
  return res.ok ? data : { onlineEnabled: false, gateways: [] };
};
