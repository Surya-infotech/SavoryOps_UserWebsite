import { createContext, useContext } from "react";

export const WebsiteStatusContext = createContext(null);

export const useWebsiteStatus = () => {
  const context = useContext(WebsiteStatusContext);
  if (!context) {
    throw new Error("useWebsiteStatus must be used within a WebsiteStatusProvider");
  }
  return context;
};

/**
 * Extracts subdomain from current website host (e.g. "restaurant" from "restaurant.savoryops.website")
 */
export const getWebsiteSubdomain = () => {
  if (typeof window === "undefined") return "";

  const host = window.location.hostname;
  const parts = host.split(".");
  if (parts.length > 1) {
    return parts[0].toLowerCase().trim();
  }
};
