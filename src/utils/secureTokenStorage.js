/**
 * Secure token storage bootstrap for SavoryOps UserWebsite.
 * - Moves Customer JWT out of persistent localStorage into sessionStorage and scrubs localStorage.
 * - Injects `credentials: "include"` on API requests so the backend HttpOnly `customer_token` cookie
 *   authenticates seamlessly across tabs and browser restarts.
 */

const COOKIE_SESSION_MARKER = "cookie_session";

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
  if (backendUrl && url.startsWith(backendUrl)) return true;
  return !/^https?:\/\//i.test(url);
};

export const initSecureTokenStorage = ({
  customerTokenKey = "savoryopscustomer_token",
  backendUrl = "",
} = {}) => {
  if (typeof window === "undefined") return;

  const tokenKeys = new Set([customerTokenKey].filter(Boolean));

  try {
    const rawGet = Storage.prototype.getItem.bind(window.localStorage);
    const rawRemove = Storage.prototype.removeItem.bind(window.localStorage);

    for (const key of tokenKeys) {
      const legacyVal = rawGet(key);
      if (legacyVal) {
        if (!window.sessionStorage.getItem(key)) {
          window.sessionStorage.setItem(key, legacyVal);
        }
        rawRemove(key);
      }
    }

    const origProtoGet = Storage.prototype.getItem;
    const origProtoSet = Storage.prototype.setItem;
    const origProtoRemove = Storage.prototype.removeItem;

    Storage.prototype.getItem = function (key) {
      if (this === window.localStorage && tokenKeys.has(key)) {
        return window.sessionStorage.getItem(key);
      }
      return origProtoGet.call(this, key);
    };

    Storage.prototype.setItem = function (key, value) {
      if (this === window.localStorage && tokenKeys.has(key)) {
        rawRemove(key);
        return window.sessionStorage.setItem(key, String(value));
      }
      return origProtoSet.call(this, key, value);
    };

    Storage.prototype.removeItem = function (key) {
      if (this === window.localStorage && tokenKeys.has(key)) {
        rawRemove(key);
        window.sessionStorage.removeItem(key);
        return undefined;
      }
      return origProtoRemove.call(this, key);
    };
  } catch {
    /* ignore storage proxy errors */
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

        if (!isBackendRequest(url, backendUrl)) {
          return baseFetch(resource, config);
        }

        const nextConfig = { ...config };
        if (!nextConfig.credentials) {
          nextConfig.credentials = "include";
        }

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
        } else if (headers && typeof headers === "object") {
          const nextHeaders = { ...headers };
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
          headers = nextHeaders;
        }

        return baseFetch(resource, {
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
