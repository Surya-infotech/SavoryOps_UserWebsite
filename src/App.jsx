import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes, useLocation, useNavigationType } from "react-router-dom";
import { Box, CssBaseline, ThemeProvider } from "@mui/material";
import { muiTheme } from "./theme/muiTheme.js";
import { SnackbarProvider } from "./Context/SnackbarContext.jsx";
import { WebsiteStatusProvider, UnderMaintenance } from "./Pages/Partials/UnderMaintenance.jsx";
import { useWebsiteStatus } from "./Pages/Partials/websiteStatusContext.js";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import Navbar from "./Pages/Partials/Navbar.jsx";
import Footer from "./Pages/Partials/Footer.jsx";
import LoadingSpinner from "./Pages/Custom/LoadingSpinner.jsx";
import ErrorBoundary from "./Pages/Custom/ErrorBoundary.jsx";
import { getSkeletonTypeForPath } from "./utils/routeSkeleton.js";
import { useLanguage } from "./Context/useLanguage.js";
import { processTableQrCode } from "./utils/qrTableService.js";
import RequestWaiterModal, { CallWaiterFab } from "./Components/Common/RequestWaiterModal.jsx";
import { clearSavedScrollPosition, hasSavedScrollPosition } from "./utils/scrollRestoration.js";
import { waitForTabSessionSync } from "./utils/secureTokenStorage.js";

const HomeRouter = lazy(() => import("./Router/Home.jsx"));
import {
  requestCustomerNotificationPermission,
  setupCustomerForegroundNotificationListener,
} from "./utils/firebase.js";
import "./App.scss";
import "./Scss/Pages/Partials/undermaintenance.scss";

const LoadingSplash = ({ business }) => {
  const { translations = {} } = useLanguage();
  const businessName = business?.businessname;
  const businessLogo = business?.imageUrl;

  return (
    <div className="website-status-loading-screen">
      <div className="loading-card">
        <div className="pulse-logo-wrap">
          {businessLogo ? (
            <img
              src={businessLogo}
              alt={businessName}
              className="pulse-logo-img"
              onError={(e) => {
                e.target.style.display = "none";
              }}
            />
          ) : (
            <RestaurantIcon />
          )}
        </div>
        {businessName && <h3 className="loading-title">{businessName}</h3>}
        <p className="loading-subtitle">{translations.preparingexperience}</p>
        <div className="loading-spinner-bar" />
      </div>
    </div>
  );
};

const customerTokenKey = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
const customerIdKey = import.meta.env.VITE_CUSTOMERID_NAME;
const backendUrl = import.meta.env.VITE_BACKEND_URL;

const readStoredTableDetails = () => {
  if (typeof localStorage === "undefined") return null;
  const tableNo = localStorage.getItem("selectedTableNo");
  if (!tableNo) return null;
  return {
    tableNo,
    tableId: localStorage.getItem("selectedTableId") || "",
    ownerId: localStorage.getItem("owner_id") || localStorage.getItem("ownerid") || "",
    branchId:
      localStorage.getItem("selectedBranchid") ||
      localStorage.getItem("selectedBranchId") ||
      "",
  };
};

