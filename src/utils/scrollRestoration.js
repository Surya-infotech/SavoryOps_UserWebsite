import { useEffect, useRef } from "react";
import { useLocation, useNavigationType } from "react-router-dom";

const STORAGE_PREFIX = "savoryops_scroll:";

const normalizePath = (pathname = "/") =>
  String(pathname || "/").replace(/\/+$/, "") || "/";

export const saveScrollPosition = (pathname) => {
  if (typeof window === "undefined") return;
  const key = normalizePath(pathname);
  const currentY =
    window.scrollY ||
    document.documentElement?.scrollTop ||
    document.body?.scrollTop ||
    0;
  try {
    sessionStorage.setItem(`${STORAGE_PREFIX}${key}`, String(currentY));
  } catch {
    // ignore storage errors
  }
};

export const hasSavedScrollPosition = (pathname) => {
  if (typeof window === "undefined") return false;
  const key = normalizePath(pathname);
  try {
    return sessionStorage.getItem(`${STORAGE_PREFIX}${key}`) !== null;
  } catch {
    return false;
  }
};

export const clearSavedScrollPosition = (pathname) => {
  if (typeof window === "undefined") return;
  const key = normalizePath(pathname);
  try {
    sessionStorage.removeItem(`${STORAGE_PREFIX}${key}`);
  } catch {
    // ignore storage errors
  }
};

export const useRestoreScrollPosition = (pathname, ready = true) => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const restoredForKeyRef = useRef(null);

  useEffect(() => {
    if (!ready || typeof window === "undefined") return undefined;

    const visitId = location.key || location.pathname;
    if (restoredForKeyRef.current === visitId) return undefined;

    const shouldRestore =
      navigationType === "POP" || Boolean(location.state?.restoreScroll);
    if (!shouldRestore) return undefined;

    const key = normalizePath(pathname);
    let raw;
    try {
      raw = sessionStorage.getItem(`${STORAGE_PREFIX}${key}`);
    } catch {
      raw = null;
    }

    if (raw === null) return undefined;
    const targetY = Number(raw);
    if (!Number.isFinite(targetY) || targetY < 0) {
      clearSavedScrollPosition(key);
      return undefined;
    }

    let finished = false;
    let rafId = 0;
    let clearTimerId = 0;
    let attempts = 0;
    const maxAttempts = 20;

    const tryRestore = () => {
      attempts += 1;
      const maxScroll = Math.max(
        0,
        document.documentElement.scrollHeight - window.innerHeight
      );
      window.scrollTo({ top: targetY, left: 0, behavior: "instant" });

      if (maxScroll >= targetY || attempts >= maxAttempts) {
        finished = true;
        restoredForKeyRef.current = visitId;
        clearTimerId = window.setTimeout(() => clearSavedScrollPosition(key), 250);
        return;
      }
      rafId = window.requestAnimationFrame(tryRestore);
    };

    tryRestore();
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      if (clearTimerId) window.clearTimeout(clearTimerId);
      if (!finished && restoredForKeyRef.current === visitId) {
        restoredForKeyRef.current = null;
      }
    };
  }, [pathname, ready, navigationType, location.key, location.pathname, location.state]);
};
