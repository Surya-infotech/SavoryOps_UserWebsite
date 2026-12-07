import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import LocationOnIcon from "@mui/icons-material/LocationOn";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import CheckIcon from "@mui/icons-material/Check";
import SearchIcon from "@mui/icons-material/Search";
import StorefrontIcon from "@mui/icons-material/Storefront";
import DeliveryDiningIcon from "@mui/icons-material/DeliveryDining";
import PersonOutlinedIcon from "@mui/icons-material/PersonOutlined";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import CloseIcon from "@mui/icons-material/Close";
import PhoneInTalkIcon from "@mui/icons-material/PhoneInTalk";
import TableRestaurantIcon from "@mui/icons-material/TableRestaurant";
import LocalOfferIcon from "@mui/icons-material/LocalOffer";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import StarsIcon from "@mui/icons-material/Stars";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import LoginIcon from "@mui/icons-material/Login";
import LogoutIcon from "@mui/icons-material/Logout";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import SettingsOutlinedIcon from "@mui/icons-material/SettingsOutlined";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import RateReviewOutlinedIcon from "@mui/icons-material/RateReviewOutlined";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import QrCodeScannerIcon from "@mui/icons-material/QrCodeScanner";
import NightsStayIcon from "@mui/icons-material/NightsStay";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";

const QrScannerModal = lazy(() => import("./QrScannerModal.jsx"));
import { useLanguage } from "../../Context/useLanguage.js";
import { getCartTotalCount } from "../../utils/cartService.js";
import { clearAppliedCoupon } from "../../utils/couponService.js";
import { clearMembershipSessionState } from "../../utils/membershipService.js";
import { clearRewardSessionState } from "../../utils/rewardService.js";
import { clearGiftCardWalletSession } from "../../utils/giftCardService.js";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import { clearStorageOnLogout, logoutCustomerApi } from "../../utils/authUtils.js";
import HandleUnauthorized from "../../utils/HandleUnauthorized.jsx";
import { clearSelectedTable } from "../../utils/qrTableService.js";
import { getAvailableOrderTypes } from "../../utils/operatingHoursHelper.js";
import { useWebsiteStatus, getWebsiteSubdomain } from "./UnderMaintenance.jsx";
import { LanguageDropdown } from "./LanguageDropdown.jsx";
import NotificationDropdown from "./NotificationDropdown.jsx";
import NavSearchBar from "./NavSearchBar.jsx";
import "../../Scss/Components/General/dropdown.scss";
import "../../Scss/Pages/Partials/navbar.scss";

const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;

/**
 * Helper to retrieve stored branch or default to first available branch
 */
const getStoredBranch = (branches = []) => {
  if (!Array.isArray(branches) || branches.length === 0) return null;
  const savedId = localStorage.getItem("selectedBranchId");
  if (savedId) {
    const found = branches.find(
      (b) =>
        String(b._id) === String(savedId) ||
        String(b.branchid) === String(savedId)
    );
    if (found) return found;
  }
  return branches[0] || null;
};

/* ==========================================================================
   1. BranchDropdown Component
   ========================================================================== */
