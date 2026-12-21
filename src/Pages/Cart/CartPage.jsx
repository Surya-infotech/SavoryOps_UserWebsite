import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate } from "react-router-dom";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import CircularProgress from "@mui/material/CircularProgress";
import DeleteOutlineOutlinedIcon from "@mui/icons-material/DeleteOutlineOutlined";
import RemoveIcon from "@mui/icons-material/Remove";
import AddIcon from "@mui/icons-material/Add";
import EditNoteIcon from "@mui/icons-material/EditNote";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutlineOutlined";
import ScaleOutlinedIcon from "@mui/icons-material/ScaleOutlined";
import CloseIcon from "@mui/icons-material/Close";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import TableRestaurantIcon from "@mui/icons-material/TableRestaurant";
import DeliveryDiningIcon from "@mui/icons-material/DeliveryDining";
import TakeoutDiningIcon from "@mui/icons-material/TakeoutDining";
import AutoAwesomeIcon from "@mui/icons-material/AutoAwesome";
import { isDineInOrderType } from "../Orders/orderHelpers.js";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import CouponBox from "../../Components/Common/CouponBox.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/useSnackbar.js";
import { useWebsiteStatus, getWebsiteSubdomain } from "../Partials/websiteStatusContext.js";
import { formatPriceFromBranch, getActiveBranch } from "../../utils/formatCurrency.js";
import { evaluateBranchOperatingHours } from "../../utils/operatingHoursHelper.js";
import {
  getCart,
  addItemToCart,
  saveCart,
  clearCart,
  updateCartItemQuantity,
  removeCartItem,
  updateCartItemInstructions,
  updateCartItemAddons,
} from "../../utils/cartService.js";
import {
  getAppliedCoupon,
  saveAppliedCoupon,
  clearAppliedCoupon,
  validateCouponCode,
} from "../../utils/couponService.js";
import MembershipPerkBox from "../../Components/Common/MembershipPerkBox.jsx";
import RewardRedeemBox from "../../Components/Common/RewardRedeemBox.jsx";
import { WeightSelector } from "../../Components/Common/WeightSelector.jsx";
import {
  formatWeightLabel,
  getDefaultWeightForUnit,
  getMinimumWeightForUnit,
  isWeightedItem,
  normalizeWeightUnit,
  roundWeightQuantity,
} from "../../utils/weightUtils.js";
import {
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
import { calculateItemPrice } from "../../utils/priceCalculator.js";
import { computeCartBilling } from "../../utils/billingCalculator.js";
import { clearSelectedTable } from "../../utils/qrTableService.js";
import HandleUnauthorized from "../../utils/HandleUnauthorized.jsx";
import "../../Scss/Pages/Cart/cartpage.scss";

const customerTokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;
const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;

/**
 * Standard Veg/Non-Veg FSSAI-compliant diet badge
 */
const DietIndicator = ({ isVeg, className = "" }) => {
  const { translations = {} } = useLanguage();
  return (
    <span
      className={`dish-diet-badge ${isVeg ? "veg" : "non-veg"} ${className}`}
      title={isVeg ? translations.veg : translations.nonveg}
      aria-label={isVeg ? translations.veg : translations.nonveg}
    >
      <span className="diet-box">
        <span className="diet-dot" />
      </span>
    </span>
  );
};

/**
 * Determine Diet Info (Veg / Non-Veg) for Cart Items based on item details
 */
const getDietInfo = (item) => {
  if (!item) return { hasDiet: false, isVeg: false };
  if (item.isVeg !== undefined && item.isVeg !== null) {
    return { hasDiet: true, isVeg: Boolean(item.isVeg) };
  }
  const type = (item.itemtype || item.itemType || "").trim().toLowerCase();
  if (type) {
    const isNonVeg = type.includes("non") || type.includes("egg");
    const isVeg = !isNonVeg && (type.includes("veg") || type === "vegan");
    return { hasDiet: isVeg || isNonVeg, isVeg };
  }
  return { hasDiet: false, isVeg: false };
};

const getOrderTypeIcon = (orderType) => {
  const norm = String(orderType || "").toLowerCase().replace(/[-\s_]/g, "");
  if (norm.includes("dine")) return <TableRestaurantIcon fontSize="small" />;
  if (norm.includes("pickup") || norm.includes("takeaway")) return <TakeoutDiningIcon fontSize="small" />;
  if (norm.includes("delivery")) return <DeliveryDiningIcon fontSize="small" />;
  return <TableRestaurantIcon fontSize="small" />;
};

const CartPage = () => {
  const navigate = useNavigate();
  const { translations = {}, isRtl } = useLanguage();
  const { business, couponEnabled: ctxCouponEnabled, membershipEnabled: ctxMembershipEnabled, rewardsEnabled: ctxRewardsEnabled, giftCardsEnabled: ctxGiftCardsEnabled, cashbackEnabled: ctxCashbackEnabled, aiAssistantEnabled: ctxAiAssistantEnabled } = useWebsiteStatus();
  const { showSnackbar } = useSnackbar();
  const businessDisplayName = business?.businessname || "";

  const [cartItems, setCartItems] = useState(getCart);
  const [aiCartRecommendations, setAiCartRecommendations] = useState([]);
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
  const aiAssistantEnabled = Boolean(ctxAiAssistantEnabled || (typeof window !== "undefined" && window.__aiAssistantEnabled));
  const [appliedGiftCards, setAppliedGiftCards] = useState(getWebsiteGiftCardSession);
  const [walletAmountUsed, setWalletAmountUsed] = useState(getWebsiteWalletSession);
  const [membershipState, setMembershipState] = useState(null);
  const [membershipRemoved, setMembershipRemoved] = useState(isMembershipOptedOut);
  const [rewardInfo, setRewardInfo] = useState(null);
  const [appliedReward, setAppliedReward] = useState(getAppliedWebsiteReward);
  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);
  const [openNotesMap, setOpenNotesMap] = useState({});
  const [selectedOrderType, setSelectedOrderType] = useState(() => {
    return localStorage.getItem("selectedOrderType");
  });
  const [currentOrderNo, setCurrentOrderNo] = useState(() => localStorage.getItem("currentOrderNo"));
  const [currentOrderId, setCurrentOrderId] = useState(() => localStorage.getItem("currentOrderId"));
  const [selectedTableNo, setSelectedTableNo] = useState(() => {
    return localStorage.getItem("selectedTableNo");
  });
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [posPayload, setPosPayload] = useState(() => {
    return typeof window !== "undefined" ? window.__branchSetting : null;
  });
  const [branchHours, setBranchHours] = useState(() => {
    return typeof window !== "undefined" ? window.__branchHours : null;
  });

  // Addon & Weight Customization Modal State
  const [editingCartItem, setEditingCartItem] = useState(null);
  const [selectedModalAddonIds, setSelectedModalAddonIds] = useState([]);
  const [editingModalWeight, setEditingModalWeight] = useState(0);

  // Sync cart items & applied coupon with global events
  useEffect(() => {
    const handleCartUpdated = (e) => {
      if (e?.detail) {
        setCartItems(e.detail);
      } else {
        setCartItems(getCart());
      }
    };
    const handleCouponUpdated = () => {
      setAppliedCoupon(getAppliedCoupon());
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
    return () => {
      window.removeEventListener("cartUpdated", handleCartUpdated);
      window.removeEventListener("couponUpdated", handleCouponUpdated);
      window.removeEventListener("rewardUpdated", handleRewardUpdated);
      window.removeEventListener("giftCardSessionUpdated", handleGiftCardSessionUpdated);
      window.removeEventListener("cashbackWalletUpdated", handleWalletUpdated);
    };
  }, []);

  const cartItemIdsKey = useMemo(
    () =>
      Array.from(
        new Set(
          cartItems
            .filter((it) => !it.isDeal && (it.itemId || it.itemid || it.id))
            .map((it) => Number(it.itemId || it.itemid || it.id))
            .filter((n) => Number.isFinite(n) && n > 0)
        )
      )
        .sort((a, b) => a - b)
        .join(","),
    [cartItems]
  );

  useEffect(() => {
    const branchIdParam = selectedBranch?._id || localStorage.getItem("selectedBranchId");
    const sub = getWebsiteSubdomain();
    if (!aiAssistantEnabled || !branchIdParam || !sub || !cartItemIdsKey) {
      return;
    }
    let cancelled = false;
    fetch(`${adminPanelBackendPath}/Website/Menu/AiRecommendations/${branchIdParam}?itemIds=${encodeURIComponent(cartItemIdsKey)}&limit=5`, {
      method: "GET",
      headers: { "Content-Type": "application/json", "x-user": "customer", "x-subdomain": sub },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (!cancelled) {
          setAiCartRecommendations(Array.isArray(data?.recommendations) ? data.recommendations : []);
        }
      })
      .catch(() => {
        if (!cancelled) setAiCartRecommendations([]);
      });
    return () => {
      cancelled = true;
    };
  }, [aiAssistantEnabled, cartItemIdsKey, selectedBranch?._id]);

  const visibleAiRecommendations =
    aiAssistantEnabled && cartItemIdsKey ? aiCartRecommendations : [];

  const handleAddRecommendedItem = (rec) => {
    const price = calculateItemPrice(rec, posPayload, selectedOrderType || "Delivery");
    const addons = Array.isArray(rec.addons)
      ? rec.addons.map((a) => ({
          addonid: a.addonid,
          addonname: a.addonname,
          price: Number(a.price ?? 0),
          selected: false,
        }))
      : [];
    addItemToCart(
      { ...rec, id: String(rec.itemid), name: rec.itemname, price, rawPrice: rec.rawPrice ?? rec.price },
      { addons, availableAddons: rec.addons || [], image: rec.imageUrl, description: rec.description, showToast: showSnackbar }
    );
  };

  // Sync active branch currency settings
  useEffect(() => {
    const handleBranchChange = (e) => {
      if (e?.detail) {
        setSelectedBranch(e.detail);
      } else {
        setSelectedBranch(getActiveBranch());
      }
    };

    const handleOrderTypeChange = (e) => {
      const ot = e?.detail?.orderType;
      if (ot) {
        setSelectedOrderType(ot);
      }
      if (!e?.detail?.isQrScan) {
        setSelectedTableNo(null);
        clearSelectedTable();
      }
    };
    const handleBranchSettingChange = (e) => {
      if (e?.detail) {
        setPosPayload(e.detail);
      }
    };
    const handleBranchSettingsLoaded = (e) => {
      if (e?.detail) {
        if (e.detail.branchSetting) setPosPayload(e.detail.branchSetting);
        if (e.detail.branchHours) setBranchHours(e.detail.branchHours);
        if (e.detail.couponEnabled !== undefined) {
          setBranchCouponEnabled(Boolean(e.detail.couponEnabled || e.detail.modules?.coupon));
        }
        if (e.detail.membershipEnabled !== undefined || e.detail.modules?.membership !== undefined) {
          setBranchMembershipEnabled(Boolean(e.detail.membershipEnabled || e.detail.modules?.membership));
        }
        if (e.detail.rewardsEnabled !== undefined || e.detail.modules?.rewards !== undefined) {
          setBranchRewardsEnabled(Boolean(e.detail.rewardsEnabled || e.detail.modules?.rewards));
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
    const handleTableChange = (e) => {
      const tableVal = e?.detail?.tableNo || e?.detail?.tableno || e?.detail;
      if (tableVal) {
        setSelectedTableNo(String(tableVal));
      } else {
        setSelectedTableNo(localStorage.getItem("selectedTableNo") || null);
      }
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
      if (e.key === "selectedBranchId") {
        setSelectedBranch(getActiveBranch());
      }
    };

    window.addEventListener("branchChange", handleBranchChange);
    window.addEventListener("orderTypeChange", handleOrderTypeChange);
    window.addEventListener("branchSettingChange", handleBranchSettingChange);
    window.addEventListener("branchSettingsLoaded", handleBranchSettingsLoaded);
    window.addEventListener("tableChange", handleTableChange);
    window.addEventListener("storage", handleStorage);
    window.dispatchEvent(new CustomEvent("requestBranch"));
    window.dispatchEvent(new CustomEvent("requestBranchSetting"));

    return () => {
      window.removeEventListener("branchChange", handleBranchChange);
      window.removeEventListener("orderTypeChange", handleOrderTypeChange);
      window.removeEventListener("branchSettingChange", handleBranchSettingChange);
      window.removeEventListener("branchSettingsLoaded", handleBranchSettingsLoaded);
      window.removeEventListener("tableChange", handleTableChange);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const operatingHoursEval = useMemo(() => {
    return evaluateBranchOperatingHours({
      branchHoursDoc: branchHours,
      branchSetting: posPayload,
      requestedOrderType: selectedOrderType,
      translations,
    });
  }, [branchHours, posPayload, selectedOrderType, translations]);

  // Dynamically update cart items price when order type or branch tax settings change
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

  const effectiveOrderType = useMemo(() => {
    if (currentOrderNo) {
      return localStorage.getItem("orderType") || "Dine-in";
    }
    if (typeof selectedOrderType === "object" && selectedOrderType !== null) {
      return selectedOrderType?.ordertypename || selectedOrderType?.name || "";
    }
    return String(selectedOrderType || "").trim();
  }, [currentOrderNo, selectedOrderType]);

  const isDineIn = useMemo(() => {
    return isDineInOrderType(effectiveOrderType);
  }, [effectiveOrderType]);

  // Dynamic document title
  useEffect(() => {
    document.title = businessDisplayName
      ? `${translations.cart} | ${businessDisplayName}`
      : translations.cart;
  }, [translations, businessDisplayName]);

  // Handlers
  const handleIncrease = (cartItemId) => {
    const item = cartItems.find((i) => i.cartItemId === cartItemId);
    if (item) {
      updateCartItemQuantity(cartItemId, (item.quantity || 1) + 1);
    }
  };

  const handleDecrease = (cartItemId) => {
    const item = cartItems.find((i) => i.cartItemId === cartItemId);
    if (item) {
      updateCartItemQuantity(cartItemId, (item.quantity || 1) - 1);
    }
  };

  const handleRemove = (cartItemId, itemName) => {
    removeCartItem(cartItemId);
    if (typeof showSnackbar === "function") {
      showSnackbar(
        itemName
          ? `${itemName} - ${translations.itemremovedfromcart}`
          : translations.itemremovedfromcart,
        "info",
        2500
      );
    }
  };


  const toggleInstructions = (cartItemId) => {
    setOpenNotesMap((prev) => ({
      ...prev,
      [cartItemId]: !prev[cartItemId],
    }));
  };

  const handleInstructionsChange = (cartItemId, text) => {
    updateCartItemInstructions(cartItemId, text);
  };

  // Addon & Weight Modal Handlers
  const handleOpenAddonModal = (item) => {
    setEditingCartItem(item);
    const initialSelected = (item.addons || [])
      .filter((a) => a && a.selected !== false)
      .map((a) => String(a.addonid || a.id || a._id));
    setSelectedModalAddonIds(initialSelected);
    if (isWeightedItem(item)) {
      const w = Number(item.quantity);
      setEditingModalWeight(w > 0 ? w : getDefaultWeightForUnit(item.weightUnit));
    } else {
      setEditingModalWeight(0);
    }
  };

  const toggleModalAddon = (addonKey) => {
    const strKey = String(addonKey);
    setSelectedModalAddonIds((prev) =>
      prev.includes(strKey) ? prev.filter((id) => id !== strKey) : [...prev, strKey]
    );
  };

  const handleSaveAddons = () => {
    if (!editingCartItem) return;
    const isWeighted = isWeightedItem(editingCartItem);
    const unit = normalizeWeightUnit(editingCartItem.weightUnit);
    if (isWeighted) {
      const minW = getMinimumWeightForUnit(unit);
      const parsedW = roundWeightQuantity(editingModalWeight, unit);
      if (!parsedW || parsedW < minW) {
        if (typeof showSnackbar === "function") {
          showSnackbar(translations.invalidweightwarning, "warning", 2500);
        }
        return;
      }
      updateCartItemQuantity(editingCartItem.cartItemId, parsedW);
    }

    const available =
      editingCartItem.availableAddons && editingCartItem.availableAddons.length > 0
        ? editingCartItem.availableAddons
        : editingCartItem.addons || [];

    const updatedAddons = available.map((addon) => {
      const key = String(addon.addonid || addon.id || addon._id);
      return {
        addonid: addon.addonid || addon.id || addon._id,
        addonname: addon.addonname || addon.name,
        price: Number(addon.price ?? addon.addonprice ?? 0),
        selected: selectedModalAddonIds.includes(key),
      };
    });

    updateCartItemAddons(editingCartItem.cartItemId, updatedAddons);
    if (typeof showSnackbar === "function") {
      const successMsg = isWeighted && available.length === 0
        ? translations.weightupdated
        : translations.addonsupdated;
      showSnackbar(
        editingCartItem?.name
          ? `${editingCartItem.name} - ${successMsg}`
          : successMsg,
        "success",
        2500
      );
    }
    setEditingCartItem(null);
  };

  // Calculations & Billing Summary
  const activeCartCoupon = currentOrderNo || isDineIn ? null : appliedCoupon;
  const activeCartMembership =
    !membershipEnabled || currentOrderNo || isDineIn || !cartItems.length || membershipRemoved ? null : membershipState;
  const activeCartReward =
    !rewardsEnabled || currentOrderNo || isDineIn || !cartItems.length ? null : appliedReward;
  const effectiveAppliedGiftCards = currentOrderNo || isDineIn ? [] : appliedGiftCards;
  const effectiveWalletAmountUsed = currentOrderNo || isDineIn ? 0 : walletAmountUsed;
  const billingSummary = useMemo(() => {
    return computeCartBilling(cartItems, posPayload, selectedOrderType, activeCartCoupon, activeCartMembership, activeCartReward);
  }, [cartItems, posPayload, selectedOrderType, activeCartCoupon, activeCartMembership, activeCartReward]);

  const grandTotal = billingSummary.grandTotal;
  const activeBranchIdForCoupon =
    selectedBranch?.branchid ||
    selectedBranch?._id ||
    localStorage.getItem("selectedBranchid") ||
    localStorage.getItem("selectedBranchId");
  const cartCustomerId = localStorage.getItem(customerIdName) || null;
  const cartSubdomain = getWebsiteSubdomain();

  useEffect(() => {
    if (!membershipEnabled || currentOrderNo || isDineIn || !cartItems.length || !activeBranchIdForCoupon || !cartSubdomain) {
      return;
    }
    let cancelled = false;
    const orderTypeLabel =
      typeof selectedOrderType === "object" && selectedOrderType !== null
        ? selectedOrderType.ordertypename || selectedOrderType.name || ""
        : selectedOrderType || "";
    validateWebsiteMembershipForCart({
      branchId: activeBranchIdForCoupon,
      customerId: cartCustomerId,
      orderType: orderTypeLabel,
      subtotalprice: billingSummary.subtotal,
      items: cartItems.map((it) => ({
        itemid: Number(it.itemid ?? it.itemId ?? it.id),
        itemname: it.itemname || it.name || "",
        price: Number(it.price) || 0,
        qty: Number(it.quantity) || 1,
      })),
      subdomain: cartSubdomain,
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
    currentOrderNo,
    isDineIn,
    cartItems,
    activeBranchIdForCoupon,
    cartCustomerId,
    selectedOrderType,
    billingSummary.subtotal,
    cartSubdomain,
  ]);

  // Re-validate applied coupon whenever subtotal, remaining payable amount, branch, or order type changes
  useEffect(() => {
    if (!appliedCoupon?.couponcode || currentOrderNo || isDineIn || !cartItems.length || !activeBranchIdForCoupon) {
      return;
    }
    if (billingSummary.subtotal > 0 && billingSummary.remainingAfterMembership <= 0) {
      clearAppliedCoupon();
      if (typeof showSnackbar === "function") {
        showSnackbar(
          translations.couponremovedzerototal,
          "info",
          3500
        );
      }
      return;
    }
    let cancelled = false;
    validateCouponCode({
      branchId: activeBranchIdForCoupon,
      customerId: cartCustomerId,
      couponCode: appliedCoupon.couponcode,
      orderType:
        typeof selectedOrderType === "object" && selectedOrderType !== null
          ? selectedOrderType.ordertypename || selectedOrderType.name || ""
          : selectedOrderType || "",
      subtotalprice: billingSummary.subtotal,
      subdomain: cartSubdomain,
      translations,
    })
      .then((res) => {
        if (cancelled) return;
        if (!res.valid) {
          clearAppliedCoupon();
          if (typeof showSnackbar === "function") {
            showSnackbar(res.message || translations.couponremoved, "warning", 3500);
          }
        }
      })
      .catch(() => { });

    return () => {
      cancelled = true;
    };
  }, [
    appliedCoupon?.couponcode,
    currentOrderNo,
    isDineIn,
    cartItems.length,
    activeBranchIdForCoupon,
    cartCustomerId,
    selectedOrderType,
    billingSummary.subtotal,
    billingSummary.remainingAfterMembership,
    cartSubdomain,
    showSnackbar,
    translations,
  ]);

  useEffect(() => {
    if (!rewardsEnabled || currentOrderNo || isDineIn || !cartItems.length || !cartSubdomain) {
      return;
    }
    let cancelled = false;
    fetchWebsiteRewardProgramAndBalance({
      subdomain: cartSubdomain,
      branchId: activeBranchIdForCoupon,
      customerId: cartCustomerId,
    })
      .then((res) => {
        if (!cancelled) setRewardInfo(res);
      })
      .catch(() => { });
    return () => {
      cancelled = true;
    };
  }, [rewardsEnabled, currentOrderNo, isDineIn, cartItems.length, cartSubdomain, activeBranchIdForCoupon, cartCustomerId]);

  useEffect(() => {
    if (!appliedReward) return;
    if (!rewardsEnabled || currentOrderNo || !cartItems.length || Number(billingSummary?.subtotal || 0) <= 0) {
      clearRewardSessionState();
      return;
    }
    if (
      appliedReward.branchId &&
      activeBranchIdForCoupon &&
      String(appliedReward.branchId) !== String(activeBranchIdForCoupon)
    ) {
      clearRewardSessionState();
    }
  }, [appliedReward, rewardsEnabled, currentOrderNo, cartItems, billingSummary?.subtotal, activeBranchIdForCoupon]);

  const estimatedEarnPoints = useMemo(() => {
    if (!rewardsEnabled || !rewardInfo?.eligible || !rewardInfo?.program || currentOrderNo) return 0;
    return computeEstimatedEarnPoints({
      program: rewardInfo.program,
      subtotal: billingSummary.subtotal,
      netSubtotal: billingSummary.netSubtotal,
      grandTotal: billingSummary.grandTotal,
    });
  }, [rewardsEnabled, rewardInfo, currentOrderNo, billingSummary.subtotal, billingSummary.netSubtotal, billingSummary.grandTotal]);

  const modalAvailableAddons = useMemo(() => {
    if (!editingCartItem) return [];
    return editingCartItem.availableAddons && editingCartItem.availableAddons.length > 0
      ? editingCartItem.availableAddons
      : editingCartItem.addons || [];
  }, [editingCartItem]);

  const modalComputedTotal = useMemo(() => {
    if (!editingCartItem) return 0;
    const base = Number(editingCartItem.price || 0);
    const addonsSum = modalAvailableAddons
      .filter((a) => selectedModalAddonIds.includes(String(a.addonid || a.id || a._id)))
      .reduce((sum, a) => sum + Number(a.price || 0), 0);
    if (isWeightedItem(editingCartItem)) {
      const effectiveWeight = Number(editingModalWeight) > 0 ? Number(editingModalWeight) : 0;
      return base * effectiveWeight + addonsSum;
    }
    return (base + addonsSum) * (Number(editingCartItem.quantity) || 1);
  }, [editingCartItem, modalAvailableAddons, selectedModalAddonIds, editingModalWeight]);

  const handleCancelOrderUpdate = () => {
    localStorage.removeItem("currentOrderNo");
    localStorage.removeItem("currentOrderId");
    localStorage.removeItem("orderType");
    clearSelectedTable();
    setCurrentOrderNo(null);
    setCurrentOrderId(null);
    setSelectedTableNo(null);
    if (typeof showSnackbar === "function") {
      showSnackbar(translations.orderupdatecancelled, "info", 3000);
    }
  };

  const handleProceedCheckout = async () => {
    if (!cartItems.length) {
      if (typeof showSnackbar === "function") {
        showSnackbar(translations.emptycartmessage, "warning");
      }
      return;
    }

    if (!operatingHoursEval.canOrder) {
      if (typeof showSnackbar === "function") {
        showSnackbar(
          operatingHoursEval.statusMessage || translations.orderingcurrentlyunavailable,
          "warning",
          4000
        );
      }
      return;
    }

    const token = localStorage.getItem(customerTokenName);
    const customerId = localStorage.getItem(customerIdName);

    if (!token || !customerId) {
      if (typeof showSnackbar === "function") {
        showSnackbar(
          translations.pleasesignintoorder,
          "info"
        );
      }
      navigate("/signin", { state: { from: "/cart" } });
      return;
    }

    // Helper to format items for Order payload matching SavoryOps_UserApp structure
    const buildProcessedItems = () => {
      return cartItems.map((item) => {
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
    };

    const branchId = selectedBranch?.branchid || localStorage.getItem("selectedBranchid");
    if (!branchId) {
      if (typeof showSnackbar === "function") {
        showSnackbar(translations.branchinformationnotfound, "error");
      }
      return;
    }

    // Direct Order Update when adding more items to an existing order (same as UserApp)
    if (currentOrderNo) {
      setIsSubmitting(true);
      try {
        const processedItems = buildProcessedItems();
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
          ...(activeCartMembership?.valid && activeCartMembership?.membership
            ? {
              memberCode: activeCartMembership.membership.memberCode,
              membershipId: activeCartMembership.membership.membershipid,
            }
            : {}),
          removeMembership: Boolean(membershipRemoved),
          loyaltyPointsDiscount: billingSummary.loyaltyPointsDiscount || 0,
          pointsToRedeem: !billingSummary.loyaltyBlocked && activeCartReward ? Number(activeCartReward.pointsToRedeem || 0) : 0,
          giftCards: (effectiveAppliedGiftCards || [])
            .filter((c) => Number(c.amount || 0) > 0)
            .map((c) => ({
              giftCardId: c.giftCardId,
              code: c.code,
              qrToken: c.qrToken,
              pin: c.pin,
              amount: Number(c.amount || 0),
            })),
          walletAmount: Number(effectiveWalletAmountUsed || 0) > 0 ? Number(effectiveWalletAmountUsed) : 0,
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
          ordertype: "Dine-in",
          tableid: localStorage.getItem("selectedTableId") || undefined,
          taxApplicationMode: posPayload?.taxApplicationMode || "apply_all",
          inclusiveTaxIncreasesPrice: Boolean(posPayload?.inclusiveTaxIncreasesPrice),
          itemTaxOverridesBranch: Boolean(posPayload?.itemTaxOverridesBranch),
          itemTaxOverridesOrderType: Boolean(posPayload?.itemTaxOverridesOrderType),
          orderTypeTaxOverridesBranch: Boolean(posPayload?.orderTypeTaxOverridesBranch),
        };

        const response = await fetch(
          `${adminPanelBackendPath}/Website/Order/UpdateOrder/${customerId}/${branchId}/${currentOrderNo}`,
          {
            method: "PUT",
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
          clearCart();
          clearAppliedCoupon();
          clearRewardSessionState();
          clearWebsiteGiftCardSession();
          clearWebsiteWalletSession();
          const targetOrderId = currentOrderId;
          localStorage.removeItem("currentOrderNo");
          localStorage.removeItem("currentOrderId");
          localStorage.removeItem("orderType");
          clearSelectedTable();
          setCurrentOrderNo(null);
          setCurrentOrderId(null);
          setSelectedTableNo(null);

          if (typeof showSnackbar === "function") {
            showSnackbar(
              translations.orderupdatedsuccessfully,
              "success",
              4000
            );
          }

          if (targetOrderId) {
            navigate(`/orderdetails/${targetOrderId}`);
          } else {
            navigate("/orders");
          }
        } else {
          const errorMsg = data?.message || translations.failedtoadditemstoorder;
          if (typeof showSnackbar === "function") {
            showSnackbar(errorMsg, "error", 4000);
          }
        }
      } catch (err) {
        console.error("Order update error:", err);
        if (typeof showSnackbar === "function") {
          showSnackbar(translations.unexpectedupdateerror, "error", 4000);
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Direct Dine-in Order Placement from Cart Page (same as UserApp)
    if (isDineIn) {
      const storedTableId = localStorage.getItem("selectedTableId");
      const storedTableNo = localStorage.getItem("selectedTableNo");

      if (!storedTableId || !storedTableNo) {
        if (typeof showSnackbar === "function") {
          showSnackbar(
            translations.tablenotfoundpleasescanthetableqrcode,
            "warning",
            4000
          );
        }
        return;
      }

      setIsSubmitting(true);
      try {
        const processedItems = buildProcessedItems();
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
          ...(activeCartMembership?.valid && activeCartMembership?.membership
            ? {
              memberCode: activeCartMembership.membership.memberCode,
              membershipId: activeCartMembership.membership.membershipid,
            }
            : {}),
          removeMembership: Boolean(membershipRemoved),
          loyaltyPointsDiscount: billingSummary.loyaltyPointsDiscount || 0,
          pointsToRedeem: !billingSummary.loyaltyBlocked && activeCartReward ? Number(activeCartReward.pointsToRedeem || 0) : 0,
          giftCards: (effectiveAppliedGiftCards || [])
            .filter((c) => Number(c.amount || 0) > 0)
            .map((c) => ({
              giftCardId: c.giftCardId,
              code: c.code,
              qrToken: c.qrToken,
              pin: c.pin,
              amount: Number(c.amount || 0),
            })),
          walletAmount: Number(effectiveWalletAmountUsed || 0) > 0 ? Number(effectiveWalletAmountUsed) : 0,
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
          ordertype: "Dine-in",
          tableid: storedTableId,
          tableno: storedTableNo,
          paymentmethod: "Cash",
          taxApplicationMode: posPayload?.taxApplicationMode || "apply_all",
          inclusiveTaxIncreasesPrice: Boolean(posPayload?.inclusiveTaxIncreasesPrice),
          itemTaxOverridesBranch: Boolean(posPayload?.itemTaxOverridesBranch),
          itemTaxOverridesOrderType: Boolean(posPayload?.itemTaxOverridesOrderType),
          orderTypeTaxOverridesBranch: Boolean(posPayload?.orderTypeTaxOverridesBranch),
        };

        const response = await fetch(
          `${adminPanelBackendPath}/Website/Order/AddOrder/${customerId}/${branchId}`,
          {
            method: "POST",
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
          clearCart();
          clearAppliedCoupon();
          clearRewardSessionState();
          clearWebsiteGiftCardSession();
          clearWebsiteWalletSession();
          localStorage.removeItem("currentOrderNo");
          localStorage.removeItem("currentOrderId");
          localStorage.removeItem("orderType");
          clearSelectedTable();
          setCurrentOrderNo(null);
          setCurrentOrderId(null);
          setSelectedTableNo(null);

          if (typeof showSnackbar === "function") {
            showSnackbar(
              translations.orderplacedsuccessfully,
              "success",
              4000
            );
          }

          const targetOrderId = data?.customerOrder?._id || data?.order?._id;
          if (targetOrderId) {
            navigate(`/orderdetails/${targetOrderId}`);
          } else {
            navigate("/orders");
          }
        } else {
          const errorMessages = {
            "Table No. not found. Please Scan the Table Qr Code":
              translations.tablenotfoundpleasescanthetableqrcode,
            "This table is already Occupied, you cannot add a new order":
              translations.thistableisalreadyoccupiedyoucannotaddaneworder,
            "Table is not available for ordering. Please select another table":
              translations.tableisnotavailablefororderingpleaseselectanothertable,
            "This table is already added to the order":
              translations.thistableisalreadyaddedtotheorder,
          };
          const errorMsg =
            errorMessages[data?.message] || data?.message || translations.failedtoplacedineinorder;
          if (typeof showSnackbar === "function") {
            showSnackbar(errorMsg, "error", 4000);
          }
        }
      } catch (err) {
        console.error("Dine-in order submission error:", err);
        if (typeof showSnackbar === "function") {
          showSnackbar(translations.unexpectedordererror, "error", 4000);
        }
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    // Normal checkout flow for Delivery and Pickup
    const orderTypeStr = typeof selectedOrderType === "object"
      ? String(selectedOrderType?.ordertypename || selectedOrderType?.name || "").trim()
      : String(selectedOrderType || "").trim();
    const normalized = orderTypeStr.toLowerCase().replace(/[\s_-]+/g, "");

    const isDelivery = normalized === "delivery";
    const isPickup = normalized === "pickup";

    if (isDelivery || isPickup) {
      navigate("/checkout");
    } else {
      if (typeof showSnackbar === "function") {
        showSnackbar(
          translations.selectdeliveryorpickup,
          "warning"
        );
      }
    }
  };

  return (
    <div className={`cart-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
      {/* Site-wide Unified Breadcrumbs - Exact design and position as ManageAddress */}
      <Breadcrumbs
        items={[
          { label: translations.home, path: "/" },
          { label: translations.cart },
        ]}
      />

      <div className="cart-container">
        {/* Empty State */}
        {cartItems.length === 0 ? (
          <div className="address-empty-card cart-empty-state">
            <div className="empty-icon-wrap">
              <ShoppingBagOutlinedIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">{translations.yourcartisempty}</h2>
            <p className="empty-subtitle">
              {translations.emptycartdescription}
            </p>
            <Link to="/menu" className="empty-add-btn">
              <RestaurantMenuIcon fontSize="small" />
              <span>{translations.exploremenu}</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Header Row: Left is Order Badges, Right is Bill Details Heading in ONE Row */}
            <div className="cart-header-grid-row">
              <div className="cart-header-left">
                {(effectiveOrderType || (isDineIn && selectedTableNo) || currentOrderNo) && (
                  <div className="cart-info-cards-row">
                    {effectiveOrderType && (
                      <div className="cart-info-card-wrapper">
                        <div className="cart-info-card order-type-card">
                          <div className="cart-info-icon-box">
                            {getOrderTypeIcon(effectiveOrderType)}
                          </div>
                          <div className="cart-info-text-box">
                            <span className="cart-info-value">
                              {translations[effectiveOrderType] || effectiveOrderType}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {isDineIn && selectedTableNo && (
                      <div className="cart-info-card-wrapper">
                        <div className="cart-info-card table-no-card">
                          <div className="cart-info-icon-box">
                            <TableRestaurantIcon fontSize="small" />
                          </div>
                          <div className="cart-info-text-box">
                            <span className="cart-info-value">
                              {/^(table|tbl)[\s:#\-_]*/i.test(String(selectedTableNo).trim())
                                ? selectedTableNo
                                : `${translations.tablelabel} ${selectedTableNo}`}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {currentOrderNo && (
                      <div className="cart-info-card-wrapper">
                        <div className="cart-info-card order-no-card">
                          <div className="cart-info-icon-box">
                            <ReceiptLongOutlinedIcon fontSize="small" />
                          </div>
                          <div className="cart-info-text-box">
                            <span className="cart-info-value">#{currentOrderNo}</span>
                          </div>
                          <button
                            type="button"
                            className="cart-info-cancel-btn"
                            onClick={handleCancelOrderUpdate}
                            title={translations.cancelupdate}
                            aria-label={translations.cancelupdate}
                          >
                            <CloseIcon fontSize="inherit" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="cart-header-right">
                <div className="bill-header-outside">
                  <ReceiptLongOutlinedIcon className="bill-icon" />
                  <h3 className="bill-title">{translations.billdetails}</h3>
                </div>
              </div>
            </div>

            {/* Main Cards Row: Item Card and Billing Card Start from the Same Line */}
            <div className="cart-layout-grid">
              {/* Left Column: Cart Items List */}
              <div className="cart-items-list">
                {cartItems.map((item) => {
                  const itemKey = item.cartItemId || item.itemId;
                  const itemPrice = Number(item.price || 0);
                  const availableAddons =
                    item.availableAddons && item.availableAddons.length > 0
                      ? item.availableAddons
                      : item.addons && item.addons.length > 0
                        ? item.addons
                        : [];
                  const hasAddons = availableAddons.length > 0;
                  const selectedAddons = (item.addons || []).filter(
                    (a) => a && a.selected !== false
                  );
                  const isWeighted = isWeightedItem(item);
                  const addonsTotal = selectedAddons.reduce(
                    (sum, a) => sum + Number(a.price || 0),
                    0
                  );
                  const itemQty = Number(item.quantity) || 1;
                  const itemSubtotal = itemPrice * itemQty + addonsTotal * (isWeighted ? 1 : itemQty);
                  const itemDiet = getDietInfo(item);
                  const showInstructions = Boolean(openNotesMap[item.cartItemId]);

                  return (
                    <div key={itemKey} className="cart-item-card">
                      {/* 1. Item Image Box */}
                      <div className="cart-item-img-wrap">
                        {item.image ? (
                          <img
                            src={item.image}
                            alt={item.name}
                            className="cart-item-img"
                            loading="lazy"
                          />
                        ) : (
                          <div className="cart-item-placeholder">
                            <RestaurantMenuIcon fontSize="inherit" />
                          </div>
                        )}
                      </div>

                      {/* 2. Item Content */}
                      <div className="cart-item-details">
                        <div className="cart-item-header">
                          {itemDiet.hasDiet && (
                            <DietIndicator
                              isVeg={itemDiet.isVeg}
                              className="cart-item-diet-badge"
                            />
                          )}
                          <h4 className="cart-item-title">{item.name}</h4>
                          {item.isDeal && (
                            <span
                              className={`tag-badge deal-ribbon-badge cart-item-deal-badge ${String(item.bundletype || "combo").toLowerCase()}`}
                            >
                              {item.bundletype
                                ? (translations[String(item.bundletype).toLowerCase()] || item.bundletype)
                                : translations.combo}
                            </span>
                          )}
                        </div>

                        {item.isDeal && Array.isArray(item.bundleItems) && item.bundleItems.length > 0 && (
                          <div className="cart-deal-bundle-preview">
                            <span className="cart-deal-bundle-label">
                              🍽️ {item.bundleItems.length} {item.bundleItems.length === 1 ? translations.itemincluded : translations.itemsincluded}:
                            </span>{" "}
                            {item.bundleItems.map((bi) => `${bi.isunlimited ? "∞" : `${bi.quantity ?? bi.qty ?? 1}x`} ${bi.itemname}`).join(", ")}
                          </div>
                        )}

                        <span className="cart-item-unit-price">
                          {formatPriceFromBranch(itemPrice, selectedBranch)}
                          {isWeighted ? `/${normalizeWeightUnit(item.weightUnit)}` : ""}
                        </span>

                        {/* Add-ons Option Section */}
                        {hasAddons && (
                          <div className="cart-item-addons-wrapper">
                            {selectedAddons.length > 0 ? (
                              <div className="cart-item-addons-list">
                                <div className="cart-addons-header-row">
                                  <span className="cart-addons-label">
                                    {translations.addons}:
                                  </span>
                                  <button
                                    type="button"
                                    className="cart-addon-edit-btn"
                                    onClick={() => handleOpenAddonModal(item)}
                                    title={translations.customizeaddons}
                                  >
                                    <EditOutlinedIcon fontSize="inherit" />
                                    <span>{translations.customize}</span>
                                  </button>
                                </div>
                                {selectedAddons.map((addon, aIdx) => (
                                  <div key={addon.addonid || aIdx} className="cart-addon-row">
                                    <span className="addon-name">+ {addon.addonname || addon.name}</span>
                                    <span className="addon-price">
                                      +{formatPriceFromBranch(addon.price || 0, selectedBranch)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            ) : (
                              <div className="cart-addon-prompt-box">
                                <button
                                  type="button"
                                  className="cart-addon-customize-trigger"
                                  onClick={() => handleOpenAddonModal(item)}
                                  title={translations.customizeaddons}
                                >
                                  <AddCircleOutlineIcon fontSize="inherit" />
                                  <span>{translations.customizableaddons}</span>
                                </button>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Special Instructions Note */}
                        <div className="cart-item-instructions-box">
                          <button
                            type="button"
                            className="toggle-instructions-btn"
                            onClick={() => toggleInstructions(item.cartItemId)}
                          >
                            <EditNoteIcon fontSize="small" />
                            <span>
                              {item.specialInstructions
                                ? translations.editspecialinstructions
                                : translations.addspecialinstructions}
                            </span>
                          </button>

                          {(showInstructions || item.specialInstructions) && (
                            <div className="instructions-input-wrap">
                              <textarea
                                className="instructions-input"
                                placeholder={
                                  translations.specialinstructionshint
                                }
                                value={item.specialInstructions || ""}
                                onChange={(e) =>
                                  handleInstructionsChange(item.cartItemId, e.target.value)
                                }
                                rows={2}
                              />
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 3. Actions: Quantity & Subtotal */}
                      <div className="cart-item-actions-side">
                        <span className="cart-item-subtotal">
                          {formatPriceFromBranch(itemSubtotal, selectedBranch)}
                        </span>

                        <div className="cart-actions-bottom-row">
                          {isWeighted ? (
                            <button
                              type="button"
                              className="cart-weight-pill"
                              onClick={() => handleOpenAddonModal(item)}
                              title={translations.editweight}
                            >
                              <ScaleOutlinedIcon fontSize="inherit" />
                              <span className="qty-val">
                                {formatWeightLabel(item.quantity, item.weightUnit)}
                              </span>
                              <EditOutlinedIcon fontSize="inherit" className="cart-weight-edit-icon" />
                            </button>
                          ) : (
                            <div className="cart-qty-pill">
                              <button
                                type="button"
                                className="qty-btn"
                                onClick={() => handleDecrease(item.cartItemId)}
                                aria-label={translations.decreasequantity}
                              >
                                <RemoveIcon fontSize="inherit" />
                              </button>
                              <span className="qty-val">{item.quantity}</span>
                              <button
                                type="button"
                                className="qty-btn"
                                onClick={() => handleIncrease(item.cartItemId)}
                                aria-label={translations.increasequantity}
                              >
                                <AddIcon fontSize="inherit" />
                              </button>
                            </div>
                          )}

                          {/* Delete Item Button */}
                          <button
                            type="button"
                            className="remove-item-btn"
                            onClick={() => handleRemove(item.cartItemId, item.name)}
                            title={translations.delete}
                            aria-label={`${translations.remove} ${item.name}`}
                          >
                            <DeleteOutlineOutlinedIcon fontSize="small" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
                {visibleAiRecommendations.length > 0 && (
                  <div className="cart-ai-recommendations-box">
                    <div className="ai-rec-header">
                      <AutoAwesomeIcon fontSize="small" />
                      <span>{translations.pairsgreatwith}</span>
                    </div>
                    <div className="ai-rec-scroll">
                      {visibleAiRecommendations.map((rec) => (
                        <div key={rec.itemid} className="ai-rec-card">
                          <div className="ai-rec-info">
                            <span className="ai-rec-name">{rec.itemname}</span>
                            <span className="ai-rec-price">
                              {formatPriceFromBranch(calculateItemPrice(rec, posPayload, selectedOrderType || "Delivery"), selectedBranch)}
                            </span>
                          </div>
                          <button
                            type="button"
                            className="ai-rec-add-btn"
                            title={translations.addtocart}
                            aria-label={`${translations.addtocart}: ${rec.itemname}`}
                            onClick={() => handleAddRecommendedItem(rec)}
                          >
                            <AddIcon fontSize="small" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Bill Details / Order Summary Card */}
              <div className="cart-summary-sidebar">
                {/* Mobile-only header (desktop header is in cart-header-grid-row) */}
                <div className="bill-header-mobile">
                  <ReceiptLongOutlinedIcon className="bill-icon" />
                  <h3 className="bill-title">{translations.billdetails}</h3>
                </div>

                <div className="cart-bill-summary-card">
                  {!currentOrderNo && !isDineIn && (
                    <>
                      <MembershipPerkBox
                        membershipEnabled={membershipEnabled}
                        membershipState={membershipState}
                        membershipDiscountAmount={billingSummary.membershipDiscountAmount}
                        subtotal={billingSummary.subtotal}
                        optedOut={membershipRemoved}
                        appliedCoupon={appliedCoupon}
                        selectedBranch={selectedBranch}
                        showUpsell={true}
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
                        branchId={activeBranchIdForCoupon}
                        customerId={cartCustomerId}
                        selectedBranch={selectedBranch}
                        orderType={effectiveOrderType}
                        subtotal={billingSummary.subtotal}
                        remainingSubtotal={billingSummary.remainingAfterMembership}
                        blockedByMembership={billingSummary.couponBlockedByMembership}
                        subdomain={cartSubdomain}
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
                        branchId={activeBranchIdForCoupon}
                        customerId={cartCustomerId}
                        orderType={effectiveOrderType}
                        subtotal={billingSummary.subtotal}
                        remainingAfterCouponAndMember={billingSummary.remainingAfterCouponAndMember}
                        hasCoupon={billingSummary.discountAmount > 0}
                        hasMembership={Boolean(!membershipRemoved && membershipState?.valid && membershipState?.membership)}
                        items={cartItems}
                        subdomain={cartSubdomain}
                        onApplyReward={(res) => saveAppliedWebsiteReward({ ...res, branchId: activeBranchIdForCoupon, subdomain: cartSubdomain })}
                        onRemoveReward={clearRewardSessionState}
                        disabled={isSubmitting}
                        showSnackbar={showSnackbar}
                      />
                      <GiftCardCheckoutBox
                        giftCardsEnabled={giftCardsEnabled}
                        subdomain={cartSubdomain}
                        businessId={business?.businessid || selectedBranch?.businessid || null}
                        branchId={activeBranchIdForCoupon}
                        selectedBranch={selectedBranch}
                        grandTotal={billingSummary.grandTotal}
                        appliedGiftCards={appliedGiftCards}
                        onUpdateGiftCards={saveWebsiteGiftCardSession}
                        disabled={isSubmitting}
                        showSnackbar={showSnackbar}
                      />
                      <CashbackWalletCheckoutBox
                        cashbackEnabled={cashbackEnabled}
                        subdomain={cartSubdomain}
                        branchId={activeBranchIdForCoupon}
                        selectedBranch={selectedBranch}
                        dueAfterGiftCard={Math.max(
                          0,
                          Number(billingSummary.grandTotal || 0) -
                          (appliedGiftCards || []).reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0)
                        )}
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
                          {currentOrderNo && allowSave > 0 && planSave > 0 && (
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
                      {formatPriceFromBranch(grandTotal, selectedBranch)}
                    </span>
                  </div>
                  {(() => {
                    const gcPaid = Math.min(Number(grandTotal || 0), (effectiveAppliedGiftCards || []).reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0));
                    const afterGc = Math.max(0, Number(grandTotal || 0) - gcPaid);
                    const walPaid = Math.min(afterGc, Math.max(0, Number(effectiveWalletAmountUsed || 0)));
                    const remDue = Math.max(0, afterGc - walPaid);
                    if (gcPaid <= 0 && walPaid <= 0) return null;
                    return (
                      <div className="bill-split-tender-summary">
                        {gcPaid > 0 && (
                          <div className="bill-split-row">
                            <span>{translations.giftcardpaid}</span>
                            <span>-{formatPriceFromBranch(gcPaid, selectedBranch)}</span>
                          </div>
                        )}
                        {walPaid > 0 && (
                          <div className="bill-split-row">
                            <span>{translations.walletpaid}</span>
                            <span>-{formatPriceFromBranch(walPaid, selectedBranch)}</span>
                          </div>
                        )}
                        <div className="bill-split-row is-remaining">
                          <span>{translations.posremainingtopay}</span>
                          <span>{formatPriceFromBranch(remDue, selectedBranch)}</span>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Proceed to Checkout CTA / Add Order CTA / Update Order CTA */}
                  <button
                    type="button"
                    className={`cart-checkout-btn ${!operatingHoursEval.canOrder ? "is-disabled-closed" : ""}`}
                    onClick={handleProceedCheckout}
                    disabled={isSubmitting || !operatingHoursEval.canOrder}
                  >
                    {isSubmitting ? (
                      <>
                        <CircularProgress size={18} color="inherit" />
                        <span>
                          {currentOrderNo
                            ? translations.updatingorder
                            : isDineIn
                              ? translations.placingorder
                              : translations.processing}
                        </span>
                      </>
                    ) : !operatingHoursEval.canOrder ? (
                      <span>{operatingHoursEval.isAfterHours ? translations.unavailableafterhours : translations.branchclosed}</span>
                    ) : currentOrderNo ? (
                      <>
                        <span>
                          {translations.additemstoorder} #{currentOrderNo}
                        </span>
                        <AddIcon fontSize="small" />
                      </>
                    ) : isDineIn ? (
                      <>
                        <span>{translations.addorder}</span>
                        <TableRestaurantIcon fontSize="small" />
                      </>
                    ) : (
                      <>
                        <span>{translations.proceedtocheckout}</span>
                        <ArrowForwardIcon fontSize="small" />
                      </>
                    )}
                  </button>

                  {/* Continue Shopping Secondary CTA */}
                  <button
                    type="button"
                    className="cart-continue-btn"
                    onClick={() => navigate("/menu")}
                  >
                    <ArrowBackIcon fontSize="small" />
                    <span>{translations.addmoreitems}</span>
                  </button>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* --- Add-on Customization Popup Modal --- */}
      {editingCartItem && (
        <div
          className="dish-modal-overlay addon-modal-overlay"
          onClick={() => setEditingCartItem(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="addon-modal-card cart-addon-edit-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="addon-modal-header">
              <div className="addon-header-main">
                <div className="addon-header-title-row">
                  {(() => {
                    const modalDiet = getDietInfo(editingCartItem);
                    return (
                      modalDiet.hasDiet && (
                        <DietIndicator
                          isVeg={modalDiet.isVeg}
                          className="addon-header-diet"
                        />
                      )
                    );
                  })()}
                  <h3 className="addon-modal-item-title">
                    {editingCartItem.name}
                  </h3>
                </div>
                <div className="addon-modal-price-meta">
                  <span className="addon-base-price">
                    {formatPriceFromBranch(editingCartItem.price, selectedBranch)}
                    {isWeightedItem(editingCartItem)
                      ? `/${normalizeWeightUnit(editingCartItem.weightUnit)}`
                      : ""}
                  </span>
                  <span className="addon-edit-tag">
                    {isWeightedItem(editingCartItem) && modalAvailableAddons.length === 0
                      ? translations.editweight
                      : translations.customizeaddons}
                  </span>
                </div>
              </div>

              {editingCartItem.image && (
                <div className="addon-modal-thumb-box">
                  <img
                    src={editingCartItem.image}
                    alt={editingCartItem.name}
                    className="addon-modal-thumb"
                  />
                </div>
              )}

              <button
                type="button"
                className="addon-modal-close-btn"
                onClick={() => setEditingCartItem(null)}
                aria-label={translations.close}
              >
                <CloseIcon fontSize="small" />
              </button>
            </div>

            {isWeightedItem(editingCartItem) && (
              <div className="addon-weight-section">
                <WeightSelector
                  unit={editingCartItem.weightUnit}
                  weight={editingModalWeight}
                  onChange={setEditingModalWeight}
                  translations={translations}
                />
              </div>
            )}

            {/* Modal Body: Addons Checklist */}
            {modalAvailableAddons.length > 0 && (
              <div className="addon-selection-section">
                <div className="addon-section-title-wrap">
                  <h4 className="addon-section-title">
                    {translations.chooseaddons}
                  </h4>
                </div>

                <div className="addon-options-list">
                  {modalAvailableAddons.map((addon) => {
                    const addonKey = String(addon.addonid || addon._id || addon.id);
                    const isChecked = selectedModalAddonIds.includes(addonKey);

                    return (
                      <label
                        key={addonKey}
                        className={`addon-option-item ${isChecked ? "is-selected" : ""}`}
                      >
                        <div className="addon-option-left">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => toggleModalAddon(addonKey)}
                            className="addon-option-checkbox"
                          />
                          <span className="addon-option-name">
                            {addon.addonname || addon.name}
                          </span>
                        </div>
                        <span className="addon-option-price">
                          +{formatPriceFromBranch(addon.price || 0, selectedBranch)}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Modal Bottom Sticky Footer */}
            <div className="addon-modal-footer">
              <div className="addon-modal-total-preview">
                <span className="total-preview-label">{translations.itemtotal}:</span>
                <span className="total-preview-val">
                  {formatPriceFromBranch(modalComputedTotal, selectedBranch)}
                </span>
              </div>

              <button
                type="button"
                className="addon-add-cart-btn cart-save-addons-btn"
                onClick={handleSaveAddons}
              >
                <span>
                  {isWeightedItem(editingCartItem) && modalAvailableAddons.length === 0
                    ? translations.updateweight
                    : translations.updateaddons}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CartPage;
