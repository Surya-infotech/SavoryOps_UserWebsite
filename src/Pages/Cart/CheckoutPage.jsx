import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import EditLocationAltOutlinedIcon from "@mui/icons-material/EditLocationAltOutlined";
import AddLocationAltOutlinedIcon from "@mui/icons-material/AddLocationAltOutlined";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import CreditCardOutlinedIcon from "@mui/icons-material/CreditCardOutlined";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import DeliveryDiningIcon from "@mui/icons-material/DeliveryDining";
import StorefrontIcon from "@mui/icons-material/Storefront";
import TableRestaurantIcon from "@mui/icons-material/TableRestaurant";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import WorkOutlineOutlinedIcon from "@mui/icons-material/WorkOutlineOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import CircularProgress from "@mui/material/CircularProgress";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import MarkunreadMailboxOutlinedIcon from "@mui/icons-material/MarkunreadMailboxOutlined";
import { Country, State, City } from "country-state-city";
import Dropdown from "../../Components/Dropdown/Dropdown.jsx";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import CouponBox from "../../Components/Common/CouponBox.jsx";
import MembershipPerkBox from "../../Components/Common/MembershipPerkBox.jsx";
import RewardRedeemBox from "../../Components/Common/RewardRedeemBox.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/useSnackbar.js";
import { useWebsiteStatus, getWebsiteSubdomain } from "../Partials/websiteStatusContext.js";
import { formatPriceFromBranch, getActiveBranch } from "../../utils/formatCurrency.js";
import { getCart, clearCart, saveCart } from "../../utils/cartService.js";
import { formatWeightLabel, isWeightedItem } from "../../utils/weightUtils.js";
import {
  getAppliedCoupon,
  saveAppliedCoupon,
  clearAppliedCoupon,
  validateCouponCode,
} from "../../utils/couponService.js";
import {
  clearMembershipSessionState,
  isMembershipOptedOut,
  saveAppliedWebsiteMembership,
  setMembershipOptedOut,
  validateWebsiteMembershipForCart,
} from "../../utils/membershipService.js";
import {
  clearRewardSessionState,
  computeEstimatedEarnPoints,
  fetchWebsiteRewardProgramAndBalance,
  getAppliedWebsiteReward,
  saveAppliedWebsiteReward,
} from "../../utils/rewardService.js";
import GiftCardCheckoutBox from "../../Components/Common/GiftCardCheckoutBox.jsx";
import CashbackWalletCheckoutBox from "../../Components/Common/CashbackWalletCheckoutBox.jsx";
import {
  clearWebsiteGiftCardSession,
  getWebsiteGiftCardSession,
  saveWebsiteGiftCardSession,
} from "../../utils/giftCardService.js";
import {
  clearWebsiteWalletSession,
  getWebsiteWalletSession,
  saveWebsiteWalletSession,
} from "../../utils/cashbackService.js";
import { computeCartBilling } from "../../utils/billingCalculator.js";
import { calculateItemPrice } from "../../utils/priceCalculator.js";
import { clearSelectedTable } from "../../utils/qrTableService.js";
import { loadRazorpayCheckoutScript } from "../../utils/loadRazorpayScript.js";
import HandleUnauthorized from "../../utils/HandleUnauthorized.jsx";
import "../../Scss/Pages/Cart/checkoutpage.scss";

const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const customerTokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

const ADDRESS_TYPES = [
  { id: "home", icon: HomeOutlinedIcon },
  { id: "work", icon: WorkOutlineOutlinedIcon },
  { id: "other", icon: PlaceOutlinedIcon },
];

const formatAddressLine = (addr) => {
  if (!addr) return "";
  const parts = [addr.address, addr.city, addr.state, addr.country].filter(Boolean);
  const line = parts.join(", ");
  return addr.postalcode ? `${line} - ${addr.postalcode}` : line;
};

const getAddressTypeIcon = (type) => {
  const norm = String(type || "").toLowerCase().trim();
  if (norm === "work") return <WorkOutlineOutlinedIcon fontSize="small" />;
  if (norm === "other") return <PlaceOutlinedIcon fontSize="small" />;
  return <HomeOutlinedIcon fontSize="small" />;
};

const GATEWAY_LOGO_PATHS = {
  razorpay:
    "M22.436 0l-11.91 7.773-1.174 4.276 6.625-4.297L11.65 24h4.391l6.395-24zM14.26 10.098L3.389 17.166 1.564 24h9.008l3.688-13.902Z",
  paypal:
    "M15.607 4.653H8.941L6.645 19.251H1.82L4.862 0h7.995c3.754 0 6.375 2.294 6.473 5.513-.648-.478-2.105-.86-3.722-.86m6.57 5.546c0 3.41-3.01 6.853-6.958 6.853h-2.493L11.595 24H6.74l1.845-11.538h3.592c4.208 0 7.346-3.634 7.153-6.949a5.24 5.24 0 0 1 2.848 4.686M9.653 5.546h6.408c.907 0 1.942.222 2.363.541-.195 2.741-2.655 5.483-6.441 5.483H8.714Z",
  stripe:
    "M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z",
};

const GATEWAY_SUBTITLE_KEYS = {
  razorpay: "cardsupinetbanking",
  stripe: "cardswallets",
  paypal: "paypalandcards",
};

const GatewayLogo = ({ id }) => {
  const key = String(id || "").toLowerCase().trim();
  const path = GATEWAY_LOGO_PATHS[key];
  return (
    <div className={`option-icon-wrap provider-logo-badge ${path ? `${key}-logo` : "default-logo"}`} aria-hidden="true">
      {path ? (
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
          <path d={path} />
        </svg>
      ) : (
        <CreditCardOutlinedIcon />
      )}
    </div>
  );
};

const CheckoutPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { translations = {}, isRtl } = useLanguage();
  const { business, couponEnabled: ctxCouponEnabled, membershipEnabled: ctxMembershipEnabled, rewardsEnabled: ctxRewardsEnabled, giftCardsEnabled: ctxGiftCardsEnabled, cashbackEnabled: ctxCashbackEnabled } = useWebsiteStatus();
  const { showSnackbar } = useSnackbar();
  const businessDisplayName = business?.businessname || "";

  const isOrderPlacedRef = useRef(false);

  const [cartItems, setCartItems] = useState(getCart);
  const [appliedCoupon, setAppliedCoupon] = useState(getAppliedCoupon);
  const [branchCouponEnabled, setBranchCouponEnabled] = useState(() =>
    Boolean(typeof window !== "undefined" && window.__couponEnabled)
  );
  const [branchMembershipEnabled, setBranchMembershipEnabled] = useState(() =>
    Boolean(typeof window !== "undefined" && window.__membershipEnabled)
  );
  const [branchRewardsEnabled, setBranchRewardsEnabled] = useState(() =>
    Boolean(typeof window !== "undefined" && window.__rewardsEnabled)
  );
  const [branchGiftCardsEnabled, setBranchGiftCardsEnabled] = useState(() =>
    Boolean(typeof window !== "undefined" && window.__giftCardsEnabled)
  );
  const [branchCashbackEnabled, setBranchCashbackEnabled] = useState(() =>
    Boolean(typeof window !== "undefined" && window.__cashbackEnabled)
  );
  const couponEnabled = Boolean(ctxCouponEnabled || branchCouponEnabled);
  const membershipEnabled = Boolean(ctxMembershipEnabled || branchMembershipEnabled);
  const rewardsEnabled = Boolean(ctxRewardsEnabled || branchRewardsEnabled);
  const giftCardsEnabled = Boolean(ctxGiftCardsEnabled || branchGiftCardsEnabled);
  const cashbackEnabled = Boolean(ctxCashbackEnabled || branchCashbackEnabled);
  const [appliedGiftCards, setAppliedGiftCards] = useState(getWebsiteGiftCardSession);
  const [walletAmountUsed, setWalletAmountUsed] = useState(getWebsiteWalletSession);
  const [membershipState, setMembershipState] = useState(null);
  const [membershipRemoved, setMembershipRemoved] = useState(isMembershipOptedOut);
  const [rewardInfo, setRewardInfo] = useState(null);
  const [appliedReward, setAppliedReward] = useState(getAppliedWebsiteReward);
  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);
  const [selectedOrderType, setSelectedOrderType] = useState(() => {
    return localStorage.getItem("selectedOrderType") || "Delivery";
  });
  const [selectedTableNo, setSelectedTableNo] = useState(() => {
    return localStorage.getItem("selectedTableNo");
  });
  const [posPayload, setPosPayload] = useState(() => {
    return typeof window !== "undefined" ? window.__branchSetting : null;
  });

  // Checkout Specific States
  const [addresses, setAddresses] = useState([]);
  const [selectedAddress, setSelectedAddress] = useState(null);
  const [loadingAddresses, setLoadingAddresses] = useState(false);
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState("Online");
  const [activeGateways, setActiveGateways] = useState([]);
  const [loadingGateways, setLoadingGateways] = useState(false);
  const [selectedProvider, setSelectedProvider] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Add Address Modal States (Parity with ManageAddressPage)
  const [isAddAddressModalOpen, setIsAddAddressModalOpen] = useState(false);
  const [addressType, setAddressType] = useState("home");
  const [streetAddress, setStreetAddress] = useState("");
  const [countryCode, setCountryCode] = useState("");
  const [countryName, setCountryName] = useState("");
  const [stateCode, setStateCode] = useState("");
  const [stateName, setStateName] = useState("");
  const [cityName, setCityName] = useState("");
  const [pincode, setPincode] = useState("");
  const [isSavingAddress, setIsSavingAddress] = useState(false);

  // Form Validation Errors
  const [addressError, setAddressError] = useState("");
  const [countryError, setCountryError] = useState("");
  const [stateError, setStateError] = useState("");
  const [cityError, setCityError] = useState("");
  const [pincodeError, setPincodeError] = useState("");

  // Country, State, City lists
  const countries = useMemo(() => {
    return Country.getAllCountries().map((c) => ({
      name: c.name,
      isoCode: c.isoCode,
    }));
  }, []);

  const states = useMemo(() => {
    if (!countryCode) return [];
    return State.getStatesOfCountry(countryCode).map((s) => ({
      name: s.name,
      isoCode: s.isoCode,
    }));
  }, [countryCode]);

  const cities = useMemo(() => {
    if (!countryCode || !stateCode) return [];
    return City.getCitiesOfState(countryCode, stateCode).map((c) => ({
      name: c.name,
    }));
  }, [countryCode, stateCode]);

  // Normalize order type
  const orderTypeStr = typeof selectedOrderType === "object"
    ? String(selectedOrderType?.ordertypename || selectedOrderType?.name || "").trim()
    : String(selectedOrderType || "").trim();
  const normalizedOrderType = orderTypeStr.toLowerCase().replace(/[\s_-]+/g, "");
  const isDelivery = normalizedOrderType === "delivery";
  const isPickup = normalizedOrderType === "pickup";
  const isDineIn = normalizedOrderType.includes("dine");
  const resolvedOrderTypeName = isDelivery
    ? "Delivery"
    : isPickup
      ? "Pickup"
      : isDineIn
        ? "Dine-in"
        : (orderTypeStr || "Pickup");

  // Sync Branch, Order Type, Branch Setting, and Cart
  useEffect(() => {
    const handleCartUpdated = (e) => {
      const items = e?.detail || getCart();
      setCartItems(items);
      if (isOrderPlacedRef.current) return;
      if (!items || items.length === 0) {
        navigate("/cart", { replace: true });
      }
    };

    const handleBranchChange = (e) => {
      if (e?.detail) setSelectedBranch(e.detail);
      else setSelectedBranch(getActiveBranch());
    };

    const handleOrderTypeChange = (e) => {
      const ot = e?.detail?.orderType;
      if (ot) setSelectedOrderType(ot);
      if (!e?.detail?.isQrScan) {
        setSelectedTableNo(null);
        clearSelectedTable();
      }
    };

    const handleBranchSettingChange = (e) => {
      if (e?.detail) setPosPayload(e.detail);
    };

    const handleBranchSettingsLoaded = (e) => {
      if (e?.detail) {
        if (e.detail.branchSetting) setPosPayload(e.detail.branchSetting);
        if (e.detail.couponEnabled !== undefined) {
          setBranchCouponEnabled(Boolean(e.detail.couponEnabled || e.detail.modules?.coupon));
        }
        if (e.detail.rewardsEnabled !== undefined || e.detail.modules?.rewards !== undefined) {
          setBranchRewardsEnabled(Boolean(e.detail.rewardsEnabled || e.detail.modules?.rewards));
        }
        if (e.detail.membershipEnabled !== undefined || e.detail.modules?.membership !== undefined) {
          setBranchMembershipEnabled(Boolean(e.detail.membershipEnabled || e.detail.modules?.membership));
        }
        if (e.detail.giftCardsEnabled !== undefined || e.detail.modules?.giftcards !== undefined) {
          setBranchGiftCardsEnabled(
            e.detail.giftCardsEnabled !== undefined
              ? Boolean(e.detail.giftCardsEnabled)
              : Boolean(e.detail.modules?.giftcards)
          );
        }
        if (e.detail.cashbackEnabled !== undefined || e.detail.modules?.cashback !== undefined) {
          setBranchCashbackEnabled(Boolean(e.detail.cashbackEnabled || e.detail.modules?.cashback));
        }
      }
    };

    const handleCouponUpdated = () => {
      setAppliedCoupon(getAppliedCoupon());
    };

    const handleStorage = (e) => {
      if (e.key === "selectedOrderType" && e.newValue) {
        setSelectedOrderType(e.newValue);
        setSelectedTableNo(null);
        clearSelectedTable();
      }
      if (e.key === "selectedTableNo") {
        setSelectedTableNo(e.newValue || null);
      }
    };

    const handleTableChange = (e) => {
      const tableVal = e?.detail?.tableNo || e?.detail?.tableno || e?.detail;
      if (tableVal) {
        setSelectedTableNo(String(tableVal));
      } else {
        setSelectedTableNo(localStorage.getItem("selectedTableNo") || null);
      }
    };

    const handleRewardUpdated = () => {
      setAppliedReward(getAppliedWebsiteReward());
    };
    const handleGiftCardSessionUpdated = () => {
      setAppliedGiftCards(getWebsiteGiftCardSession());
    };
    const handleWalletUpdated = () => {
      setWalletAmountUsed(getWebsiteWalletSession());
    };

    window.addEventListener("cartUpdated", handleCartUpdated);
    window.addEventListener("couponUpdated", handleCouponUpdated);
    window.addEventListener("rewardUpdated", handleRewardUpdated);
    window.addEventListener("giftCardSessionUpdated", handleGiftCardSessionUpdated);
    window.addEventListener("cashbackWalletUpdated", handleWalletUpdated);
    window.addEventListener("branchChange", handleBranchChange);
    window.addEventListener("orderTypeChange", handleOrderTypeChange);
    window.addEventListener("branchSettingChange", handleBranchSettingChange);
    window.addEventListener("branchSettingsLoaded", handleBranchSettingsLoaded);
    window.addEventListener("tableChange", handleTableChange);
    window.addEventListener("storage", handleStorage);

    window.dispatchEvent(new CustomEvent("requestBranch"));
    window.dispatchEvent(new CustomEvent("requestBranchSetting"));

    return () => {
      window.removeEventListener("cartUpdated", handleCartUpdated);
      window.removeEventListener("couponUpdated", handleCouponUpdated);
      window.removeEventListener("rewardUpdated", handleRewardUpdated);
      window.removeEventListener("giftCardSessionUpdated", handleGiftCardSessionUpdated);
      window.removeEventListener("cashbackWalletUpdated", handleWalletUpdated);
      window.removeEventListener("branchChange", handleBranchChange);
      window.removeEventListener("orderTypeChange", handleOrderTypeChange);
      window.removeEventListener("branchSettingChange", handleBranchSettingChange);
      window.removeEventListener("branchSettingsLoaded", handleBranchSettingsLoaded);
      window.removeEventListener("tableChange", handleTableChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, [navigate]);

  // If cart is empty, redirect back to cart (unless an order was just placed)
  useEffect(() => {
    if (isOrderPlacedRef.current) return;
    if (!cartItems || cartItems.length === 0) {
      navigate("/cart", { replace: true });
    }
  }, [cartItems, navigate]);

  // Dynamically recalculate cart item prices when order type or branch tax settings change
  useEffect(() => {
    if (!posPayload) return;
    let hasPriceChange = false;
    const updated = cartItems.map((item) => {
      const trueRawPrice = Number(item.rawPrice ?? item.price ?? 0);
      const trueTaxes = Array.isArray(item.taxes) ? item.taxes : [];
      const itemToCalc = {
        ...item,
        price: trueRawPrice,
        rawPrice: trueRawPrice,
        taxes: trueTaxes,
      };
      const newPrice = calculateItemPrice(itemToCalc, posPayload, selectedOrderType);
      if (item.price !== newPrice) {
        hasPriceChange = true;
        return {
          ...item,
          price: newPrice,
          rawPrice: trueRawPrice,
          taxes: trueTaxes,
        };
      }
      return item;
    });

    if (hasPriceChange) {
      let cancelled = false;
      Promise.resolve().then(() => {
        if (cancelled) return;
        setCartItems(updated);
        saveCart(updated);
      });
      return () => {
        cancelled = true;
      };
    }
  }, [posPayload, selectedOrderType, cartItems]);

  // Adjust default payment method per order type (UserApp rule)
  const [prevIsDelivery, setPrevIsDelivery] = useState(isDelivery);
  if (prevIsDelivery !== isDelivery) {
    setPrevIsDelivery(isDelivery);
    if (isDelivery) {
      setSelectedPaymentMethod("Online");
    }
  }

  // Fetch Delivery Addresses when order type is delivery
  const fetchAddresses = useCallback(async (selectAddressId = null) => {
    if (!isDelivery) return;
    const customerId = localStorage.getItem(customerIdName);
    const token = localStorage.getItem(customerTokenName);

    if (!customerId || !token) return;

    setLoadingAddresses(true);
    try {
      const response = await fetch(
        `${adminPanelBackendPath}/Website/Profile/GetManageAddress/${customerId}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "x-user": "customer",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const data = await response.json().catch(() => null);
      if (HandleUnauthorized(data, null, navigate)) {
        setLoadingAddresses(false);
        return;
      }

      if (response.ok) {
        const list = Array.isArray(data) ? data : [];
        setAddresses(list);
        if (list.length > 0) {
          if (selectAddressId) {
            const matched = list.find((a) => (a._id || a.addressid) === selectAddressId);
            if (matched) {
              setSelectedAddress(matched);
              return;
            }
          }
          setSelectedAddress((prev) => {
            if (prev) {
              const matched = list.find((a) => (a._id || a.addressid) === (prev._id || prev.addressid));
              return matched || list[0];
            }
            return list[0];
          });
        }
      } else {
        setAddresses([]);
      }
    } catch (err) {
      console.error("Error fetching addresses:", err);
      setAddresses([]);
    } finally {
      setLoadingAddresses(false);
    }
  }, [isDelivery, navigate]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) fetchAddresses();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchAddresses]);

  // Dynamic document title
  useEffect(() => {
    document.title = businessDisplayName
      ? `${translations.checkout} | ${businessDisplayName}`
      : translations.checkout;
  }, [translations, businessDisplayName]);

  // Billing Calculations
  const isUpdatingExistingOrder = Boolean(localStorage.getItem("currentOrderNo"));
  const activeCheckoutCoupon = isUpdatingExistingOrder || isDineIn ? null : appliedCoupon;
  const activeCheckoutMembership =
    !membershipEnabled || isUpdatingExistingOrder || isDineIn || !cartItems.length || membershipRemoved ? null : membershipState;
  const activeCheckoutReward =
    !rewardsEnabled || isUpdatingExistingOrder || isDineIn || !cartItems.length ? null : appliedReward;
  const effectiveAppliedGiftCards = isUpdatingExistingOrder || isDineIn ? [] : appliedGiftCards;
  const effectiveWalletAmountUsed = isUpdatingExistingOrder || isDineIn ? 0 : walletAmountUsed;
  const billingSummary = useMemo(() => {
    return computeCartBilling(cartItems, posPayload, selectedOrderType, activeCheckoutCoupon, activeCheckoutMembership, activeCheckoutReward);
  }, [cartItems, posPayload, selectedOrderType, activeCheckoutCoupon, activeCheckoutMembership, activeCheckoutReward]);

  const checkoutGiftCardPaid = Math.min(
    Number(billingSummary?.grandTotal || 0),
    Math.round(
      ((effectiveAppliedGiftCards || []).reduce((acc, c) => acc + Math.max(0, Number(c.amount || 0)), 0) + Number.EPSILON) * 100
    ) / 100
  );
  const checkoutWalletPaid = Math.min(
    Math.max(0, Number(billingSummary?.grandTotal || 0) - checkoutGiftCardPaid),
    Math.max(0, Math.round((Number(effectiveWalletAmountUsed || 0) + Number.EPSILON) * 100) / 100)
  );
  const checkoutRemainingDue = Math.max(
    0,
    Math.round((Number(billingSummary?.grandTotal || 0) - checkoutGiftCardPaid - checkoutWalletPaid + Number.EPSILON) * 100) / 100
  );

  const checkoutBranchId =
    selectedBranch?.branchid ||
    selectedBranch?._id ||
    localStorage.getItem("selectedBranchid") ||
    localStorage.getItem("selectedBranchId");

  useEffect(() => {
    if (!appliedReward) return;
    if (!rewardsEnabled || isUpdatingExistingOrder || !cartItems.length || Number(billingSummary?.subtotal || 0) <= 0) {
      clearRewardSessionState();
      return;
    }
    if (
      appliedReward.branchId &&
      checkoutBranchId &&
      String(appliedReward.branchId) !== String(checkoutBranchId)
    ) {
      clearRewardSessionState();
    }
  }, [appliedReward, rewardsEnabled, isUpdatingExistingOrder, cartItems, billingSummary?.subtotal, checkoutBranchId]);
  const checkoutCustomerId = localStorage.getItem(customerIdName) || null;
  const checkoutSubdomain = getWebsiteSubdomain();

  useEffect(() => {
    if (!membershipEnabled || isUpdatingExistingOrder || isDineIn || !cartItems.length || !checkoutBranchId || !checkoutSubdomain) {
      return;
    }
    let cancelled = false;
    const orderTypeLabel =
      typeof selectedOrderType === "object" && selectedOrderType !== null
        ? selectedOrderType.ordertypename || selectedOrderType.name || ""
        : selectedOrderType || "";
    validateWebsiteMembershipForCart({
      branchId: checkoutBranchId,
      customerId: checkoutCustomerId,
      orderType: orderTypeLabel,
      subtotalprice: billingSummary.subtotal,
      items: cartItems.map((it) => ({
        itemid: Number(it.itemid ?? it.itemId ?? it.id),
        itemname: it.itemname || it.name || "",
        price: Number(it.price) || 0,
        qty: Number(it.quantity) || 1,
      })),
      subdomain: checkoutSubdomain,
    })
      .then((res) => {
        if (cancelled) return;
        setMembershipState(res);
        if (res?.valid && res?.membership) {
          saveAppliedWebsiteMembership(res);
        }
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [
    membershipEnabled,
    isUpdatingExistingOrder,
    isDineIn,
    cartItems,
    checkoutBranchId,
    checkoutCustomerId,
    selectedOrderType,
    billingSummary.subtotal,
    checkoutSubdomain,
  ]);

  useEffect(() => {
    if (!rewardsEnabled || isUpdatingExistingOrder || isDineIn || !cartItems.length || !checkoutBranchId || !checkoutSubdomain) {
      return;
    }
    let cancelled = false;
    fetchWebsiteRewardProgramAndBalance({
      subdomain: checkoutSubdomain,
      branchId: checkoutBranchId,
      customerId: checkoutCustomerId,
    })
      .then((res) => {
        if (!cancelled) setRewardInfo(res);
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [rewardsEnabled, isUpdatingExistingOrder, isDineIn, cartItems.length, checkoutBranchId, checkoutSubdomain, checkoutCustomerId]);

  const estimatedEarnPoints = useMemo(() => {
    if (!rewardsEnabled || !rewardInfo?.eligible || !rewardInfo?.program || isUpdatingExistingOrder) return 0;
    return computeEstimatedEarnPoints({
      program: rewardInfo.program,
      subtotal: billingSummary.subtotal,
      netSubtotal: billingSummary.netSubtotal,
      grandTotal: billingSummary.grandTotal,
    });
  }, [rewardsEnabled, rewardInfo, isUpdatingExistingOrder, billingSummary.subtotal, billingSummary.netSubtotal, billingSummary.grandTotal]);

  useEffect(() => {
    if (!checkoutBranchId) return undefined;
    let cancelled = false;
    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingGateways(true);
      try {
        const res = await fetch(`${adminPanelBackendPath}/Website/Setting/GetActivePaymentGateways/${checkoutBranchId}`, {
          method: "GET",
          headers: { "Content-Type": "application/json", "x-user": "admin" },
        });
        const d = await res.json();
        if (cancelled) return;
        const list = res.ok && Array.isArray(d?.gateways) ? d.gateways : [];
        setActiveGateways(list);
        setSelectedProvider((prev) => {
          if (prev && list.some((g) => g.id === prev)) return prev;
          return list[0]?.id || "";
        });
        if (list.length === 0 && !isDelivery) {
          setSelectedPaymentMethod("Cash");
        }
      } catch {
        if (!cancelled) setActiveGateways([]);
      } finally {
        if (!cancelled) setLoadingGateways(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [checkoutBranchId, isDelivery]);

  const completeWebsiteOrderCleanup = useCallback((data, isUpdateOrder = false) => {
    isOrderPlacedRef.current = true;
    clearCart();
    clearAppliedCoupon();
    clearMembershipSessionState();
    clearRewardSessionState();
    clearWebsiteGiftCardSession();
    clearWebsiteWalletSession();
    clearSelectedTable();
    setSelectedTableNo(null);

    const currentOrderId = localStorage.getItem("currentOrderId");
    if (isUpdateOrder) {
      localStorage.removeItem("currentOrderNo");
      localStorage.removeItem("currentOrderId");
      localStorage.removeItem("orderType");
    }

    showSnackbar(
      isUpdateOrder ? translations.orderupdatedsuccessfully : translations.orderplacedsuccessfully,
      "success",
      4000
    );

    const targetOrderId =
      (isUpdateOrder ? currentOrderId : null) ||
      data?.customerOrder?._id ||
      data?.order?._id ||
      data?.orderId ||
      data?._id;
    navigate(targetOrderId ? `/orderdetails/${targetOrderId}` : "/orders");
  }, [navigate, showSnackbar, translations.orderplacedsuccessfully, translations.orderupdatedsuccessfully]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const paymentStatus = params.get("payment_status");
    const txn = params.get("txn");
    const sessionId = params.get("session_id");
    const tokenParam = params.get("token");

    if (!paymentStatus) return;

    if (paymentStatus === "cancel") {
      showSnackbar(translations.paymentcancelled, "warning", 4000);
      navigate("/checkout", { replace: true });
      return;
    }

    if (paymentStatus === "success" && (txn || sessionId || tokenParam) && checkoutBranchId) {
      let cancelled = false;
      const token = localStorage.getItem(customerTokenName);
      (async () => {
        await Promise.resolve();
        if (cancelled) return;
        setIsSubmitting(true);
        try {
          const r = await fetch(`${adminPanelBackendPath}/Website/Order/VerifyPaymentAndComplete`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-user": "admin",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              branchid: checkoutBranchId,
              transactionRef: txn || "",
              sessionId: sessionId || "",
              token: tokenParam || "",
            }),
          });
          const d = await r.json().catch(() => ({}));
          if (cancelled) return;
          if (r.ok) {
            completeWebsiteOrderCleanup(d, false);
          } else {
            showSnackbar(d?.message || translations.paymentfailed, "error", 5000);
            navigate("/checkout", { replace: true });
          }
        } catch {
          if (!cancelled) {
            showSnackbar(translations.paymentfailed, "error", 5000);
            navigate("/checkout", { replace: true });
          }
        } finally {
          if (!cancelled) setIsSubmitting(false);
        }
      })();

      return () => {
        cancelled = true;
      };
    }
  }, [
    location.search,
    checkoutBranchId,
    navigate,
    showSnackbar,
    completeWebsiteOrderCleanup,
    translations.paymentcancelled,
    translations.paymentfailed,
  ]);

  useEffect(() => {
    if (!appliedCoupon?.couponcode || isUpdatingExistingOrder || isDineIn || !cartItems.length || !checkoutBranchId) {
      return;
    }
    if (billingSummary.subtotal > 0 && billingSummary.remainingAfterMembership <= 0) {
      clearAppliedCoupon();
      showSnackbar(
        translations.couponremovedzerototal,
        "info",
        3500
      );
      return;
    }
    let cancelled = false;
    validateCouponCode({
      branchId: checkoutBranchId,
      customerId: checkoutCustomerId,
      couponCode: appliedCoupon.couponcode,
      orderType: resolvedOrderTypeName,
      subtotalprice: billingSummary.subtotal,
      subdomain: checkoutSubdomain,
      translations,
    })
      .then((res) => {
        if (cancelled) return;
        if (!res.valid) {
          clearAppliedCoupon();
          showSnackbar(res.message || translations.couponremoved, "warning", 3500);
        }
      })
      .catch(() => { });

    return () => {
      cancelled = true;
    };
  }, [
    appliedCoupon?.couponcode,
    isUpdatingExistingOrder,
    isDineIn,
    cartItems.length,
    checkoutBranchId,
    checkoutCustomerId,
    resolvedOrderTypeName,
    billingSummary.subtotal,
    billingSummary.remainingAfterMembership,
    checkoutSubdomain,
    showSnackbar,
    translations,
  ]);

  const totalQuantity = useMemo(() => {
    return cartItems.reduce(
      (sum, item) => sum + (isWeightedItem(item) ? 1 : Number(item.quantity) || 1),
      0
    );
  }, [cartItems]);

  // Open modal for Adding new address (reset all fields & errors)
  const handleOpenAddAddressModal = () => {
    setAddressType("home");
    setStreetAddress("");
    setCountryCode("");
    setCountryName("");
    setStateCode("");
    setStateName("");
    setCityName("");
    setPincode("");

    setAddressError("");
    setCountryError("");
    setStateError("");
    setCityError("");
    setPincodeError("");

    setIsAddAddressModalOpen(true);
  };

  const handleCloseAddAddressModal = () => {
    if (isSavingAddress) return;
    setIsAddAddressModalOpen(false);
  };

  // Country Change Handler in Form
  const handleCountryChange = (isoCode) => {
    setCountryCode(isoCode);
    const found = countries.find((c) => c.isoCode === isoCode);
    setCountryName(found ? found.name : "");
    setStateCode("");
    setStateName("");
    setCityName("");
    if (countryError) setCountryError("");
  };

  // State Change Handler in Form
  const handleStateChange = (isoCode) => {
    setStateCode(isoCode);
    const found = states.find((s) => s.isoCode === isoCode);
    setStateName(found ? found.name : "");
    setCityName("");
    if (stateError) setStateError("");
  };

  // City Change Handler in Form
  const handleCityChange = (val) => {
    setCityName(val);
    if (cityError) setCityError("");
  };

  // Save / Update Address Submission
  const handleSaveNewAddress = async (e) => {
    e.preventDefault();

    let isValid = true;

    if (!streetAddress.trim()) {
      setAddressError(translations.addressrequired);
      isValid = false;
    } else {
      setAddressError("");
    }

    if (!countryName) {
      setCountryError(translations.countryrequired);
      isValid = false;
    } else {
      setCountryError("");
    }

    if (!stateName) {
      setStateError(translations.staterequired);
      isValid = false;
    } else {
      setStateError("");
    }

    if (!cityName) {
      setCityError(translations.cityrequired);
      isValid = false;
    } else {
      setCityError("");
    }

    if (!pincode.trim()) {
      setPincodeError(translations.pincoderequired);
      isValid = false;
    } else if (pincode.trim().length < 3) {
      setPincodeError(translations.pincodeinvalid);
      isValid = false;
    } else {
      setPincodeError("");
    }

    if (!isValid) return;

    const customerId = localStorage.getItem(customerIdName);
    const token = localStorage.getItem(customerTokenName);
    if (!customerId || !token) {
      showSnackbar(translations.pleasesignintoorder, "error");
      return;
    }

    setIsSavingAddress(true);
    const payload = {
      address: streetAddress.trim(),
      addresstype: addressType,
      country: countryName,
      state: stateName,
      city: cityName,
      postalcode: pincode.trim(),
    };

    try {
      const response = await fetch(
        `${adminPanelBackendPath}/Website/Profile/AddManageAddress/${customerId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user": "customer",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(payload),
        }
      );

      const resData = await response.json().catch(() => ({}));
      if (HandleUnauthorized(resData, null, navigate)) {
        setIsSavingAddress(false);
        return;
      }

      if (response.ok) {
        showSnackbar(translations.addressaddedsuccess, "success");
        setIsAddAddressModalOpen(false);
        const newId = resData?.data?._id || resData?._id || resData?.addressid;
        await fetchAddresses(newId);
      } else {
        showSnackbar(resData.message || translations.failedtosaveaddress, "error");
      }
    } catch (err) {
      console.error("Error saving address:", err);
      showSnackbar(translations.failedtosaveaddress, "error");
    } finally {
      setIsSavingAddress(false);
    }
  };

  // Handle Add Order
  const handlePlaceOrder = async () => {
    if (isSubmitting) return;

    if (!selectedPaymentMethod) {
      showSnackbar(translations.selectpaymentmethod, "error");
      return;
    }

    if (isDelivery && !selectedAddress) {
      showSnackbar(translations.selectdeliveryaddress, "error");
      return;
    }

    if (!cartItems.length) {
      showSnackbar(translations.emptycartmessage, "error");
      navigate("/cart");
      return;
    }

    const customerId = localStorage.getItem(customerIdName);
    const token = localStorage.getItem(customerTokenName);

    if (!customerId || !token) {
      showSnackbar(translations.pleasesignintoorder, "error");
      navigate("/signin", { state: { from: "/checkout" } });
      return;
    }

    const branchId = selectedBranch?.branchid;
    if (!branchId) {
      showSnackbar(translations.branchinformationnotfound, "error");
      return;
    }

    setIsSubmitting(true);

    try {
      // Build order items matching SavoryOps_UserApp structure
      const processedItems = cartItems.map((item) => {
        const isWeighted = isWeightedItem(item);
        const itemQuantity = Number(item.quantity || 1);
        const itemPrice = Number(item.price || 0);
        const itemRawPrice = Number(item.rawPrice !== undefined ? item.rawPrice : itemPrice);

        const selectedAddons = (item.addons || [])
          .filter((a) => a && a.selected !== false)
          .map((addon) => {
            const rawAddonId = addon.addonid != null ? addon.addonid : (addon.id != null ? addon.id : addon._id);
            const addonPrice = Number(addon.price || addon.addonprice || 0);
            return {
              addonid: rawAddonId != null && !isNaN(Number(rawAddonId)) ? Number(rawAddonId) : rawAddonId,
              id: rawAddonId,
              addonname: addon.addonname || addon.name,
              name: addon.addonname || addon.name,
              addonprice: addonPrice,
              price: addonPrice,
              selected: true,
            };
          });

        const addonMultiplier = isWeighted ? 1 : itemQuantity;
        const itemAddonsTotal = selectedAddons.reduce((sum, a) => sum + a.price * addonMultiplier, 0);
        const itemAmount = Number((itemPrice * itemQuantity + itemAddonsTotal).toFixed(2));
        const resolvedItemId = item.itemid != null ? item.itemid : (item.itemId || item.id || item._id);

        const isDealItem = Boolean(item.isDeal || item.dealsbundlesid);
        const dealIdNum = item.dealsbundlesid != null && !isNaN(Number(item.dealsbundlesid)) ? Number(item.dealsbundlesid) : null;
        const finalItemId = isDealItem && dealIdNum
          ? dealIdNum
          : (resolvedItemId != null && !isNaN(Number(resolvedItemId)) ? Number(resolvedItemId) : resolvedItemId);

        const mappedBundleItems = Array.isArray(item.bundleItems) && item.bundleItems.length > 0
          ? item.bundleItems.map((bi) => ({
            itemid: bi.itemid != null && !isNaN(Number(bi.itemid)) ? Number(bi.itemid) : undefined,
            itemname: bi.itemname || bi.name || "",
            quantity: bi.quantity ?? bi.qty ?? 1,
            qty: bi.quantity ?? bi.qty ?? 1,
            isunlimited: Boolean(bi.isunlimited),
          }))
          : (Array.isArray(item.items)
            ? item.items.map((bi) => ({
              itemid: bi.itemid != null && !isNaN(Number(bi.itemid)) ? Number(bi.itemid) : undefined,
              itemname: bi.itemname || bi.name || "",
              quantity: bi.quantity ?? bi.qty ?? 1,
              qty: bi.quantity ?? bi.qty ?? 1,
              isunlimited: Boolean(bi.isunlimited),
            }))
            : []);

        return {
          ...item,
          cartItemId: item.cartItemId,
          itemid: finalItemId,
          itemId: finalItemId,
          id: finalItemId,
          name: item.name || item.itemname,
          itemname: item.name || item.itemname,
          quantity: itemQuantity,
          qty: itemQuantity,
          price: itemPrice,
          rawPrice: itemRawPrice,
          amount: itemAmount,
          addons: selectedAddons,
          taxes: item.taxes || [],
          appliedTaxes: item.appliedTaxes || item.taxes || [],
          itemtype: item.itemtype || (item.isVeg ? "Veg" : "Non-Veg"),
          specialInstructions: item.specialInstructions || "",
          isDeal: isDealItem,
          dealsbundlesid: dealIdNum,
          bundletype: item.bundletype || (isDealItem ? "Combo" : null),
          bundleItems: mappedBundleItems,
        };
      });

      const orderData = {
        items: processedItems,
        subtotal: billingSummary.subtotal,
        subtotalprice: billingSummary.subtotal,
        discountAmount: billingSummary.discountAmount || 0,
        coupon: billingSummary.coupon || null,
        ...(billingSummary.coupon?.couponcode
          ? {
            couponcode: billingSummary.coupon.couponcode,
            couponCode: billingSummary.coupon.couponcode,
          }
          : {}),
        membershipDiscountAmount: billingSummary.membershipDiscountAmount || 0,
        ...(activeCheckoutMembership?.valid && activeCheckoutMembership?.membership
          ? {
            memberCode: activeCheckoutMembership.membership.memberCode,
            membershipId: activeCheckoutMembership.membership.membershipid,
          }
          : {}),
        removeMembership: Boolean(membershipRemoved),
        loyaltyPointsDiscount: billingSummary.loyaltyPointsDiscount || 0,
        pointsToRedeem: !billingSummary.loyaltyBlocked && activeCheckoutReward ? Number(activeCheckoutReward.pointsToRedeem || 0) : 0,
        giftCards: (effectiveAppliedGiftCards || [])
          .filter((c) => Number(c.amount || 0) > 0)
          .map((c) => ({
            giftCardId: c.giftCardId,
            code: c.code,
            qrToken: c.qrToken,
            pin: c.pin,
            amount: Number(c.amount || 0),
          })),
        walletAmount: checkoutWalletPaid > 0 ? Number(checkoutWalletPaid) : 0,
        channel: "website",
        beforeTaxCharges: billingSummary.beforeTaxCharges,
        taxes: billingSummary.taxRows,
        branchTaxes: billingSummary.taxRows.filter((t) => t.taxLevel === "branch"),
        orderTypeTaxes: billingSummary.taxRows.filter((t) => t.taxLevel === "ordertype"),
        itemTaxes: billingSummary.taxRows.filter((t) => t.taxLevel === "item"),
        totalExclusiveTax: billingSummary.totalExclusiveTax,
        totaltax: billingSummary.totalExclusiveTax,
        afterTaxCharges: billingSummary.afterTaxCharges,
        additionalCharges: billingSummary.additionalCharges,
        specialDayCharges: billingSummary.specialDayCharges,
        additional_charges: billingSummary.additionalCharges,
        special_charges: billingSummary.specialDayCharges,
        specialdaycharges: billingSummary.specialDayCharges,
        roundoff: billingSummary.roundoff,
        roundoffAmount: billingSummary.roundoff?.roundedAmount ?? 0,
        grandTotal: billingSummary.grandTotal,
        totalprice: billingSummary.grandTotal,
        currency: selectedBranch?.currency || selectedBranch?.currencysymbol || "$",
        currencySymbol: selectedBranch?.currencysymbol || "$",
        ordertype: resolvedOrderTypeName,
        tableid: localStorage.getItem("selectedTableId") || undefined,
        tableno: localStorage.getItem("selectedTableNo") || undefined,
        paymentmethod: selectedPaymentMethod,
        taxApplicationMode: posPayload?.taxApplicationMode || "apply_all",
        inclusiveTaxIncreasesPrice: Boolean(posPayload?.inclusiveTaxIncreasesPrice),
        itemTaxOverridesBranch: Boolean(posPayload?.itemTaxOverridesBranch),
        itemTaxOverridesOrderType: Boolean(posPayload?.itemTaxOverridesOrderType),
        orderTypeTaxOverridesBranch: Boolean(posPayload?.orderTypeTaxOverridesBranch),
      };

      if (isDelivery && selectedAddress) {
        const locationId = selectedAddress.addressid || selectedAddress._id || selectedAddress.locationid;
        orderData.locationid = locationId;
        const fullAddr = formatAddressLine(selectedAddress);
        orderData.deliveryAddress = fullAddr;
        orderData.address = fullAddr;
      }

      const currentOrderNo = localStorage.getItem("currentOrderNo");
      const isUpdate = Boolean(currentOrderNo);

      if (!isUpdate && selectedPaymentMethod === "Online" && Number(checkoutRemainingDue || 0) > 0) {
        if (!activeGateways.length) {
          showSnackbar(translations.onlinepaymentunavailable, "error", 4000);
          setIsSubmitting(false);
          return;
        }
        if (!selectedProvider) {
          showSnackbar(translations.selectpaymentprovider, "error", 4000);
          setIsSubmitting(false);
          return;
        }

        const returnBase = `${window.location.origin}/checkout`;
        const sessionRes = await fetch(
          `${adminPanelBackendPath}/Website/Order/CreatePaymentSession/${customerId}/${branchId}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-user": "admin",
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              ...orderData,
              provider: selectedProvider,
              successUrl: returnBase,
              cancelUrl: returnBase,
              idempotencyKey: `web_${customerId}_${branchId}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
            }),
          }
        );

        const sessionData = await sessionRes.json().catch(() => ({}));
        if (HandleUnauthorized(sessionData, null, navigate)) {
          setIsSubmitting(false);
          return;
        }
        if (!sessionRes.ok) {
          showSnackbar(sessionData?.message || translations.paymentfailed, "error", 4000);
          setIsSubmitting(false);
          return;
        }

        if (sessionData.alreadyPaid && sessionData.targetEntityId) {
          completeWebsiteOrderCleanup(sessionData, false);
          return;
        }

        const { transactionRef, session } = sessionData;
        if (selectedProvider === "stripe" && session?.checkoutUrl) {
          window.location.href = session.checkoutUrl;
          return;
        }
        if (selectedProvider === "paypal" && session?.approvalUrl) {
          window.location.href = session.approvalUrl;
          return;
        }
        if (selectedProvider === "razorpay" && session?.providerOrderId) {
          const loaded = await loadRazorpayCheckoutScript();
          if (!loaded) {
            showSnackbar(translations.paymentfailed, "error", 4000);
            setIsSubmitting(false);
            return;
          }

          const options = {
            key: session.publicKey,
            order_id: session.providerOrderId,
            currency: session.currency,
            name: businessDisplayName || selectedBranch?.businessname || translations.businessname,
            description: `${translations.orders} (${transactionRef})`,
            handler: async (rzpResponse) => {
              try {
                setIsSubmitting(true);
                const verifyRes = await fetch(`${adminPanelBackendPath}/Website/Order/VerifyPaymentAndComplete`, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json",
                    "x-user": "admin",
                    Authorization: `Bearer ${token}`,
                  },
                  body: JSON.stringify({
                    branchid: branchId,
                    transactionRef,
                    verificationPayload: rzpResponse,
                  }),
                });
                const verifyData = await verifyRes.json().catch(() => ({}));
                if (verifyRes.ok) {
                  completeWebsiteOrderCleanup(verifyData, false);
                } else {
                  showSnackbar(verifyData?.message || translations.paymentfailed, "error", 5000);
                  setIsSubmitting(false);
                }
              } catch {
                showSnackbar(translations.paymentfailed, "error", 5000);
                setIsSubmitting(false);
              }
            },
            modal: {
              ondismiss: () => {
                setIsSubmitting(false);
                showSnackbar(translations.paymentcancelled, "warning", 3500);
              },
            },
            theme: { color: "#028802" },
          };

          const rzpInstance = new window.Razorpay(options);
          rzpInstance.on("payment.failed", (failRes) => {
            setIsSubmitting(false);
            showSnackbar(failRes?.error?.description || translations.paymentfailed, "error", 5000);
          });
          rzpInstance.open();
          return;
        }

        showSnackbar(translations.paymentfailed, "error", 4000);
        setIsSubmitting(false);
        return;
      }

      const orderUrl = isUpdate
        ? `${adminPanelBackendPath}/Website/Order/UpdateOrder/${customerId}/${branchId}/${currentOrderNo}`
        : `${adminPanelBackendPath}/Website/Order/AddOrder/${customerId}/${branchId}`;

      const response = await fetch(
        orderUrl,
        {
          method: isUpdate ? "PUT" : "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user": "admin",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify(orderData),
        }
      );

      const data = await response.json().catch(() => ({}));
      if (HandleUnauthorized(data, null, navigate)) {
        setIsSubmitting(false);
        return;
      }

      if (response.ok) {
        completeWebsiteOrderCleanup(data, isUpdate);
      } else {
        const errorMsg = data?.message || (isUpdate ? translations.failedtoadditemstoorder : translations.failedtoprocessorder);
        showSnackbar(errorMsg, "error", 4000);
      }
    } catch (err) {
      console.error("Order submission error:", err);
      showSnackbar(translations.unexpectedordererror, "error", 4000);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className={`checkout-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
      {/* Site-wide Unified Breadcrumbs - Exact design and position as ManageAddress */}
      <Breadcrumbs
        items={[
          { label: translations.home, path: "/" },
          { label: translations.cart, path: "/cart" },
          { label: translations.checkout },
        ]}
      />

      <div className="checkout-container">
        {/* Page Header */}
        <div className="checkout-header-row">
          <div className="checkout-title-group">
            <h1 className="checkout-page-title">{translations.checkout}</h1>
            <div className={`checkout-ordertype-pill ${isDelivery ? "delivery" : isDineIn ? "dine-in" : "pickup"}`}>
              {isDelivery ? (
                <DeliveryDiningIcon fontSize="small" />
              ) : isDineIn ? (
                <TableRestaurantIcon fontSize="small" />
              ) : (
                <StorefrontIcon fontSize="small" />
              )}
              <span>{resolvedOrderTypeName}</span>
            </div>
            {isDineIn && selectedTableNo && (
              <div className="checkout-ordertype-pill table-badge-pill">
                <TableRestaurantIcon fontSize="small" />
                <span>
                  {/^(table|tbl)[\s:#\-_]*/i.test(String(selectedTableNo).trim())
                    ? selectedTableNo
                    : `${translations.tablelabel} ${selectedTableNo}`}
                </span>
              </div>
            )}
          </div>
          <button type="button" className="back-to-cart-btn" onClick={() => navigate("/cart")}>
            <ArrowBackIcon fontSize="small" />
            <span>{translations.backtocart}</span>
          </button>
        </div>

        {/* Checkout Main Grid */}
        <div className="checkout-layout-grid">
          {/* Left Column: Delivery Address & Payment Method */}
          <div className="checkout-main-content">
            {/* 1. Delivery Address Card (Shown ONLY when order type is Delivery) */}
            {isDelivery && (
              <div className="checkout-card delivery-address-card">
                <div className="checkout-card-header">
                  <div className="card-header-left">
                    <LocationOnOutlinedIcon className="section-header-icon" />
                    <h3 className="section-title">
                      {translations.deliveryaddress}
                    </h3>
                  </div>
                  {addresses.length > 0 && (
                    <button
                      type="button"
                      className="card-header-action-btn"
                      onClick={() => setIsAddressModalOpen(true)}
                    >
                      <EditLocationAltOutlinedIcon fontSize="small" />
                      <span>{translations.changeaddress}</span>
                    </button>
                  )}
                </div>

                <div className="delivery-address-body">
                  {loadingAddresses ? (
                    <div className="address-loading-wrap">
                      <CircularProgress size={24} color="inherit" />
                      <span>{translations.loadingaddresses}</span>
                    </div>
                  ) : selectedAddress ? (
                    <div
                      className="selected-address-card"
                      onClick={() => setIsAddressModalOpen(true)}
                    >
                      <div className="address-type-badge">
                        {getAddressTypeIcon(selectedAddress.addresstype)}
                        <span>{selectedAddress.addresstype || translations.home}</span>
                      </div>
                      <p className="selected-address-text">
                        {formatAddressLine(selectedAddress)}
                      </p>
                    </div>
                  ) : (
                    <div className="no-address-state">
                      <p className="no-address-hint">
                        {translations.noaddressesfororder}
                      </p>
                      <button
                        type="button"
                        className="select-add-address-btn"
                        onClick={handleOpenAddAddressModal}
                      >
                        <AddLocationAltOutlinedIcon fontSize="small" />
                        <span>{translations.addnewaddress}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* 2. Payment Method Card */}
            <div className="checkout-card payment-method-card">
              <div className="checkout-card-header">
                <div className="card-header-left">
                  <AccountBalanceWalletOutlinedIcon className="section-header-icon" />
                  <h3 className="section-title">
                    {translations.paymentmethod}
                  </h3>
                </div>
              </div>

              {loadingGateways && isDelivery ? (
                <div className="provider-loading-row">
                  <CircularProgress size={18} color="inherit" />
                  <span>{translations.processingpayment}</span>
                </div>
              ) : isDelivery && activeGateways.length === 0 ? (
                <div className="provider-unavailable-note">
                  {translations.onlinepaymentunavailable}
                </div>
              ) : (
                <>
                  <div
                    className={`payment-options-grid ${(!isDelivery ? 1 : 0) + activeGateways.length === 4 ? "grid-two-col" : ""
                      }`.trim()}
                  >
                    {/* Cash Option (Shown for Pickup & Dine-in) */}
                    {!isDelivery && (
                      <button
                        type="button"
                        className={`payment-option-pill ${selectedPaymentMethod === "Cash" ? "active" : ""}`}
                        onClick={() => setSelectedPaymentMethod("Cash")}
                      >
                        <div className="option-icon-wrap">
                          <PaymentsOutlinedIcon />
                        </div>
                        <div className="option-info">
                          <span className="option-title">{translations.cash}</span>
                          <span className="option-subtitle">{translations.payatcounter}</span>
                        </div>
                        {selectedPaymentMethod === "Cash" && (
                          <CheckCircleIcon className="option-check-icon" />
                        )}
                      </button>
                    )}

                    {/* Active Online Payment Gateways */}
                    {activeGateways.map((gw) => {
                      const gwKey = String(gw.id || "").toLowerCase().trim();
                      const isSelectedGw =
                        selectedPaymentMethod === "Online" && selectedProvider === gw.id;
                      const subtitleKey =
                        GATEWAY_SUBTITLE_KEYS[gwKey] || "creditdebitcardnetbanking";
                      return (
                        <button
                          key={gw.id}
                          type="button"
                          className={`payment-option-pill gateway-option-pill ${isSelectedGw ? "active" : ""
                            }`}
                          onClick={() => {
                            setSelectedPaymentMethod("Online");
                            setSelectedProvider(gw.id);
                          }}
                        >
                          <GatewayLogo id={gw.id} />
                          <div className="option-info">
                            <span className="option-title">{translations[gwKey] || gw.name}</span>
                            <span className="option-subtitle">{translations[subtitleKey]}</span>
                          </div>
                          {isSelectedGw && (
                            <CheckCircleIcon className="option-check-icon" />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  {loadingGateways && !isDelivery && (
                    <div className="provider-loading-row is-spaced">
                      <CircularProgress size={16} color="inherit" />
                      <span>{translations.processingpayment}</span>
                    </div>
                  )}
                </>
              )}
            </div>

            {/* 3. Items Preview Card */}
            <div className="checkout-card order-items-card">
              <div className="checkout-card-header">
                <div className="card-header-left">
                  <RestaurantMenuIcon className="section-header-icon" />
                  <h3 className="section-title">
                    {translations.orderitems} ({totalQuantity})
                  </h3>
                </div>
                <Link to="/cart" className="card-header-action-btn">
                  <span>{translations.editcart}</span>
                </Link>
              </div>

              <div className="checkout-items-list">
                {cartItems.map((item, idx) => {
                  const isWeighted = isWeightedItem(item);
                  const qty = Number(item.quantity) || 1;
                  const addonsSum = (item.addons || [])
                    .filter((a) => a && a.selected !== false)
                    .reduce((s, a) => s + Number(a.price || 0), 0);
                  const itemTotal = Number(item.price || 0) * qty + addonsSum * (isWeighted ? 1 : qty);
                  return (
                    <div key={item.cartItemId || idx} className="checkout-item-row">
                      <div className="checkout-item-main">
                        <span className="checkout-item-qty">
                          {isWeighted ? formatWeightLabel(qty, item.weightUnit) : `${qty}x`}
                        </span>
                        <div className="checkout-item-names">
                          <div className="checkout-item-title-row">
                            <span className="checkout-item-title">{item.name}</span>
                            {item.isDeal && (
                              <span
                                className={`tag-badge deal-ribbon-badge checkout-item-deal-badge ${String(item.bundletype || "combo").toLowerCase()}`}
                              >
                                {item.bundletype
                                  ? (translations[String(item.bundletype).toLowerCase()] || item.bundletype)
                                  : translations.combo}
                              </span>
                            )}
                          </div>
                          {item.isDeal && Array.isArray(item.bundleItems) && item.bundleItems.length > 0 && (
                            <span className="checkout-item-bundle-desc">
                              🍽️ {item.bundleItems.map((bi) => `${bi.isunlimited ? "∞" : `${bi.quantity ?? bi.qty ?? 1}x`} ${bi.itemname}`).join(", ")}
                            </span>
                          )}
                          {(item.addons || []).filter(a => a && a.selected !== false).length > 0 && (
                            <span className="checkout-item-addons">
                              + {(item.addons || []).filter(a => a && a.selected !== false).map(a => a.addonname || a.name).join(", ")}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="checkout-item-price">
                        {formatPriceFromBranch(itemTotal, selectedBranch)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right Column: Bill Details & Add Order Button */}
          <div className="checkout-sidebar">
            <div className="cart-bill-summary-card checkout-bill-card">
              <div className="bill-header">
                <ReceiptLongOutlinedIcon className="bill-icon" />
                <h3>{translations.billdetails}</h3>
              </div>

              {!isUpdatingExistingOrder && !isDineIn && (
                <>
                  <MembershipPerkBox
                    membershipEnabled={membershipEnabled}
                    membershipState={membershipState}
                    membershipDiscountAmount={billingSummary.membershipDiscountAmount}
                    subtotal={billingSummary.subtotal}
                    optedOut={membershipRemoved}
                    appliedCoupon={appliedCoupon}
                    selectedBranch={selectedBranch}
                    showUpsell={false}
                    onRemove={() => {
                      setMembershipRemoved(true);
                      setMembershipOptedOut(true);
                    }}
                    onReapply={() => {
                      setMembershipRemoved(false);
                      setMembershipOptedOut(false);
                    }}
                  />
                  <CouponBox
                    branchId={checkoutBranchId}
                    customerId={checkoutCustomerId}
                    selectedBranch={selectedBranch}
                    orderType={resolvedOrderTypeName}
                    subtotal={billingSummary.subtotal}
                    remainingSubtotal={billingSummary.remainingAfterMembership}
                    blockedByMembership={billingSummary.couponBlockedByMembership}
                    subdomain={checkoutSubdomain}
                    couponEnabled={couponEnabled}
                    appliedCoupon={appliedCoupon}
                    discountAmount={billingSummary.discountAmount}
                    onApplyCoupon={saveAppliedCoupon}
                    onRemoveCoupon={clearAppliedCoupon}
                    disabled={isSubmitting}
                    showSnackbar={showSnackbar}
                  />
                  <RewardRedeemBox
                    rewardsEnabled={rewardsEnabled}
                    rewardInfo={rewardInfo}
                    appliedReward={appliedReward}
                    estimatedEarnPoints={estimatedEarnPoints}
                    loyaltyBlocked={billingSummary.loyaltyBlocked}
                    loyaltyBlockedByMembership={billingSummary.loyaltyBlockedByMembership}
                    selectedBranch={selectedBranch}
                    branchId={checkoutBranchId}
                    customerId={checkoutCustomerId}
                    orderType={resolvedOrderTypeName}
                    subtotal={billingSummary.subtotal}
                    remainingAfterCouponAndMember={billingSummary.remainingAfterCouponAndMember}
                    hasCoupon={billingSummary.discountAmount > 0}
                    hasMembership={Boolean(activeCheckoutMembership?.valid && activeCheckoutMembership?.membership)}
                    items={cartItems}
                    subdomain={checkoutSubdomain}
                    onApplyReward={(res) => saveAppliedWebsiteReward({ ...res, branchId: checkoutBranchId, subdomain: checkoutSubdomain })}
                    onRemoveReward={clearRewardSessionState}
                    disabled={isSubmitting}
                    showSnackbar={showSnackbar}
                  />
                  <GiftCardCheckoutBox
                    giftCardsEnabled={giftCardsEnabled}
                    subdomain={checkoutSubdomain}
                    businessId={business?.businessid || selectedBranch?.businessid || null}
                    branchId={checkoutBranchId}
                    selectedBranch={selectedBranch}
                    grandTotal={billingSummary.grandTotal}
                    appliedGiftCards={appliedGiftCards}
                    onUpdateGiftCards={saveWebsiteGiftCardSession}
                    disabled={isSubmitting}
                    showSnackbar={showSnackbar}
                  />
                  <CashbackWalletCheckoutBox
                    cashbackEnabled={cashbackEnabled}
                    subdomain={checkoutSubdomain}
                    branchId={checkoutBranchId}
                    selectedBranch={selectedBranch}
                    dueAfterGiftCard={Math.max(0, Number(billingSummary.grandTotal || 0) - checkoutGiftCardPaid)}
                    walletAmountUsed={walletAmountUsed}
                    onUpdateWallet={saveWebsiteWalletSession}
                    disabled={isSubmitting}
                  />
                </>
              )}

              <div className="bill-rows-container">
                {/* Sub Total */}
                <div className="bill-row">
                  <span className="bill-row-label">{translations.subtotal}</span>
                  <span className="bill-row-value">
                    {formatPriceFromBranch(billingSummary.subtotal, selectedBranch)}
                  </span>
                </div>

                {/* Membership Discount */}
                {billingSummary.membershipDiscountAmount > 0 && (() => {
                  const memObj = billingSummary.membership || {};
                  const allowSave = Number(memObj.allowanceSavings || 0);
                  const planSave = Number(memObj.orderDiscount ?? memObj.discountamount ?? 0);
                  return (
                    <>
                      <div className="bill-row bill-discount-row">
                        <span className="bill-row-label">
                          <span>{translations.membership}</span>
                          {memObj.memberCode && <span>({memObj.memberCode})</span>}
                        </span>
                        <span className="bill-row-value">
                          - {formatPriceFromBranch(billingSummary.membershipDiscountAmount, selectedBranch)}
                        </span>
                      </div>
                      {isUpdatingExistingOrder && allowSave > 0 && planSave > 0 && (
                        <div className="bill-row bill-subnote-row">
                          <span className="bill-row-label">
                            {translations.freeitems} {formatPriceFromBranch(allowSave, selectedBranch)} · {translations.plan} {formatPriceFromBranch(planSave, selectedBranch)}
                          </span>
                        </div>
                      )}
                      {billingSummary.discountAmount > 0 && (
                        <div className="bill-row bill-after-membership-row">
                          <span className="bill-row-label">
                            {translations.aftermembership}
                          </span>
                          <span className="bill-row-value">
                            {formatPriceFromBranch(billingSummary.remainingAfterMembership, selectedBranch)}
                          </span>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Coupon Discount */}
                {billingSummary.discountAmount > 0 && (() => {
                  const cp = billingSummary.coupon;
                  const cpLabel = cp?.couponcode
                    ? String(cp.discounttype || "").toLowerCase() === "percentage" && Number(cp.discountvalue) > 0
                      ? ` (${cp.couponcode} · ${cp.discountvalue}%)`
                      : ` (${cp.couponcode})`
                    : "";
                  return (
                    <div className="bill-row bill-discount-row">
                      <span className="bill-row-label">
                        {translations.discount}
                        {cpLabel}
                      </span>
                      <span className="bill-row-value">
                        - {formatPriceFromBranch(billingSummary.discountAmount, selectedBranch)}
                      </span>
                    </div>
                  );
                })()}

                {billingSummary.loyaltyPointsDiscount > 0 && (
                  <div className="bill-row bill-discount-row bill-loyalty-discount-row">
                    <span className="bill-row-label">
                      {translations.loyaltypointsdiscount}
                      {billingSummary.loyalty?.pointsRedeemed > 0
                        ? ` (${billingSummary.loyalty.pointsRedeemed} ${translations.loyaltypointsabbr})`
                        : ""}
                    </span>
                    <span className="bill-row-value">
                      - {formatPriceFromBranch(billingSummary.loyaltyPointsDiscount, selectedBranch)}
                    </span>
                  </div>
                )}

                {(billingSummary.membershipDiscountAmount > 0 || billingSummary.discountAmount > 0 || billingSummary.loyaltyPointsDiscount > 0) && (
                  <div className="bill-row bill-net-subtotal-row">
                    <span className="bill-row-label">{translations.netsubtotal}</span>
                    <span className="bill-row-value">
                      {formatPriceFromBranch(billingSummary.netSubtotal, selectedBranch)}
                    </span>
                  </div>
                )}

                {/* Before Tax Charges */}
                {billingSummary.beforeTaxCharges.map((charge, idx) => {
                  const name = charge.name || charge.chargename || charge.eventname;
                  const val = charge.val ?? charge.chargevalue ?? charge.value;
                  const isPct = String(charge.chargetype || charge.chargeType || charge.type || "").toLowerCase().trim() === "percentage";
                  const hasVal = val != null && val !== "";
                  return (
                    <div className="bill-row bill-charge-row" key={charge.id || `btc-${idx}`}>
                      <span className="bill-row-label">
                        {name}{isPct && hasVal ? ` (${val}%)` : ""}
                      </span>
                      <span className="bill-row-value">
                        {formatPriceFromBranch(charge.amount, selectedBranch)}
                      </span>
                    </div>
                  );
                })}

                {/* Exclusive Taxes */}
                {billingSummary.taxRows.map((tax, idx) => {
                  const isPct = String(tax.taxtype || tax.taxType || tax.type || "").toLowerCase().trim() === "percentage";
                  const taxRate = tax.price ?? tax.rate ?? 0;
                  const taxAmount = typeof tax.amount === "number"
                    ? tax.amount
                    : (typeof tax.calculatedAmount === "number"
                      ? tax.calculatedAmount
                      : (isPct
                        ? billingSummary.subtotal * (parseFloat(taxRate) / 100)
                        : parseFloat(taxRate)));
                  const hasRate = taxRate != null && taxRate !== "" && Number(taxRate) > 0;
                  return (
                    <div className="bill-row bill-tax-row" key={tax.taxid || tax._id || tax.taxname || `tax-${idx}`}>
                      <span className="bill-row-label bill-tax-label">
                        <AddIcon className="tax-plus-icon" />
                        <span>{tax.taxname}{isPct && hasRate ? ` (${taxRate}%)` : ""}</span>
                      </span>
                      <span className="bill-row-value">
                        {formatPriceFromBranch(taxAmount, selectedBranch)}
                      </span>
                    </div>
                  );
                })}

                {/* Total Tax Summary Line */}
                {billingSummary.taxRows.length > 1 && (
                  <div className="bill-row bill-total-tax-row">
                    <span className="bill-row-label bill-total-tax-label">
                      {translations.totaltax}
                    </span>
                    <span className="bill-row-value bill-total-tax-value">
                      {formatPriceFromBranch(billingSummary.totalExclusiveTax, selectedBranch)}
                    </span>
                  </div>
                )}

                {/* After Tax Charges */}
                {billingSummary.afterTaxCharges.map((charge, idx) => {
                  const name = charge.name || charge.chargename || charge.eventname;
                  const val = charge.val ?? charge.chargevalue ?? charge.value;
                  const isPct = String(charge.chargetype || charge.chargeType || charge.type || "").toLowerCase().trim() === "percentage";
                  const hasVal = val != null && val !== "";
                  return (
                    <div className="bill-row bill-charge-row" key={charge.id || `atc-${idx}`}>
                      <span className="bill-row-label">
                        {name}{isPct && hasVal ? ` (${val}%)` : ""}
                      </span>
                      <span className="bill-row-value">
                        {formatPriceFromBranch(charge.amount, selectedBranch)}
                      </span>
                    </div>
                  );
                })}

                {/* Round Off Line */}
                {Boolean(billingSummary.roundoff && (billingSummary.roundoff.status === true || billingSummary.roundoff.status === "true")) && (
                  <div className="bill-row bill-roundoff-row">
                    <span className="bill-row-label">
                      {translations.roundoff}
                    </span>
                    <span className="bill-row-value">
                      {(billingSummary.roundoff.roundedAmount ?? 0) > 0
                        ? `+${formatPriceFromBranch(billingSummary.roundoff.roundedAmount, selectedBranch)}`
                        : (billingSummary.roundoff.roundedAmount ?? 0) < 0
                          ? `-${formatPriceFromBranch(Math.abs(billingSummary.roundoff.roundedAmount), selectedBranch)}`
                          : formatPriceFromBranch(0, selectedBranch)}
                    </span>
                  </div>
                )}
              </div>

              <div className="bill-divider" />

              <div className="bill-grand-total-row">
                <span className="grand-total-label">{translations.grandtotal}</span>
                <span className="grand-total-value">
                  {formatPriceFromBranch(billingSummary.grandTotal, selectedBranch)}
                </span>
              </div>
              {(checkoutGiftCardPaid > 0 || checkoutWalletPaid > 0) && (
                <div className="bill-split-tender-summary">
                  {checkoutGiftCardPaid > 0 && (
                    <div className="bill-split-row">
                      <span>{translations.giftcardpaid}</span>
                      <span>-{formatPriceFromBranch(checkoutGiftCardPaid, selectedBranch)}</span>
                    </div>
                  )}
                  {checkoutWalletPaid > 0 && (
                    <div className="bill-split-row">
                      <span>{translations.walletpaid}</span>
                      <span>-{formatPriceFromBranch(checkoutWalletPaid, selectedBranch)}</span>
                    </div>
                  )}
                  <div className="bill-split-row is-remaining">
                    <span>{translations.posremainingtopay}</span>
                    <span>{formatPriceFromBranch(checkoutRemainingDue, selectedBranch)}</span>
                  </div>
                </div>
              )}

              {/* Add Order Button */}
              <button
                type="button"
                className="cart-checkout-btn add-order-btn"
                onClick={handlePlaceOrder}
                disabled={isSubmitting || (isDelivery && !selectedAddress) || !selectedPaymentMethod}
              >
                {isSubmitting ? (
                  <CircularProgress size={22} color="inherit" />
                ) : (
                  <>
                    <span>{localStorage.getItem("currentOrderNo") ? `${translations.additemstoorder} #${localStorage.getItem("currentOrderNo")}` : (translations.addorder)}</span>
                    <ArrowForwardIcon fontSize="small" />
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* --- Select Delivery Address Modal (Sheet) --- */}
      {isAddressModalOpen && (
        <div
          className="dish-modal-overlay"
          onClick={() => setIsAddressModalOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="addon-modal-card address-sheet-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="addon-modal-header">
              <div className="addon-header-main">
                <h3 className="addon-modal-item-title">
                  {translations.selectaddress}
                </h3>
              </div>
              <button
                type="button"
                className="addon-modal-close-btn"
                onClick={() => setIsAddressModalOpen(false)}
              >
                <CloseIcon fontSize="small" />
              </button>
            </div>

            <div className="address-modal-list">
              {addresses.length === 0 ? (
                <div className="empty-address-modal-state">
                  <p>{translations.noaddressesfororder}</p>
                  <button
                    type="button"
                    className="modal-add-addr-btn"
                    onClick={() => {
                      setIsAddressModalOpen(false);
                      handleOpenAddAddressModal();
                    }}
                  >
                    <AddIcon fontSize="small" />
                    <span>{translations.addnewaddress}</span>
                  </button>
                </div>
              ) : (
                addresses.map((item) => {
                  const locationId = item._id || item.addressid;
                  const isSelected =
                    selectedAddress &&
                    (selectedAddress._id || selectedAddress.addressid) === locationId;

                  return (
                    <div
                      key={String(locationId)}
                      className={`address-modal-card ${isSelected ? "is-selected" : ""}`}
                      onClick={() => {
                        setSelectedAddress(item);
                        setIsAddressModalOpen(false);
                      }}
                    >
                      <div className="address-modal-left">
                        <div className="address-modal-type">
                          {getAddressTypeIcon(item.addresstype)}
                          <span>{item.addresstype || translations.home}</span>
                        </div>
                        <p className="address-modal-full-text">
                          {formatAddressLine(item)}
                        </p>
                      </div>
                      {isSelected && (
                        <CheckCircleIcon className="address-modal-check-icon" />
                      )}
                    </div>
                  );
                })
              )}
            </div>

            <div className="address-modal-footer">
              <button
                type="button"
                className="modal-add-addr-btn secondary"
                onClick={() => {
                  setIsAddressModalOpen(false);
                  handleOpenAddAddressModal();
                }}
              >
                <AddIcon fontSize="small" />
                <span>{translations.addnewaddress}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* --- ADD NEW ADDRESS MODAL --- */}
      {isAddAddressModalOpen && (
        <div className="checkout-address-modal-overlay" onClick={handleCloseAddAddressModal}>
          <div
            className="checkout-address-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkout-address-modal-title"
          >
            {/* Modal Header */}
            <div className="checkout-address-modal-header">
              <h2 id="checkout-address-modal-title" className="checkout-address-modal-title">
                {translations.addaddress || translations.addnewaddress}
              </h2>
              <button
                type="button"
                className="checkout-address-modal-close-btn"
                onClick={handleCloseAddAddressModal}
                disabled={isSavingAddress}
                aria-label={translations.close}
              >
                <CloseIcon />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveNewAddress} className="checkout-address-modal-form" noValidate autoComplete="off">
              {/* Address Type Chips */}
              <div className="checkout-address-form-group span-full">
                <label className="checkout-address-form-label">
                  {translations.addresstype}
                </label>
                <div className="checkout-address-type-selector">
                  {ADDRESS_TYPES.map((typeObj) => {
                    const isSelected = addressType === typeObj.id;
                    const IconComp = typeObj.icon;
                    return (
                      <button
                        key={typeObj.id}
                        type="button"
                        className={`checkout-type-select-btn ${isSelected ? "selected" : ""}`}
                        onClick={() => setAddressType(typeObj.id)}
                      >
                        <IconComp fontSize="small" />
                        <span>{translations[typeObj.id]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Street Address */}
              <div className="checkout-address-form-group span-full">
                <label className="checkout-address-form-label" htmlFor="checkout-address-street">
                  {translations.address} <span className="req">*</span>
                </label>
                <div className={`checkout-address-textarea-wrap ${addressError ? "has-error" : ""}`}>
                  <HomeOutlinedIcon className="field-icon textarea-icon" />
                  <textarea
                    id="checkout-address-street"
                    name="modal_addr_street"
                    rows={2}
                    className="textarea-input"
                    placeholder={translations.streetaddressplaceholder}
                    autoComplete="off"
                    value={streetAddress}
                    onChange={(e) => {
                      setStreetAddress(e.target.value);
                      if (addressError) setAddressError("");
                    }}
                  />
                </div>
                {addressError && <span className="field-error-msg">{addressError}</span>}
              </div>

              {/* Country Dropdown */}
              <div className="checkout-address-form-group">
                <Dropdown
                  id="checkout-address-country-dropdown"
                  label={translations.country}
                  required={true}
                  options={countries}
                  labelKey="name"
                  valueKey="isoCode"
                  selectedValue={countryCode}
                  onValueChange={handleCountryChange}
                  placeholder={translations.countryselect}
                  showSearch={true}
                />
                {countryError && <span className="field-error-msg">{countryError}</span>}
              </div>

              {/* State Dropdown */}
              <div className="checkout-address-form-group">
                <Dropdown
                  id="checkout-address-state-dropdown"
                  label={translations.state}
                  required={true}
                  options={states}
                  labelKey="name"
                  valueKey="isoCode"
                  selectedValue={stateCode}
                  onValueChange={handleStateChange}
                  placeholder={
                    countryCode ? (translations.stateselect) : (translations.selectcountryfirst)
                  }
                  disabled={!countryCode || states.length === 0}
                  showSearch={true}
                />
                {stateError && <span className="field-error-msg">{stateError}</span>}
              </div>

              {/* City Dropdown */}
              <div className="checkout-address-form-group">
                <Dropdown
                  id="checkout-address-city-dropdown"
                  label={translations.city}
                  required={true}
                  options={cities}
                  labelKey="name"
                  valueKey="name"
                  selectedValue={cityName}
                  onValueChange={handleCityChange}
                  placeholder={
                    stateCode ? (translations.cityselect) : (translations.selectstatefirst)
                  }
                  disabled={!stateCode || cities.length === 0}
                  showSearch={true}
                />
                {cityError && <span className="field-error-msg">{cityError}</span>}
              </div>

              {/* Postal Code / Pincode */}
              <div className="checkout-address-form-group">
                <label className="checkout-address-form-label" htmlFor="checkout-address-postalcode">
                  {translations.postalcode} <span className="req">*</span>
                </label>
                <div className={`checkout-address-input-wrap ${pincodeError ? "has-error" : ""}`}>
                  <MarkunreadMailboxOutlinedIcon className="field-icon" />
                  <input
                    id="checkout-address-postalcode"
                    name="address_postal_code_field"
                    type="text"
                    className="text-input"
                    placeholder={translations.enterpostalcode}
                    autoComplete="off"
                    value={pincode}
                    onChange={(e) => {
                      setPincode(e.target.value);
                      if (pincodeError) setPincodeError("");
                    }}
                  />
                </div>
                {pincodeError && <span className="field-error-msg">{pincodeError}</span>}
              </div>

              {/* Modal Footer Buttons */}
              <div className="checkout-address-modal-footer">
                <button
                  type="button"
                  className="checkout-address-modal-cancel-btn"
                  onClick={handleCloseAddAddressModal}
                  disabled={isSavingAddress}
                >
                  {translations.cancel}
                </button>
                <button
                  type="submit"
                  className="checkout-address-modal-save-btn"
                  disabled={isSavingAddress}
                >
                  {isSavingAddress ? (
                    <>
                      <CircularProgress size={18} color="inherit" />
                      <span>{translations.saving}</span>
                    </>
                  ) : (
                    <span>{translations.saveaddress}</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default CheckoutPage;