const BranchDropdown = ({ className = "", onBranchChange }) => {
  const { translations = {}, isRtl } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [branches, setBranches] = useState([]);
  const [selectedBranch, setSelectedBranch] = useState(() => {
    if (typeof window !== "undefined" && window.__selectedBranch) {
      return window.__selectedBranch;
    }
    return null;
  });
  const dropdownRef = useRef(null);
  const searchInputRef = useRef(null);

  // Auto focus search input when dropdown is opened
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearch("");
    }
  }, [isOpen]);

  // Fetch branches directly via subdomain API
  useEffect(() => {
    const fetchBranches = async () => {
      const currentSubdomain = getWebsiteSubdomain();
      let resolvedBranch = window.__selectedBranch || null;
      if (!currentSubdomain) {
        if (typeof window !== "undefined") {
          window.__branchesLoaded = true;
          window.dispatchEvent(
            new CustomEvent("branchesLoaded", { detail: { branch: resolvedBranch } })
          );
        }
        return;
      }
      try {
        const res = await fetch(`${adminPanelBackendPath}/Website/Home/GetBranches`, {
          method: "GET",
          headers: { "Content-Type": "application/json", "x-user": "admin", "x-subdomain": currentSubdomain, },
        });
        const data = await res.json();
        if (res.ok && data.success && Array.isArray(data.branches) && data.branches.length > 0) {
          setBranches(data.branches);
          const current = getStoredBranch(data.branches);
          setSelectedBranch(current);
          if (current) {
            resolvedBranch = current;
            const branchId = current._id;
            window.__selectedBranch = current;
            const savedId = localStorage.getItem("selectedBranchId");
            if (!savedId || !data.branches.some(b => String(b._id) === String(savedId))) {
              localStorage.setItem("selectedBranchId", branchId);
            }
            if (current.branchid != null) {
              localStorage.setItem("selectedBranchid", String(current.branchid));
            }
            if (current.ownerid != null) {
              localStorage.setItem("ownerid", String(current.ownerid));
            }
            if (typeof onBranchChange === "function") {
              onBranchChange(current);
            }
            window.dispatchEvent(
              new CustomEvent("branchChange", {
                detail: current,
              })
            );
          }
        }
      } catch (err) {
        console.error("Error fetching website branches:", err);
      } finally {
        if (typeof window !== "undefined") {
          window.__branchesLoaded = true;
          window.dispatchEvent(
            new CustomEvent("branchesLoaded", { detail: { branch: resolvedBranch } })
          );
        }
      }
    };

    fetchBranches();
  }, [onBranchChange]);

  // Keep state synchronized if branch changes elsewhere
  useEffect(() => {
    const handleBranchChange = (e) => {
      if (e?.detail) {
        const branchObj = e.detail;
        const matched =
          branches.find(
            (b) =>
              String(b._id) === String(branchObj._id) ||
              String(b.branchid) === String(branchObj.branchid || branchObj.branchId)
          ) || branchObj;

        setSelectedBranch(matched);
        window.__selectedBranch = matched;
        if (matched?._id) {
          localStorage.setItem("selectedBranchId", matched._id);
        }
        if (matched?.branchid != null) {
          localStorage.setItem("selectedBranchid", String(matched.branchid));
        }
        if (matched?.ownerid != null) {
          localStorage.setItem("ownerid", String(matched.ownerid));
        }
        if (typeof onBranchChange === "function") {
          onBranchChange(matched);
        }
      }
    };

    const handleStorage = (e) => {
      if (e.key === "selectedBranchId" && e.newValue) {
        const found = branches.find(
          (b) => String(b._id) === String(e.newValue) || String(b.branchid) === String(e.newValue)
        );
        if (found) {
          setSelectedBranch(found);
          window.__selectedBranch = found;
          if (typeof onBranchChange === "function") {
            onBranchChange(found);
          }
        }
      }
    };

    window.addEventListener("branchChange", handleBranchChange);
    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("branchChange", handleBranchChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, [branches, onBranchChange]);

  // Allow sibling components (like Footer) to request current branch without refetching API
  useEffect(() => {
    const handleRequestBranch = () => {
      const active = selectedBranch || window.__selectedBranch;
      if (active) {
        window.dispatchEvent(
          new CustomEvent("branchChange", {
            detail: active,
          })
        );
      }
    };

    window.addEventListener("requestBranch", handleRequestBranch);
    return () => {
      window.removeEventListener("requestBranch", handleRequestBranch);
    };
  }, [selectedBranch]);

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleBranchSelect = (branch) => {
    setSelectedBranch(branch);
    const branchId = branch._id;
    localStorage.setItem("selectedBranchId", branchId);
    if (branch.branchid != null) {
      localStorage.setItem("selectedBranchid", String(branch.branchid));
    }
    if (branch.ownerid != null) {
      localStorage.setItem("ownerid", String(branch.ownerid));
    }
    localStorage.removeItem("owner_id");
    window.__selectedBranch = branch;
    setIsOpen(false);
    setSearch("");

    // Remove table & coupon details when switching branch
    clearSelectedTable();
    clearAppliedCoupon();

    if (typeof onBranchChange === "function") {
      onBranchChange(branch);
    }

    // Notify other components (HomePage, HomeBanner, Reservation, Footer, etc.) about branch change
    window.dispatchEvent(
      new CustomEvent("branchChange", {
        detail: branch,
      })
    );
  };

  const filteredBranches = branches.filter((branch) => {
    const query = search.toLowerCase().trim();
    if (!query) return true;
    const name = branch.branchname || "";
    const address = branch.address || "";
    return (
      name.toLowerCase().includes(query) ||
      address.toLowerCase().includes(query)
    );
  });

  return (
    <div
      ref={dropdownRef}
      className={`dropdown branch-dropdown-wrapper ${className} ${isOpen ? "open is-open" : ""}`}
      dir={isRtl ? "rtl" : "ltr"}
    >
      <button
        type="button"
        className="branch-trigger-btn"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        title={selectedBranch?.branchname || translations.selectbranch}
      >
        <LocationOnIcon className="branch-icon-pin" />
        <span className="branch-active-name">{selectedBranch?.branchname || translations.selectbranch}</span>
        <KeyboardArrowDownIcon
          className={`branch-chevron ${isOpen ? "rotated" : ""}`}
        />
      </button>

      {isOpen && (
        <div
          className={`dropdown-menu dropdown-menu-panel dropdownul branch-dropdown-menu ${isRtl ? "rtl-dropdownul" : ""}`}
          role="listbox"
          dir={isRtl ? "rtl" : "ltr"}
        >
          {/* Dedicated Fixed Search Bar Header - Same as Manage Address Dropdown */}
          <div className="dropdown-search-wrapper" onClick={(e) => e.stopPropagation()}>
            <div className="dropdown-search-box">
              <SearchIcon className="dropdown-search-icon" fontSize="small" />
              <input
                ref={searchInputRef}
                type="text"
                className="dropdown-search-input"
                placeholder={translations.searchbranchname || translations.search}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                autoComplete="off"
              />
              {search && (
                <button
                  type="button"
                  className="dropdown-search-clear-btn"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSearch("");
                    searchInputRef.current?.focus();
                  }}
                  aria-label={translations.clearsearch}
                >
                  <CloseIcon className="dropdown-clear-icon" fontSize="inherit" />
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Items List - Same as Manage Address Dropdown ul */}
          <ul className="dropdown-items-list branch-dropdown-items-list" role="listbox">
            {filteredBranches.length > 0 ? (
              filteredBranches.map((branch) => {
                const isSelected =
                  String(selectedBranch?._id) === String(branch._id);
                return (
                  <li key={branch._id} role="presentation">
                    <a
                      className={`dropdown-item ${isSelected ? "selected" : ""}`}
                      title={branch.branchname}
                      onClick={() => handleBranchSelect(branch)}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <div className="branch-item-row">
                        <StorefrontIcon className="branch-item-icon" fontSize="small" />
                        <div className="branch-item-text">
                          <span className="branch-item-name">{branch.branchname}</span>
                          {branch.address && (
                            <span className="branch-item-address">{branch.address}</span>
                          )}
                        </div>
                        {isSelected && (
                          <CheckIcon className="branch-item-check-icon" fontSize="small" />
                        )}
                      </div>
                    </a>
                  </li>
                );
              })
            ) : (
              <li className="dropdown-no-record">
                {search
                  ? `${translations.nobranchesfound || translations.norecordfound} "${search}"`
                  : translations.nobranchesfound || translations.norecordfound}
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
};

/* ==========================================================================
   2. OrderTypeDropdown Component
   ========================================================================== */
const getOrderTypeNavIcon = (typeName = "") => {
  const lower = String(typeName).toLowerCase().replace(/[\s_-]+/g, "");
  if (lower.includes("delivery")) return <DeliveryDiningIcon className="order-type-icon-pin" />;
  if (lower.includes("pickup")) return <StorefrontIcon className="order-type-icon-pin" />;
  if (lower.includes("dine")) return <TableRestaurantIcon className="order-type-icon-pin" />;
  return <RestaurantMenuIcon className="order-type-icon-pin" />;
};

const OrderTypeDropdown = ({ className = "" }) => {
  const { isRtl, translations = {} } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [orderTypes, setOrderTypes] = useState([]);
  const [isAfterHours, setIsAfterHours] = useState(false);
  const [isBranchClosed, setIsBranchClosed] = useState(false);
  const [selectedOrderType, setSelectedOrderType] = useState(() => {
    return localStorage.getItem("selectedOrderType") || "";
  });
  const dropdownRef = useRef(null);

  const fetchOrderTypes = useCallback(async (explicitBranchId) => {
    const currentSubdomain = getWebsiteSubdomain();
    if (!currentSubdomain) return;

    const branchId =
      explicitBranchId ||
      localStorage.getItem("selectedBranchId") ||
      (typeof window !== "undefined" && window.__selectedBranch?._id);

    if (!branchId) return;

    try {
      const res = await fetch(`${adminPanelBackendPath}/Website/Home/GetBranchSettings/${branchId}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "x-user": "admin",
          "x-subdomain": currentSubdomain,
        },
      });

      const data = await res.json();
      if (res.ok && data.success && data.branchSetting) {
        const nextModules = data.modules && typeof data.modules === "object" ? data.modules : (window.__modules || {});
        const nextCouponEnabled = data.couponEnabled === true || nextModules.coupon === true;
        const nextMembershipEnabled = data.membershipEnabled === true || nextModules.membership === true;
        if (typeof window !== "undefined") {
          window.__branchSetting = data.branchSetting;
          window.__branchHours = data.branchHours || null;
          window.__modules = nextModules;
          window.__couponEnabled = nextCouponEnabled;
          window.__membershipEnabled = nextMembershipEnabled;
        }
        window.dispatchEvent(
          new CustomEvent("branchSettingChange", {
            detail: data.branchSetting,
          })
        );
        window.dispatchEvent(
          new CustomEvent("branchSettingsLoaded", {
            detail: {
              branchSetting: data.branchSetting,
              branchHours: data.branchHours || null,
              modules: nextModules,
              couponEnabled: nextCouponEnabled,
            },
          })
        );

        const hoursInfo = getAvailableOrderTypes({
          branchSetting: data.branchSetting,
          branchHoursDoc: data.branchHours,
          translations,
        });

        setIsAfterHours(Boolean(hoursInfo.isAfterHours));
        setIsBranchClosed(!hoursInfo.isOpen);

        const available = hoursInfo.activeOrderTypes || [];
        setOrderTypes(available);

        const saved = localStorage.getItem("selectedOrderType");
        const exists = available.some(
          (t) => t.ordertypename.toLowerCase() === (saved || "").toLowerCase()
        );

        if (exists) {
          setSelectedOrderType(saved);
        } else if (available.length > 0) {
          const first = available[0].ordertypename;
          setSelectedOrderType(first);
          localStorage.setItem("selectedOrderType", first);
          clearSelectedTable();
          window.dispatchEvent(
            new CustomEvent("orderTypeChange", {
              detail: { orderType: first },
            })
          );
        }
      }
    } catch (err) {
      console.error("Error fetching branch order types in Navbar:", err);
    }
  }, []);

  useEffect(() => {
    fetchOrderTypes();

    const handleBranchChange = (e) => {
      fetchOrderTypes(e?.detail?._id);
    };
    const handleStorage = (e) => {
      if (e.key === "selectedBranchId") {
        fetchOrderTypes(e.newValue);
      } else if (e.key === "selectedOrderType") {
        setSelectedOrderType(e.newValue || "");
      }
    };
    const handleOrderTypeChange = (e) => {
      if (e.detail?.orderType) {
        setSelectedOrderType(e.detail.orderType);
      }
    };

    window.addEventListener("branchChange", handleBranchChange);
    window.addEventListener("storage", handleStorage);
    window.addEventListener("orderTypeChange", handleOrderTypeChange);

    return () => {
      window.removeEventListener("branchChange", handleBranchChange);
      window.removeEventListener("storage", handleStorage);
      window.removeEventListener("orderTypeChange", handleOrderTypeChange);
    };
  }, [fetchOrderTypes]);

  // Allow all pages (HomePage, HomeMenuShowcase, MenuPage, CartPage) to request current branchSetting from Navbar
  useEffect(() => {
    const handleRequestBranchSetting = () => {
      const setting = typeof window !== "undefined" ? window.__branchSetting : null;
      const hours = typeof window !== "undefined" ? window.__branchHours : null;
      if (setting) {
        window.dispatchEvent(
          new CustomEvent("branchSettingChange", {
            detail: setting,
          })
        );
        window.dispatchEvent(
          new CustomEvent("branchSettingsLoaded", {
            detail: {
              branchSetting: setting,
              branchHours: hours,
            },
          })
        );
      }
    };

    window.addEventListener("requestBranchSetting", handleRequestBranchSetting);
    return () => {
      window.removeEventListener("requestBranchSetting", handleRequestBranchSetting);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleSelect = (typeName) => {
    setSelectedOrderType(typeName);
    localStorage.setItem("selectedOrderType", typeName);
    // Remove table details when order type changes
    clearSelectedTable();
    setIsOpen(false);
    window.dispatchEvent(
      new CustomEvent("orderTypeChange", {
        detail: { orderType: typeName },
      })
    );
  };

  if (orderTypes.length === 0) {
    if (isBranchClosed) {
      return (
        <div className={`order-type-closed-badge ${className}`} title={translations.branchclosed}>
          <span className="closed-status-dot"></span>
          <span className="closed-status-text">{translations.closed}</span>
        </div>
      );
    }
    return null;
  }

  const activeName = selectedOrderType || orderTypes[0]?.ordertypename || translations.ordertype;

  return (
    <div
      ref={dropdownRef}
      className={`dropdown order-type-dropdown-wrapper ${className} ${isOpen ? "open is-open" : ""}`}
      dir={isRtl ? "rtl" : "ltr"}
    >
      <button
        type="button"
        className={`order-type-trigger-btn ${isAfterHours ? "is-after-hours-trigger" : ""}`}
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
        title={isAfterHours ? `${translations.afterhoursordering}: ${activeName}` : `${translations.ordertype}: ${activeName}`}
      >
        {isAfterHours ? (
          <NightsStayIcon className="order-type-icon-pin after-hours-nav-icon" />
        ) : (
          getOrderTypeNavIcon(activeName)
        )}
        <span className="order-type-active-name">{activeName}</span>
        {isAfterHours && (
          <span className="after-hours-nav-tag" title={translations.afterhoursorderingactive}>
            {translations.night}
          </span>
        )}
        <KeyboardArrowDownIcon
          className={`order-type-chevron ${isOpen ? "rotated" : ""}`}
        />
      </button>

      {isOpen && (
        <div
          className={`dropdown-menu dropdown-menu-panel dropdownul order-type-dropdown-menu ${isRtl ? "rtl-dropdownul" : ""}`}
          role="listbox"
          dir={isRtl ? "rtl" : "ltr"}
        >
          {isAfterHours && (
            <div className="after-hours-dropdown-banner">
              <div className="banner-title-row">
                <NightsStayIcon fontSize="small" />
                <span>{translations.afterhoursordering}</span>
              </div>
            </div>
          )}
          <ul className="dropdown-items-list order-type-items-list" role="listbox">
            {orderTypes.map((ot) => {
              const isSelected =
                activeName.toLowerCase() === ot.ordertypename.toLowerCase();
              return (
                <li key={ot.ordertypeid || ot.ordertypename} role="presentation">
                  <a
                    className={`dropdown-item ${isSelected ? "selected" : ""}`}
                    onClick={() => handleSelect(ot.ordertypename)}
                    role="option"
                    aria-selected={isSelected}
                  >
                    <div className="order-type-item-row">
                      <div className="order-type-item-icon">
                        {getOrderTypeNavIcon(ot.ordertypename)}
                      </div>
                      <span className="order-type-item-name">{ot.ordertypename}</span>
                      {isSelected && <CheckIcon className="order-type-check-icon" fontSize="small" />}
                    </div>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
};

const customerTokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

/* ==========================================================================
   3. Customer Auth Hook & ProfileDropdown Component
   ========================================================================== */
const useCustomerAuth = () => {
  const navigate = useNavigate();
  const { showSnackbar } = useSnackbar();
  const { translations = {} } = useLanguage();

  const [customerDetails, setCustomerDetails] = useState(null);
  const [isLoggedIn, setIsLoggedIn] = useState(() => {
    const token = localStorage.getItem(customerTokenName);
    const customerId = localStorage.getItem(customerIdName);
    return Boolean(token || customerId);
  });

  const fetchCustomerDetails = async (customerId, token) => {
    if (!customerId || !adminPanelBackendPath) return;

    try {
      const response = await fetch(`${adminPanelBackendPath}/Website/General/GetCustomerDetails/${customerId}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "x-user": "customer",
          Authorization: `Bearer ${token}`,
        },
      });

      const data = await response.json().catch(() => null);
      if (HandleUnauthorized(data, handleSignOut, navigate)) return;

      if (response.ok && data) {
        setCustomerDetails(data);
        setIsLoggedIn(true);
      }
    } catch (error) {
      console.error("Error fetching customer details:", error);
    }
  };

  useEffect(() => {
    const token = localStorage.getItem(customerTokenName);
    const customerId = localStorage.getItem(customerIdName);
    if (customerId) {
      fetchCustomerDetails(customerId, token);
    }

    const handleAuthChange = (event) => {
      const detail = event?.detail;
      if (detail?.isLoggedIn && detail?.customerId) {
        const currentToken = localStorage.getItem(customerTokenName);
        setIsLoggedIn(true);
        fetchCustomerDetails(detail.customerId, currentToken);
      } else {
        setCustomerDetails(null);
        setIsLoggedIn(false);
      }
    };

    window.addEventListener("customerAuthChange", handleAuthChange);
    return () => {
      window.removeEventListener("customerAuthChange", handleAuthChange);
    };
  }, []);

  const handleSignOut = async () => {
    const token = localStorage.getItem(customerTokenName);
    const customerId = localStorage.getItem(customerIdName);

    // Call backend API to remove token from database tokens array
    await logoutCustomerApi(token, customerId);
    clearMembershipSessionState();
    clearRewardSessionState();
    clearGiftCardWalletSession();
    clearStorageOnLogout();
    window.dispatchEvent(
      new CustomEvent("cartUpdated", {
        detail: [],
      })
    );

    setCustomerDetails(null);
    setIsLoggedIn(false);

    showSnackbar(translations.signedoutsuccessfully, "success");

    window.dispatchEvent(
      new CustomEvent("customerAuthChange", {
        detail: { isLoggedIn: false },
      })
    );

    navigate("/");
  };

  const fullName = customerDetails
    ? `${customerDetails.customerfirstname || ""} ${customerDetails.customerlastname || ""}`.trim()
    : "";

  const displayName = isLoggedIn
    ? (fullName || translations.myaccount)
    : (translations.guestuser);

  const displaySubtitle = isLoggedIn
    ? (customerDetails?.phone || "")
    : (translations.signinwithphone);

  return {
    customerDetails,
    isLoggedIn,
    handleSignOut,
    displayName,
    displaySubtitle,
    translations,
  };
};

const ProfileDropdown = ({ className = "", auth: externalAuth, onOpenDrawer }) => {
  const localAuth = useCustomerAuth();
  const auth = externalAuth || localAuth;
  const { customerDetails, isLoggedIn, handleSignOut, displayName, displaySubtitle, translations } = auth;
  const { membershipEnabled, rewardsEnabled, giftCardsEnabled, cashbackEnabled } = useWebsiteStatus();
  const hasGiftCardsOrCashback = Boolean(giftCardsEnabled || cashbackEnabled);

  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [customerDetails?.profileurl]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const handleButtonClick = () => {
    // On mobile & tablet screens (<= 900px), clicking the profile button opens the drawer directly
    if (typeof window !== "undefined" && window.innerWidth <= 900 && onOpenDrawer) {
      onOpenDrawer();
      return;
    }
    setIsOpen((prev) => !prev);
  };

  return (
    <div
      ref={dropdownRef}
      className={`profile-dropdown-wrapper ${className} ${isOpen ? "open" : ""}`}
    >
      <button
        type="button"
        className={`nav-profile-btn ${isOpen ? "active" : ""}`}
        onClick={handleButtonClick}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        title={displayName}
      >
        {isLoggedIn && customerDetails?.profileurl && !imgError ? (
          <img
            src={customerDetails.profileurl}
            alt={displayName}
            className="nav-profile-avatar-img"
            onError={() => setImgError(true)}
          />
        ) : (
          <PersonOutlinedIcon className="nav-profile-icon" />
        )}
      </button>

      {isOpen && (
        <div className="profile-dropdown-menu" role="menu">
          {/* User Info Header - Clickable to open Customer Profile page */}
          {isLoggedIn ? (
            <Link
              to="/profile"
              className="profile-menu-header clickable"
              onClick={() => setIsOpen(false)}
              id="profile-dropdown-header-btn"
              title={translations.myaccount}
            >
              <div className="profile-avatar">
                {customerDetails?.profileurl ? (
                  <img
                    src={customerDetails.profileurl}
                    alt={displayName}
                    className="profile-avatar-img"
                    onError={(e) => {
                      e.target.style.display = "none";
                    }}
                  />
                ) : (
                  <PersonOutlinedIcon />
                )}
              </div>
              <div className="profile-user-details">
                <span className="profile-name">{displayName}</span>
                <span className="profile-subtitle">{displaySubtitle}</span>
              </div>
              <ChevronRightIcon className="profile-header-arrow" />
            </Link>
          ) : (
            <div className="profile-menu-header">
              <div className="profile-avatar">
                <PersonOutlinedIcon />
              </div>
              <div className="profile-user-details">
                <span className="profile-name">{displayName}</span>
                <span className="profile-subtitle">{displaySubtitle}</span>
              </div>
            </div>
          )}

          {isLoggedIn && (
            <>
              <div className="profile-menu-divider" />

              {/* Quick Nav Links */}
              <div className="profile-menu-links">
                <Link
                  to="/orders"
                  className="profile-menu-item"
                  onClick={() => setIsOpen(false)}
                >
                  <ReceiptLongOutlinedIcon fontSize="small" />
                  <span>{translations.orders}</span>
                </Link>

                <Link
                  to="/reservation"
                  className="profile-menu-item"
                  onClick={() => setIsOpen(false)}
                >
                  <TableRestaurantIcon fontSize="small" />
                  <span>{translations.tablereservation}</span>
                </Link>

                {membershipEnabled && (
                  <Link
                    to="/membershiphistory"
                    className="profile-menu-item"
                    onClick={() => setIsOpen(false)}
                  >
                    <CardMembershipIcon fontSize="small" />
                    <span>{translations.mymemberships}</span>
                  </Link>
                )}

                {rewardsEnabled && (
                  <Link
                    to="/rewards"
                    className="profile-menu-item"
                    onClick={() => setIsOpen(false)}
                  >
                    <StarsIcon fontSize="small" />
                    <span>{translations.loyaltyrewards}</span>
                  </Link>
                )}

                {hasGiftCardsOrCashback && (
                  <Link
                    to="/giftcards"
                    className="profile-menu-item"
                    onClick={() => setIsOpen(false)}
                  >
                    <CardGiftcardIcon fontSize="small" />
                    <span>{giftCardsEnabled ? translations.giftcards : translations.cashback}</span>
                  </Link>
                )}

                <Link
                  to="/manage-address"
                  className="profile-menu-item"
                  onClick={() => setIsOpen(false)}
                >
                  <LocationOnOutlinedIcon fontSize="small" />
                  <span>{translations.manageaddress}</span>
                </Link>

                <Link
                  to="/my-reviews"
                  className="profile-menu-item"
                  onClick={() => setIsOpen(false)}
                >
                  <RateReviewOutlinedIcon fontSize="small" />
                  <span>{translations.myreviews}</span>
                </Link>

                <Link
                  to="/settings"
                  className="profile-menu-item"
                  onClick={() => setIsOpen(false)}
                >
                  <SettingsOutlinedIcon fontSize="small" />
                  <span>{translations.settings}</span>
                </Link>
              </div>
            </>
          )}

          <div className="profile-menu-divider" />

          {/* Action Button */}
          <div className="profile-menu-footer">
            {isLoggedIn ? (
              <button
                type="button"
                className="profile-action-btn logout"
                onClick={handleSignOut}
              >
                <LogoutIcon fontSize="small" />
                <span>{translations.logout}</span>
              </button>
            ) : (
              <Link
                to="/signin"
                className="profile-action-btn login"
                onClick={() => setIsOpen(false)}
                id="nav-profile-signin-link"
              >
                <LoginIcon fontSize="small" />
                <span>{translations.signinwithphone}</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/* ==========================================================================
   4. Announcement Ticker Component (Scrolls only when overflowing)
   ========================================================================== */
const AnnouncementTicker = ({ text }) => {
  const containerRef = useRef(null);
  const textMeasureRef = useRef(null);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const checkOverflow = () => {
      if (containerRef.current && textMeasureRef.current) {
        const containerWidth = containerRef.current.clientWidth;
        const textWidth = textMeasureRef.current.scrollWidth;
        setIsOverflowing(textWidth > containerWidth);
      }
    };

    checkOverflow();

    let ro;
    if (typeof ResizeObserver !== "undefined" && containerRef.current) {
      ro = new ResizeObserver(() => {
        checkOverflow();
      });
      ro.observe(containerRef.current);
    }

    window.addEventListener("resize", checkOverflow);
    return () => {
      if (ro) ro.disconnect();
      window.removeEventListener("resize", checkOverflow);
    };
  }, [text]);

  return (
    <div
      className={`nav-top-announcement ${isOverflowing ? "is-scrolling" : "is-static"}`}
      ref={containerRef}
      title={text}
    >
      <span
        ref={textMeasureRef}
        className="nav-top-text-measurer"
        aria-hidden="true"
      >
        {text}
      </span>

      {isOverflowing ? (
        <div className="nav-top-marquee-track">
          <span className="nav-top-marquee-item">
            <span className="nav-top-text">{text}</span>
            <span className="nav-top-bullet" aria-hidden="true">•</span>
          </span>
          <span className="nav-top-marquee-item" aria-hidden="true">
            <span className="nav-top-text">{text}</span>
            <span className="nav-top-bullet">•</span>
          </span>
          <span className="nav-top-marquee-item" aria-hidden="true">
            <span className="nav-top-text">{text}</span>
            <span className="nav-top-bullet">•</span>
          </span>
          <span className="nav-top-marquee-item" aria-hidden="true">
            <span className="nav-top-text">{text}</span>
            <span className="nav-top-bullet">•</span>
          </span>
        </div>
      ) : (
        <span className="nav-top-text">{text}</span>
      )}
    </div>
  );
};

/* ==========================================================================
   5. Main Navbar Component
   ========================================================================== */
const Navbar = () => {
  const auth = useCustomerAuth();
  const navigate = useNavigate();
  const { translations = {}, language } = useLanguage();
  const [cartCount, setCartCount] = useState(getCartTotalCount);

  useEffect(() => {
    const handleCartUpdated = () => {
      setCartCount(getCartTotalCount());
    };
    window.addEventListener("cartUpdated", handleCartUpdated);
    return () => window.removeEventListener("cartUpdated", handleCartUpdated);
  }, []);
  const [isScrolled, setIsScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [isScanModalOpen, setIsScanModalOpen] = useState(false);

  const location = useLocation();

  const [selectedBranch, setSelectedBranch] = useState(() => {
    if (typeof window !== "undefined" && window.__selectedBranch) {
      return window.__selectedBranch;
    }
    return null;
  });

  useEffect(() => {
    if (typeof window !== "undefined" && window.__selectedBranch) {
      setSelectedBranch(window.__selectedBranch);
    }

    const handleBranchChange = (e) => {
      if (e?.detail) {
        setSelectedBranch(e.detail);
      }
    };

    window.addEventListener("branchChange", handleBranchChange);
    window.dispatchEvent(new CustomEvent("requestBranch"));

    return () => {
      window.removeEventListener("branchChange", handleBranchChange);
    };
  }, []);

  const displayPhone = selectedBranch?.phone || "";

  // Close mobile drawer whenever language or route changes
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [language, location.pathname]);

  // Listen to close event and handle desktop resize
  useEffect(() => {
    const handleClose = () => setMobileMenuOpen(false);
    const handleResize = () => {
      if (window.innerWidth > 900) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("closeMobileMenu", handleClose);
    window.addEventListener("resize", handleResize);
    return () => {
      window.removeEventListener("closeMobileMenu", handleClose);
      window.removeEventListener("resize", handleResize);
    };
  }, []);

  // Scroll listener for elevation
  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 25) {
        setIsScrolled(true);
      } else {
        setIsScrolled(false);
      }
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  // Lock body scroll when mobile drawer is open
  useEffect(() => {
    if (mobileMenuOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [mobileMenuOpen]);

  const { business, membershipEnabled, rewardsEnabled, giftCardsEnabled, cashbackEnabled } = useWebsiteStatus();
  const brandDisplayName = business?.businessname;
  const brandLogoUrl = business?.imageUrl;

  const navLinks = [
    { label: translations.menu, path: "/menu", icon: <RestaurantMenuIcon fontSize="inherit" /> },
    { label: translations.offers, path: "/offers", badge: translations.hot, badgeVariant: "hot", icon: <LocalOfferIcon fontSize="inherit" /> },
    { label: translations.booktable, path: "/reservation", icon: <TableRestaurantIcon fontSize="inherit" /> },
    ...(membershipEnabled
      ? [{ label: translations.membership, path: "/membership", badge: "VIP", badgeVariant: "vip", icon: <CardMembershipIcon fontSize="inherit" /> }]
      : []),
    ...(rewardsEnabled
      ? [{ label: translations.loyaltyrewards, path: "/rewards", icon: <StarsIcon fontSize="inherit" /> }]
      : []),
    ...(giftCardsEnabled || cashbackEnabled
      ? [{ label: giftCardsEnabled ? translations.giftcards : translations.cashback, path: "/giftcards", icon: <CardGiftcardIcon fontSize="inherit" /> }]
      : []),
  ];

  const [announcement, setAnnouncement] = useState({
    showAnnouncement: true,
    announcementText: "",
  });

  useEffect(() => {
    let isMounted = true;
    const fetchAnnouncement = async () => {
      const currentSubdomain = getWebsiteSubdomain();
      if (!currentSubdomain) return;
      try {
        const res = await fetch(`${adminPanelBackendPath}/Website/General/GetAnnouncement`, {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "x-user": "admin",
            "x-subdomain": currentSubdomain,
          },
        });
        const data = await res.json();
        if (isMounted && res.ok && data.success && data.announcement) {
          setAnnouncement({
            showAnnouncement: data.announcement.showAnnouncement !== undefined ? Boolean(data.announcement.showAnnouncement) : true,
            announcementText: data.announcement.announcementText || "",
          });
        }
      } catch (err) {
        console.error("Error fetching announcement setting:", err);
      }
    };

    fetchAnnouncement();
    return () => {
      isMounted = false;
    };
  }, []);

  return (
    <>
      <header className={`savory-navbar-wrapper ${isScrolled ? "scrolled" : ""}`}>
        {/* --- Top Utility Bar --- */}
        {(announcement.showAnnouncement || displayPhone) && (
          <div className="nav-top-bar">
            <div className="nav-top-inner">
              <div className="nav-top-left">
                <span className="top-badge">
                  <span className="live-dot"></span>
                  {translations.livekitchen}
                </span>
                {announcement.showAnnouncement && announcement.announcementText && (
                  <AnnouncementTicker text={announcement.announcementText} />
                )}
              </div>

              {displayPhone && (
                <div className="nav-top-right">
                  <a href={`tel:${displayPhone}`} className="top-contact-link">
                    <PhoneInTalkIcon />
                    <span>{displayPhone}</span>
                  </a>
                </div>
              )}
            </div>
          </div>
        )}

        {/* --- Row 1: Brand Context, Search & Action Utilities --- */}
        <div className="nav-main">
          {/* Brand & Branch Section */}
          <div className="nav-brand-group">
            <Link to="/" className="nav-brand-link" title={brandDisplayName}>
              <img
                src={brandLogoUrl}
                alt={brandDisplayName}
                className="nav-brand-logo"
              />
            </Link>

            <div className="nav-brand-info">
              <Link to="/" className="nav-brand-name-link">
                <span className="nav-brand-name">{brandDisplayName}</span>
              </Link>
              <div className="nav-brand-selectors">
                <BranchDropdown onBranchChange={setSelectedBranch} />
                <OrderTypeDropdown />
              </div>
            </div>
          </div>

          {/* Quick Food Search with Live Item Autocomplete */}
          <NavSearchBar
            branch={selectedBranch}
            branchId={selectedBranch?._id || selectedBranch?.branchid}
          />

          {/* Action Buttons: Language, QR Scanner, Notifications, Cart & Profile */}
          <div className="nav-actions">
            <LanguageDropdown />

            <button
              type="button"
              className="nav-scanner-btn"
              title={translations.scanqr}
              onClick={() => setIsScanModalOpen(true)}
              aria-label={translations.scanqr}
            >
              <QrCodeScannerIcon fontSize="small" />
            </button>

            {auth.isLoggedIn && <NotificationDropdown />}

            <button
              type="button"
              className="nav-cart-btn"
              title={translations.cart}
              onClick={() => navigate("/cart")}
              aria-label={translations.cart}
            >
              <ShoppingBagOutlinedIcon fontSize="small" />
              {cartCount > 0 && <span className="cart-count-badge">{cartCount}</span>}
            </button>

            <ProfileDropdown auth={auth} onOpenDrawer={() => setMobileMenuOpen(true)} />
          </div>
        </div>

        {/* --- Row 2: Full-Width Module Navigation Bar (Desktop) --- */}
        <nav className="nav-links-bar" aria-label={translations.exploremenu}>
          <div className="nav-links-container">
            {navLinks.map((link) => {
              const isActive = location.pathname === link.path;
              return (
                <Link
                  key={link.label}
                  to={link.path}
                  className={`nav-link-item ${isActive ? "active" : ""}`}
                >
                  {link.icon && <span className="nav-link-icon">{link.icon}</span>}
                  <span>{link.label}</span>
                  {link.badge && (
                    <span className={`nav-badge-pill ${link.badgeVariant ? `is-${link.badgeVariant}` : ""}`}>
                      {link.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </div>
        </nav>
      </header>

      {/* --- Mobile Drawer Navigation (Rendered in Body Portal) --- */}
      {/* QR Scanner & Table Ordering Modal */}
      {isScanModalOpen && (
        <Suspense fallback={null}>
          <QrScannerModal
            isOpen={isScanModalOpen}
            onClose={() => setIsScanModalOpen(false)}
          />
        </Suspense>
      )}

      {typeof document !== "undefined" &&
        createPortal(
          <>
            <div
              className={`mobile-drawer-overlay ${mobileMenuOpen ? "open" : ""}`}
              onClick={() => setMobileMenuOpen(false)}
            />
            <div className={`mobile-drawer ${mobileMenuOpen ? "open" : ""}`}>
              <div className="mobile-drawer-header">
                <div className="nav-brand-group mobile-brand-group">
                  <img
                    src={brandLogoUrl}
                    alt={brandDisplayName}
                    className="nav-brand-logo mobile-logo"
                  />
                  <div className="nav-brand-info">
                    <span className="nav-brand-name">{brandDisplayName}</span>
                  </div>
                </div>
                <button
                  type="button"
                  className="mobile-drawer-close"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label={translations.close}
                >
                  <CloseIcon fontSize="small" />
                </button>
              </div>

              <div className="mobile-drawer-content">
                {/* User Profile Card */}
                {auth.isLoggedIn ? (
                  <Link
                    to="/profile"
                    className="drawer-profile-card clickable"
                    onClick={() => setMobileMenuOpen(false)}
                    title={translations.myaccount}
                  >
                    <div className="drawer-avatar">
                      {auth.customerDetails?.profileurl ? (
                        <img
                          src={auth.customerDetails.profileurl}
                          alt={auth.displayName}
                          className="drawer-avatar-img"
                          onError={(e) => {
                            e.target.style.display = "none";
                          }}
                        />
                      ) : (
                        <PersonOutlinedIcon />
                      )}
                    </div>
                    <div className="drawer-user-meta">
                      <span className="drawer-user-name">{auth.displayName}</span>
                      <span className="drawer-user-phone">{auth.displaySubtitle}</span>
                    </div>
                    <ChevronRightIcon className="drawer-arrow" />
                  </Link>
                ) : (
                  <Link
                    to="/signin"
                    className="drawer-profile-card guest clickable"
                    onClick={() => setMobileMenuOpen(false)}
                    title={translations.signinwithphone}
                  >
                    <div className="drawer-avatar">
                      <PersonOutlinedIcon />
                    </div>
                    <div className="drawer-user-meta">
                      <span className="drawer-user-name">{auth.displayName}</span>
                      <span className="drawer-user-phone">{auth.displaySubtitle}</span>
                    </div>
                    <ChevronRightIcon className="drawer-arrow" />
                  </Link>
                )}

                {/* Main Navigation Links */}
                <div className="drawer-section-label">
                  {translations.exploremenu}
                </div>
                <div className="mobile-nav-links">
                  {navLinks.map((link) => {
                    const isActive = location.pathname === link.path;
                    return (
                      <Link
                        key={link.label}
                        to={link.path}
                        onClick={() => setMobileMenuOpen(false)}
                        className={`mobile-nav-item ${isActive ? "active" : ""}`}
                      >
                        <span className="mobile-nav-link-content">
                          {link.icon}
                          {link.label}
                        </span>
                        {link.badge && (
                          <span className={`nav-badge-pill ${link.badgeVariant ? `is-${link.badgeVariant}` : ""}`}>
                            {link.badge}
                          </span>
                        )}
                      </Link>
                    );
                  })}
                </div>

                {/* Account / Profile Quick Links */}
                {auth.isLoggedIn && (
                  <>
                    <div className="drawer-section-label">
                      {translations.myaccount}
                    </div>
                    <div className="drawer-account-links">
                      <Link
                        to="/orders"
                        className="drawer-account-item"
                        onClick={() => setMobileMenuOpen(false)}
                      >
                        <ReceiptLongOutlinedIcon fontSize="small" />
                        <span>{translations.orders}</span>
                      </Link>

                      <Link
                        to="/reservation"
                        className="drawer-account-item"
                        onClick={() => setMobileMenuOpen(false)}
                      >
                        <TableRestaurantIcon fontSize="small" />
                        <span>{translations.tablereservation}</span>
                      </Link>

                      {membershipEnabled && (
                        <Link
                          to="/membershiphistory"
                          className="drawer-account-item"
                          onClick={() => setMobileMenuOpen(false)}
                        >
                          <CardMembershipIcon fontSize="small" />
                          <span>{translations.mymemberships}</span>
                        </Link>
                      )}

                      {rewardsEnabled && (
                        <Link
                          to="/rewards"
                          className="drawer-account-item"
                          onClick={() => setMobileMenuOpen(false)}
                        >
                          <StarsIcon fontSize="small" />
                          <span>{translations.loyaltyrewards}</span>
                        </Link>
                      )}

                      {(giftCardsEnabled || cashbackEnabled) && (
                        <Link
                          to="/giftcards"
                          className="drawer-account-item"
                          onClick={() => setMobileMenuOpen(false)}
                        >
                          <CardGiftcardIcon fontSize="small" />
                          <span>{giftCardsEnabled ? translations.giftcards : translations.cashback}</span>
                        </Link>
                      )}

                      <Link
                        to="/manage-address"
                        className="drawer-account-item"
                        onClick={() => setMobileMenuOpen(false)}
                      >
                        <LocationOnOutlinedIcon fontSize="small" />
                        <span>{translations.manageaddress}</span>
                      </Link>

                      <Link
                        to="/my-reviews"
                        className="drawer-account-item"
                        onClick={() => setMobileMenuOpen(false)}
                      >
                        <RateReviewOutlinedIcon fontSize="small" />
                        <span>{translations.myreviews}</span>
                      </Link>

                      <Link
                        to="/settings"
                        className="drawer-account-item"
                        onClick={() => setMobileMenuOpen(false)}
                      >
                        <SettingsOutlinedIcon fontSize="small" />
                        <span>{translations.settings}</span>
                      </Link>
                    </div>
                  </>
                )}
              </div>

              <div className="mobile-drawer-footer">
                {auth.isLoggedIn ? (
                  <button
                    type="button"
                    className="drawer-auth-btn logout"
                    onClick={() => {
                      setMobileMenuOpen(false);
                      auth.handleSignOut();
                    }}
                  >
                    <LogoutIcon fontSize="small" />
                    <span>{translations.logout}</span>
                  </button>
                ) : (
                  <Link
                    to="/signin"
                    className="drawer-auth-btn login"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    <LoginIcon fontSize="small" />
                    <span>{translations.signinwithphone}</span>
                  </Link>
                )}

                {displayPhone && (
                  <a
                    href={`tel:${displayPhone}`}
                    className="mobile-helpline-link"
                  >
                    📞 {translations.helpline}: {displayPhone}
                  </a>
                )}
              </div>
            </div>
          </>,
          document.body
        )}
    </>
  );
};

export default Navbar;