const AppContent = () => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const { translations = {} } = useLanguage();
  const translationsRef = useRef(translations);
  useEffect(() => {
    translationsRef.current = translations;
  }, [translations]);

  const isAuthPage = location.pathname.toLowerCase() === "/signin";
  const isOrderDetailsPage =
    location.pathname.toLowerCase().startsWith("/orderdetails") ||
    /^\/orders\/[^/]+/i.test(location.pathname);

  const [tableDetails, setTableDetails] = useState(readStoredTableDetails);
  const [waiterModalOpen, setWaiterModalOpen] = useState(false);
  const [authChecking, setAuthChecking] = useState(() =>
    Boolean(customerTokenKey && !localStorage.getItem(customerTokenKey))
  );

  useEffect(() => {
    const syncTableDetails = () => {
      setTableDetails(readStoredTableDetails());
    };

    window.addEventListener("tableChange", syncTableDetails);
    window.addEventListener("storage", syncTableDetails);
    window.addEventListener("customerAuthChange", syncTableDetails);

    return () => {
      window.removeEventListener("tableChange", syncTableDetails);
      window.removeEventListener("storage", syncTableDetails);
      window.removeEventListener("customerAuthChange", syncTableDetails);
    };
  }, []);

  // Register Web Push notification token and restore cross-tab / cookie customer session
  useEffect(() => {
    let cancelled = false;

    const syncCustomerPush = () => {
      const token = customerTokenKey ? localStorage.getItem(customerTokenKey) : null;
      if (token) {
        requestCustomerNotificationPermission(token);
        setupCustomerForegroundNotificationListener();
      }
    };

    syncCustomerPush();

    const restoreSession = async () => {
      try {
        if (customerTokenKey && !localStorage.getItem(customerTokenKey)) {
          await waitForTabSessionSync(150);
          if (cancelled) return;

          if (!localStorage.getItem(customerTokenKey) && backendUrl) {
            const res = await fetch(`${backendUrl}/Website/General/verify-token`, {
              method: "GET",
              credentials: "include",
              headers: { "Content-Type": "application/json", "x-user": "customer" },
            }).catch(() => null);
            const data = res && res.ok ? await res.json().catch(() => null) : null;
            if (!cancelled && data?.authenticated && data?.id) {
              localStorage.setItem(customerTokenKey, "cookie_session");
              if (customerIdKey) localStorage.setItem(customerIdKey, String(data.id));
              window.dispatchEvent(
                new CustomEvent("customerAuthChange", {
                  detail: { isLoggedIn: true, customerId: String(data.id) },
                })
              );
            }
          }
        }
      } finally {
        if (!cancelled) {
          setAuthChecking(false);
        }
      }
    };

    restoreSession();

    const handleAuthChange = (event) => {
      if (event?.detail?.isLoggedIn) {
        syncCustomerPush();
      }
    };

    window.addEventListener("customerAuthChange", handleAuthChange);
    return () => {
      cancelled = true;
      window.removeEventListener("customerAuthChange", handleAuthChange);
    };
  }, []);

  // Scroll to top on new forward routes; preserve scroll when returning Back to a saved list position
  useEffect(() => {
    const shouldRestore =
      (navigationType === "POP" || Boolean(location.state?.restoreScroll)) &&
      hasSavedScrollPosition(location.pathname);

    if (shouldRestore) {
      return;
    }

    clearSavedScrollPosition(location.pathname);
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [location.pathname, navigationType, location.state]);

  // Handle QR code query parameters (e.g. ?data=... or ?table=...) on direct page load
  useEffect(() => {
    const search = location.search;
    if (search && (search.includes("data=") || search.includes("qr=") || search.includes("table="))) {
      processTableQrCode(window.location.href, translationsRef.current).then((res) => {
        if (res && res.success && res.tableNo) {
          try {
            const params = new URLSearchParams(window.location.search);
            params.delete("data");
            params.delete("qr");
            const newSearch = params.toString() ? `?${params.toString()}` : "";
            window.history.replaceState({}, "", `${window.location.pathname}${newSearch}`);
          } catch {
            // ignore history error
          }
        }
      });
    }
  }, [location.search]);

  return (
    <div className="user-app-container">
      {/* Top Glassmorphic Navigation Bar */}
      {!isAuthPage && <Navbar />}

      {/* Main Content Router */}
      <Box component="main" className="user-app-main">
        <Suspense
          fallback={
            <LoadingSpinner
              type={getSkeletonTypeForPath(location.pathname, location.search)}
            />
          }
        >
          <HomeRouter authChecking={authChecking} />
        </Suspense>
      </Box>

      {/* Modern Footer */}
      {!isAuthPage && <Footer />}

      {/* Call Waiter Floating Button & Modal when seated at a scanned table */}
      {!isAuthPage && !isOrderDetailsPage && tableDetails?.tableNo && (
        <>
          <CallWaiterFab
            tableNo={tableDetails.tableNo}
            branchId={tableDetails.branchId}
            onPress={() => setWaiterModalOpen(true)}
          />
          <RequestWaiterModal
            isOpen={waiterModalOpen}
            onClose={() => setWaiterModalOpen(false)}
            tableNo={tableDetails.tableNo}
            tableId={tableDetails.tableId}
            branchId={tableDetails.branchId}
            ownerId={tableDetails.ownerId}
          />
        </>
      )}
    </div>
  );
};

const WebsiteGuard = () => {
  const { loading, isWebsiteEnabled, business } = useWebsiteStatus();

  if (loading) {
    return <LoadingSplash business={business} />;
  }

  if (!isWebsiteEnabled) {
    return <UnderMaintenance />;
  }

  return (
    <Routes>
      <Route path="/*" element={<AppContent />} />
    </Routes>
  );
};

const App = () => {
  return (
    <ErrorBoundary>
      <ThemeProvider theme={muiTheme}>
        <CssBaseline />
        <BrowserRouter>
          <SnackbarProvider>
            <WebsiteStatusProvider>
              <WebsiteGuard />
            </WebsiteStatusProvider>
          </SnackbarProvider>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  );
};

export default App;