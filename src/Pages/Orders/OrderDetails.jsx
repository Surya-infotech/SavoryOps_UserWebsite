import { useState, useEffect, useCallback, useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import HistoryIcon from "@mui/icons-material/History";
import StorefrontIcon from "@mui/icons-material/Storefront";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import TableRestaurantIcon from "@mui/icons-material/TableRestaurant";
import AddIcon from "@mui/icons-material/Add";
import DeliveryDiningIcon from "@mui/icons-material/DeliveryDining";
import TakeoutDiningIcon from "@mui/icons-material/TakeoutDining";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import WorkOutlineOutlinedIcon from "@mui/icons-material/WorkOutlineOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import ShoppingBasketOutlinedIcon from "@mui/icons-material/ShoppingBasketOutlined";
import AddCircleOutlineIcon from "@mui/icons-material/AddCircleOutlineOutlined";
import SpeakerNotesOutlinedIcon from "@mui/icons-material/SpeakerNotesOutlined";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import CurrencyExchangeOutlinedIcon from "@mui/icons-material/CurrencyExchangeOutlined";
import DownloadOutlinedIcon from "@mui/icons-material/DownloadOutlined";
import StarIcon from "@mui/icons-material/Star";
import StarBorderIcon from "@mui/icons-material/StarBorder";
import StarsIcon from "@mui/icons-material/Stars";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlineOutlined";
import CircularProgress from "@mui/material/CircularProgress";
import RefreshIcon from "@mui/icons-material/Refresh";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import PersonOutlinedIcon from "@mui/icons-material/PersonOutlined";
import FormatQuoteOutlinedIcon from "@mui/icons-material/FormatQuoteOutlined";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import RateReviewOutlinedIcon from "@mui/icons-material/RateReviewOutlined";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import AllInclusiveRoundedIcon from "@mui/icons-material/AllInclusiveRounded";
import RoomServiceIcon from "@mui/icons-material/RoomService";

import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import {
  getOrderStatusColor,
  getPaymentStatusColor,
  getItemStatusColor,
  getOrderTypeBackgroundColor,
  isDeliveryOrderType,
  isDineInOrderType,
  isItemCancelled,
  normalizeLocationDetails,
  formatLocationDetailsLine,
  formatLocationAddressType,
  formatOrderDateTime,
  formatOrderPrice,
  consolidateOrderItems,
  isWeightedOrderItem,
  formatOrderItemWeightLabel,
  getOrderItemAddonMultiplier,
  getOrderItemBaseAmount,
} from "./orderHelpers.js";
import { downloadOrderInvoicePDF } from "./orderInvoiceGenerator.js";
import OrderStatusIcon from "./OrderStatusIcon.jsx";
import "../../Scss/Pages/Orders/orderdetails.scss";
import OrderStatusHistoryModal from "./OrderStatusHistoryModal.jsx";
import OrderReviewModal from "./OrderReviewModal.jsx";
import OrderPayBillModal from "./OrderPayBillModal.jsx";
import RequestWaiterModal from "../../Components/Common/RequestWaiterModal.jsx";
import HandleUnauthorized from "../../utils/HandleUnauthorized.jsx";
import { getSwrCache, setSwrCache } from "../../utils/swrCache.js";

const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const customerTokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;

const isEligibleForOrderReview = (orderObj) => {
  const status = String(orderObj?.orderstatus || orderObj?.orderStatus || "")
    .trim()
    .toLowerCase();
  const payment = String(orderObj?.paymentstatus || orderObj?.paymentStatus || "")
    .trim()
    .toLowerCase();
  return (status === "completed" || status === "delivered") && payment === "paid";
};

const getOrderTypeComponentIcon = (orderType) => {
  const norm = String(orderType || "").toLowerCase().replace(/[-\s_]/g, "");
  switch (norm) {
    case "dinein":
      return <TableRestaurantIcon fontSize="medium" />;
    case "pickup":
      return <TakeoutDiningIcon fontSize="medium" />;
    case "delivery":
      return <DeliveryDiningIcon fontSize="medium" />;
    case "takeaway":
      return <ShoppingBagOutlinedIcon fontSize="medium" />;
    default:
      return <RestaurantIcon fontSize="medium" />;
  }
};

/**
 * Modern Skeleton Shimmer for Order Details
 * Replaces the spinner with animated cards mirroring the actual layout
 */
const OrderDetailsShimmer = () => (
  <div className="order-details-container order-details-shimmer">
    {/* Header Grid Shimmer */}
    <div className="order-details-header-grid">
      <div className="order-details-nav-header">
        <div className="shimmer-line order-title-shimmer" />
        <div className="shimmer-pill order-btn-shimmer" />
      </div>
      <div className="order-details-side-header">
        <div className="shimmer-line order-side-title-shimmer" />
      </div>
    </div>

    {/* Content Grid Shimmer */}
    <div className="order-details-content-grid">
      {/* Left Column Shimmer */}
      <div className="details-main-column">
        {/* Overview Card Shimmer */}
        <div className="detail-card shimmer-card overview-shimmer">
          <div className="shimmer-accent-bar" />
          <div className="shimmer-header-row">
            <div className="shimmer-badges-row">
              <div className="shimmer-pill status-pill-shimmer" />
              <div className="shimmer-pill payment-pill-shimmer" />
            </div>
            <div className="shimmer-line date-shimmer" />
          </div>
          <div className="shimmer-grid">
            {[1, 2, 3].map((i) => (
              <div key={i} className="shimmer-info-row">
                <div className="shimmer-icon-box" />
                <div className="shimmer-text-col">
                  <div className="shimmer-line text-val" />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Items Card Shimmer */}
        <div className="order-details-section shimmer-section">
          <div className="section-header-outside shimmer-section-header">
            <div className="shimmer-line header-title" />
            <div className="shimmer-pill count-pill" />
          </div>
          <div className="detail-card shimmer-card items-shimmer">
            <div className="shimmer-accent-bar primary" />
            <div className="shimmer-items-list">
              {[1, 2, 3].map((i) => (
                <div key={i} className="shimmer-product-row">
                  <div className="shimmer-dot" />
                  <div className="shimmer-product-meta">
                    <div className="shimmer-line product-name" />
                    <div className="shimmer-line product-price" />
                  </div>
                  <div className="shimmer-pill qty-pill" />
                  <div className="shimmer-line total-price" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Right Column Shimmer */}
      <div className="details-side-column">
        {/* Bill Summary Card Shimmer */}
        <div className="order-details-section shimmer-section">
          <div className="section-header-outside shimmer-section-header">
            <div className="shimmer-line header-title" />
          </div>
          <div className="detail-card shimmer-card bill-shimmer">
            <div className="shimmer-accent-bar green" />
            <div className="shimmer-bill-rows">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="shimmer-bill-row">
                  <div className="shimmer-line bill-label" />
                  <div className="shimmer-line bill-val" />
                </div>
              ))}
              <div className="shimmer-divider" />
              <div className="shimmer-bill-row total-row">
                <div className="shimmer-line total-label" />
                <div className="shimmer-line total-val" />
              </div>
            </div>
          </div>
        </div>

        {/* Invoice Button Shimmer */}
        <div className="shimmer-button-full" />
      </div>
    </div>
  </div>
);

const OrderDetails = ({ orderId, onBack }) => {
  const navigate = useNavigate();
  const { translations = {}, isRtl } = useLanguage();
  const { showSnackbar } = useSnackbar();

  const cacheKey = orderId ? `orderDetail:${orderId}` : "";
  const cachedOrder = cacheKey ? getSwrCache(cacheKey) : undefined;
  const [order, setOrder] = useState(cachedOrder || null);
  const [loading, setLoading] = useState(!cachedOrder);
  const [refreshing, setRefreshing] = useState(false);
  const loadedOrderIdRef = useRef(cachedOrder ? orderId : null);
  const [isInvoicePrinting, setIsInvoicePrinting] = useState(false);

  // Modals state
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isReviewModalOpen, setIsReviewModalOpen] = useState(false);
  const [isEditReview, setIsEditReview] = useState(false);
  const [isDeleteReviewModalOpen, setIsDeleteReviewModalOpen] = useState(false);
  const [isDeletingReview, setIsDeletingReview] = useState(false);
  const [isWaiterModalOpen, setIsWaiterModalOpen] = useState(false);
  const [isPayBillModalOpen, setIsPayBillModalOpen] = useState(false);
  const [isVerifyingPayReturn, setIsVerifyingPayReturn] = useState(false);

  // Settings resolved from backend customer DB DateTime settings with localStorage fallback
  const storedDateFormat = localStorage.getItem("DateFormat") || "DD/MM/YYYY";
  const storedTimeFormat = localStorage.getItem("TimeFormat") || "hh:mm A";
  const storedTimeZone = localStorage.getItem("TimeZone") || "Asia/Kolkata";
  const dateFormat = order?.dateTimeSettings?.dateformat || storedDateFormat;
  const timeFormat = order?.dateTimeSettings?.timeformat || storedTimeFormat;
  const timeZone = order?.dateTimeSettings?.timezone || storedTimeZone;

  const handleDeleteReview = async () => {
    if (!order?.review?._id) return;

    setIsDeletingReview(true);
    try {
      const response = await fetch(
        `${adminPanelBackendPath}/Website/Order/DeleteOrderReview/${order._id}/${order.ownerid}/${order.review._id}`,
        {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            "x-user": "admin",
          },
        }
      );

      const data = await response.json().catch(() => null);
      if (HandleUnauthorized(data)) {
        setIsDeletingReview(false);
        return;
      }
      if (response.ok) {
        showSnackbar(
          translations.yourreviewdeleted,
          "success"
        );
        setOrder((prev) => (prev ? { ...prev, review: null } : prev));
        setIsDeleteReviewModalOpen(false);
      } else {
        const err = data.message || translations.failedtodeletereview;
        showSnackbar(err, "error");
      }
    } catch (err) {
      console.error("Error deleting review:", err);
      showSnackbar(translations.somethingWentWrong, "error");
    } finally {
      setIsDeletingReview(false);
    }
  };

  const fetchOrderReview = useCallback(
    async (currentOrderId) => {
      try {
        const response = await fetch(
          `${adminPanelBackendPath}/Website/Order/GetOrderReview/${currentOrderId}`,
          {
            method: "GET",
            headers: {
              "Content-Type": "application/json",
              "x-user": "customer",
            },
          }
        );
        const data = await response.json();
        if (response.ok && data) {
          setOrder((prev) => {
            if (!prev) return prev;
            const updated = { ...prev, review: data };
            if (cacheKey) setSwrCache(cacheKey, updated);
            return updated;
          });
        }
      } catch (err) {
        console.error("Error fetching order review:", err);
      }
    },
    [cacheKey]
  );

  const fetchOrderDetail = useCallback(async () => {
    if (!orderId) return;
    const cached = cacheKey ? getSwrCache(cacheKey) : undefined;
    if (loadedOrderIdRef.current !== orderId) {
      setOrder(cached || null);
      setLoading(!cached);
    } else if (!cached) {
      setLoading(true);
    }

    try {
      const response = await fetch(
        `${adminPanelBackendPath}/Website/Order/GetOrderByOrderNo/${orderId}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "x-user": "customer",
          },
        }
      );

      const data = await response.json().catch(() => null);
      if (HandleUnauthorized(data)) {
        setLoading(false);
        return;
      }
      if (response.ok && data) {
        const rawSourceItems =
          Array.isArray(data.items) && data.items.length > 0
            ? data.items
            : Array.isArray(data.kotDetails) && data.kotDetails.length > 0
              ? data.kotDetails.flatMap((k) => k.kotItems || [])
              : [];
        const rawItems = consolidateOrderItems(rawSourceItems, data.decimal || 2);
        data.items = rawItems;
        const isOrderCancelled = String(data.orderstatus || data.orderStatus || "").toLowerCase() === "cancelled";
        const isOrderPaid = String(data.paymentstatus || data.paymentStatus || "").toLowerCase() === "paid" || String(data.paymentstatus || data.paymentStatus || "").toLowerCase() === "refunded";
        const hasItems = Array.isArray(rawItems) && rawItems.length > 0;
        const hasNonCancelledItems =
          hasItems && rawItems.some((it) => !isItemCancelled(it));

        let calculatedSubtotal = 0;
        if (hasItems) {
          rawItems.forEach((item) => {
            if (!isOrderCancelled && !isOrderPaid && isItemCancelled(item)) return;
            const addonMult = getOrderItemAddonMultiplier(item);
            calculatedSubtotal += getOrderItemBaseAmount(item);
            if (item.addons && item.addons.length > 0) {
              item.addons.forEach((addon) => {
                calculatedSubtotal +=
                  (parseFloat(addon.addonprice || addon.price) || 0) * addonMult;
              });
            }
          });
        }

        const serverSubtotal =
          data.subtotalprice !== undefined &&
            data.subtotalprice !== null &&
            !isNaN(parseFloat(data.subtotalprice))
            ? parseFloat(data.subtotalprice)
            : null;

        let effectiveSubtotal;
        if (!isOrderCancelled && !isOrderPaid && !hasNonCancelledItems && hasItems) {
          effectiveSubtotal = 0;
        } else if (
          serverSubtotal !== null &&
          (serverSubtotal > 0 || !hasItems)
        ) {
          effectiveSubtotal = serverSubtotal;
        } else {
          effectiveSubtotal =
            calculatedSubtotal > 0
              ? calculatedSubtotal
              : serverSubtotal !== null
                ? serverSubtotal
                : 0;
        }

        const formattedProducts = rawItems.map((item) => {
          const hasAddons = Array.isArray(item.addons) && item.addons.length > 0;
          const addonsForProduct = hasAddons ? item.addons : [];
          const itemQty = item.qty || item.quantity || 1;
          const isWeighted = isWeightedOrderItem(item);
          const addonMult = getOrderItemAddonMultiplier(item);
          const cancelled = isItemCancelled(item);
          const baseAmount = getOrderItemBaseAmount(item);
          const addonsAmount = addonsForProduct.reduce((sum, addon) => {
            const addonPrice = parseFloat(addon.addonprice || addon.price) || 0;
            return sum + addonPrice * addonMult;
          }, 0);
          const regularItemTotal = baseAmount + addonsAmount;
          const isOrderPaid = String(data.paymentstatus || data.paymentStatus || "").toLowerCase() === "paid" || String(data.paymentstatus || data.paymentStatus || "").toLowerCase() === "refunded";
          const itemAmount = (isOrderCancelled || isOrderPaid)
            ? (item.amount !== undefined && Number(item.amount) > 0 ? Number(item.amount) : regularItemTotal)
            : (cancelled ? 0 : (item.amount !== undefined && item.amount !== null ? Number(item.amount) : regularItemTotal));

          const cancelReason =
            item.cancelreason ||
            item.cancelReason ||
            item.reason ||
            "";
          const cancelledBy =
            item.cancelledby ||
            item.cancelledBy ||
            "";
          const cancelledAt =
            item.cancelledat ||
            item.cancelledtime ||
            item.cancelledTime ||
            item.cancelledAt ||
            null;

          let rawBundleItems =
            Array.isArray(item.bundleItems) && item.bundleItems.length > 0
              ? item.bundleItems
              : Array.isArray(item.bundleitems) && item.bundleitems.length > 0
                ? item.bundleitems
                : Array.isArray(item.items) && item.items.length > 0
                  ? item.items
                  : [];

          if (rawBundleItems.length === 0 && Array.isArray(data.kotDetails)) {
            for (const kot of data.kotDetails) {
              const foundKotItem = (kot.kotItems || []).find(
                (ki) =>
                  (ki._id && item._id && String(ki._id) === String(item._id)) ||
                  (ki.itemid &&
                    item.itemid &&
                    String(ki.itemid) === String(item.itemid) &&
                    (ki.itemname || ki.name) === (item.itemname || item.name)) ||
                  (ki.itemname &&
                    item.itemname &&
                    String(ki.itemname).trim().toLowerCase() ===
                    String(item.itemname).trim().toLowerCase())
              );
              const kotBundleItems =
                Array.isArray(foundKotItem?.bundleItems) &&
                  foundKotItem.bundleItems.length > 0
                  ? foundKotItem.bundleItems
                  : Array.isArray(foundKotItem?.bundleitems) &&
                    foundKotItem.bundleitems.length > 0
                    ? foundKotItem.bundleitems
                    : [];
              if (kotBundleItems.length > 0) {
                rawBundleItems = kotBundleItems;
                break;
              }
            }
          }

          const isUnlimitedMeal = Boolean(
            String(item.bundletype || item.bundleType || "").trim().toLowerCase() === "unlimited" ||
            item.isUnlimited ||
            item.isunlimited ||
            rawBundleItems.some((bi) => Boolean(bi.isunlimited ?? bi.isUnlimited))
          );

          const isDeal = Boolean(
            item.isDeal ||
            item.isdeal ||
            item.bundletype ||
            item.bundleType ||
            isUnlimitedMeal ||
            rawBundleItems.length > 0
          );

          const bundletype =
            item.bundletype ||
            item.bundleType ||
            (isDeal
              ? isUnlimitedMeal
                ? "Unlimited"
                : rawBundleItems.length > 0
                  ? "Combo"
                  : "Deal"
              : null);

          const bundleItems = rawBundleItems.map((bi) => ({
            itemid: bi.itemid,
            itemname: bi.itemname || bi.name || "",
            qty: bi.qty || bi.quantity || 1,
            isunlimited: Boolean(
              bi.isunlimited ??
              bi.isUnlimited ??
              (isUnlimitedMeal && bi.isunlimited !== false && bi.isUnlimited !== false)
            ),
          }));

          return {
            productname: item.itemname || item.name,
            quantity: itemQty,
            price: item.price,
            amount: itemAmount,
            pricingMode: isWeighted ? "weight" : "fixed",
            weightUnit: item.weightUnit || "kg",
            scaleEmbeddedPrice: item.scaleEmbeddedPrice ?? null,
            itemtype: item.itemtype || "Veg",
            isDeal,
            isUnlimited: isUnlimitedMeal,
            dealsbundlesid: item.dealsbundlesid != null ? Number(item.dealsbundlesid) : null,
            bundletype,
            bundleItems,
            addons: addonsForProduct.map((addon) => ({
              addonname: addon.addonname || addon.name,
              addonprice: addon.addonprice || addon.price || 0,
              amount:
                (parseFloat(addon.addonprice || addon.price) || 0) * addonMult,
            })),
            specialInstructions: item.specialInstructions || "",
            itemstatus: item.itemStatus || item.itemstatus || item.status,
            cancelreason: cancelReason,
            cancelledby: cancelledBy,
            cancelledat: cancelledAt,
            cancelledAtDateTimeFormatted: item.cancelledAtDateTimeFormatted || "",
            appliedTaxes: (!isOrderCancelled && !isOrderPaid && cancelled) ? [] : item.appliedTaxes || item.taxes || [],
          };
        });

        const serverDiscountAmt = Number(data.discountAmount ?? data.coupon?.discountamount ?? 0);
        const serverMembershipObj = data.membership || null;
        const serverMembershipDiscountAmt =
          Number(
            data.membershipDiscountAmount ??
            ((Number(serverMembershipObj?.discountamount || 0) +
              Number(serverMembershipObj?.allowanceSavings || 0)) ||
              0)
          ) || 0;
        const serverLoyaltyDiscountAmt =
          Number(data.loyaltyPointsDiscount ?? data.loyalty?.discountAmount ?? 0) || 0;
        const netEffectiveSubtotal = Math.max(
          0,
          effectiveSubtotal - serverDiscountAmt - serverMembershipDiscountAmt - serverLoyaltyDiscountAmt
        );

        const rawAdditionalCharges = (data.additionalCharges || []).map((c) => {
          const chg = c.toObject ? c.toObject() : { ...c };
          if (chg.amount != null && !isNaN(parseFloat(chg.amount))) {
            chg.amount = parseFloat(Number(chg.amount).toFixed(data.decimal || 2));
          } else if (chg.chargetype === "percentage" && chg.chargevalue) {
            chg.amount = parseFloat(
              (
                (netEffectiveSubtotal * parseFloat(chg.chargevalue)) /
                100
              ).toFixed(data.decimal || 2)
            );
          } else {
            chg.amount = parseFloat(Number(chg.amount || 0).toFixed(data.decimal || 2));
          }
          return chg;
        });

        const beforeTaxAmt = rawAdditionalCharges
          .filter((c) => c.applicationtiming === "before_tax")
          .reduce((s, c) => s + (parseFloat(c.amount) || 0), 0);
        const afterTaxAmt = rawAdditionalCharges
          .filter((c) => c.applicationtiming === "after_tax")
          .concat(data.specialDayCharges || [])
          .reduce((s, c) => s + (parseFloat(c.amount) || 0), 0);
        const roundAmt = Number(
          data.roundoff?.roundedAmount ?? data.roundoffAmount ?? 0
        );

        const taxBaseForInit = netEffectiveSubtotal + beforeTaxAmt;
        const subtotalMatchesServer =
          serverSubtotal === null ||
          Math.abs(serverSubtotal - effectiveSubtotal) < 0.01;
        const allTaxesList =
          Array.isArray(data.taxes) && data.taxes.length > 0
            ? data.taxes
            : [
              ...(data.branchTaxes || []),
              ...(data.orderTypeTaxes || []),
              ...(data.itemTaxes || []),
            ];
        const validTaxesMap = new Map();
        allTaxesList.forEach((t) => {
          if (
            !t ||
            !t.taxname ||
            String(t.taxcomputation ?? "exclusive").toLowerCase() ===
            "inclusive"
          )
            return;
          const key = t.taxid ?? t.taxname;
          if (!validTaxesMap.has(key)) {
            validTaxesMap.set(key, t);
          }
        });

        const taxDecimals = Number.isFinite(Number(data.decimal)) ? Number(data.decimal) : 2;
        let computedTotalTax = 0;
        const formattedTaxes = Array.from(validTaxesMap.values()).map((t) => {
          const taxObj = { ...t };
          const r = Number(taxObj.price ?? taxObj.rate ?? 0);
          const isP =
            String(taxObj.taxtype ?? "percentage").toLowerCase() ===
            "percentage";
          const serverTaxVal = taxObj.calculatedAmount ?? taxObj.amount;
          let amt;
          if (!isOrderCancelled && !isOrderPaid && !hasNonCancelledItems && hasItems) {
            amt = 0;
          } else if (
            subtotalMatchesServer &&
            serverTaxVal != null &&
            !isNaN(Number(serverTaxVal))
          ) {
            amt = Number(serverTaxVal);
          } else if (isP) {
            amt = parseFloat(((taxBaseForInit * r) / 100).toFixed(taxDecimals));
          } else {
            const tKey =
              taxObj.taxid != null
                ? String(taxObj.taxid)
                : String(taxObj.taxname);
            const isBranchTax =
              taxObj.taxLevel === "branch" ||
              (data.branchTaxes || []).some(
                (x) =>
                  (x.taxid != null ? String(x.taxid) : String(x.taxname)) ===
                  tKey
              );
            const isApplyAll =
              String(data.taxApplicationMode || "apply_all").toLowerCase() ===
              "apply_all";
            let units = 0;
            (data.items || []).forEach((it) => {
              if (!isOrderCancelled && !isOrderPaid && isItemCancelled(it)) return;
              const itTaxes = it.appliedTaxes?.length
                ? it.appliedTaxes
                : it.taxes || [];
              const hasDirect = itTaxes.some(
                (x) =>
                  (x.taxid != null ? String(x.taxid) : String(x.taxname)) ===
                  tKey
              );
              if (hasDirect || (isBranchTax && isApplyAll)) {
                units += Number(it.qty ?? it.quantity) || 1;
              }
            });
            if (units > 0) {
              amt = r * units;
            } else if (
              taxObj.calculatedAmount != null &&
              Number(taxObj.calculatedAmount) > 0 &&
              (isOrderCancelled || hasNonCancelledItems)
            ) {
              amt = Number(taxObj.calculatedAmount);
            } else {
              amt = 0;
            }
          }
          taxObj.calculatedAmount = amt;
          computedTotalTax += amt;
          return taxObj;
        });

        const serverTax =
          data.totaltax !== undefined &&
            data.totaltax !== null &&
            !isNaN(parseFloat(data.totaltax))
            ? parseFloat(data.totaltax)
            : null;

        let finalTax;
        if (!isOrderCancelled && !hasNonCancelledItems && hasItems) {
          finalTax = 0;
        } else if (
          serverTax !== null &&
          (serverSubtotal === null ||
            Math.abs(serverSubtotal - effectiveSubtotal) < 0.01)
        ) {
          finalTax = serverTax;
        } else {
          finalTax = computedTotalTax;
        }

        const serverTotalPrice =
          data.totalprice !== undefined &&
            data.totalprice !== null &&
            !isNaN(parseFloat(data.totalprice))
            ? parseFloat(data.totalprice)
            : null;

        const computedGrandTotal =
          netEffectiveSubtotal +
          beforeTaxAmt +
          finalTax +
          afterTaxAmt +
          roundAmt;

        let finalTotalPrice;
        if (!isOrderCancelled && !isOrderPaid && !hasNonCancelledItems && hasItems) {
          finalTotalPrice = serverTotalPrice !== null ? serverTotalPrice : 0;
        } else if (
          serverTotalPrice !== null &&
          (serverSubtotal === null ||
            Math.abs(serverSubtotal - effectiveSubtotal) < 0.01)
        ) {
          finalTotalPrice = serverTotalPrice;
        } else {
          finalTotalPrice = computedGrandTotal;
        }

        const customerFirstName = data.customer?.firstName || "";
        const customerLastName = data.customer?.lastName || "";
        const customerName = `${customerFirstName} ${customerLastName}`.trim();
        const customerPhone = data.customer?.phone || "";
        const customerEmail = data.customer?.email || "";

        let tableno = data.tableno;
        let areaname = data.areaname;
        if (!tableno || !areaname) {
          const areaDetails = data.areatabledetails;
          if (Array.isArray(areaDetails) && areaDetails.length > 0) {
            const firstArea = areaDetails[0];
            const tables = firstArea?.tables || [];
            if (tables.length > 0) {
              tableno = tableno || tables[0].tableno;
              areaname = areaname || firstArea.areaname;
            }
          }
        }

        const formattedOrder = {
          ...data,
          cancelreason: data.cancelreason || data.cancelReason || "",
          cancelledby: data.cancelledby || data.cancelledBy || "",
          cancelledat:
            data.cancelledat ||
            data.cancelledtime ||
            data.cancelledTime ||
            data.cancelledAt ||
            null,
          tableno: tableno || null,
          areaname: areaname || null,
          products: formattedProducts,
          additionalCharges: rawAdditionalCharges,
          subtotalprice: effectiveSubtotal,
          taxes: formattedTaxes,
          totaltax: finalTax,
          totalprice: finalTotalPrice,
          refundAmount: Number(data.refundAmount) || 0,
          refundDetails: Array.isArray(data.refundDetails) ? data.refundDetails : [],
          customerPhone: customerPhone || null,
          customerEmail: customerEmail || null,
          customerName: customerName || null,
        };

        loadedOrderIdRef.current = orderId;
        if (cacheKey) setSwrCache(cacheKey, formattedOrder);
        setOrder(formattedOrder);
        if (isEligibleForOrderReview(formattedOrder)) {
          await fetchOrderReview(data._id);
        }
      } else {
        showSnackbar(
          translations.orderdetilsnotfound,
          "error"
        );
        if (!cached) setOrder(null);
      }
    } catch (err) {
      console.error("Error fetching order detail:", err);
      showSnackbar(
        translations.orderdetilsnotfound,
        "error"
      );
      if (!cached) setOrder(null);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [orderId, cacheKey, fetchOrderReview, showSnackbar, translations]);

  useEffect(() => {
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) fetchOrderDetail();
    });
    return () => {
      cancelled = true;
    };
  }, [fetchOrderDetail]);

  const handlePrintInvoice = async () => {
    if (!order) {
      showSnackbar(
        translations.cannotdownloadinvoice,
        "error"
      );
      return;
    }
    setIsInvoicePrinting(true);
    try {
      const orderToDownload = {
        ...order,
        businessname: order.businessname,
        logourl: order.logourl,
        logobase64: order.logobase64,
        branchdetails: order.branchdetails,
      };
      await downloadOrderInvoicePDF(
        orderToDownload,
        dateFormat,
        timeFormat,
        timeZone,
        translations
      );
      showSnackbar(
        translations.invoicepdfsaved ||
        translations.invoicepdfgenerated,
        "success"
      );
    } catch (err) {
      console.error("Error generating invoice:", err);
      showSnackbar(
        translations.failedtogenerateinvoice,
        "error"
      );
    } finally {
      setIsInvoicePrinting(false);
    }
  };

  const canAddMoreItems = useMemo(() => {
    if (!order || !order.orderno) return false;
    const status = String(order.orderstatus || "").toLowerCase();
    const payment = String(order.paymentstatus || "").toLowerCase();
    const isCompleted = status === "completed" || status === "delivered";
    const isCancelled = status === "cancelled";
    const isPaid = payment === "paid";
    const isDineIn = isDineInOrderType(order.ordertype);
    return !isCompleted && !isCancelled && !isPaid && isDineIn;
  }, [order]);

  const handleAddMoreItems = () => {
    if (!order || !order.orderno) return;
    try {
      localStorage.setItem("currentOrderId", String(order._id));
      localStorage.setItem("currentOrderNo", String(order.orderno));
      if (order.ordertype) {
        localStorage.setItem("orderType", order.ordertype);
        localStorage.setItem(
          "selectedOrderType",
          JSON.stringify({ ordertypename: order.ordertype })
        );
      }
      if (order.branchid) {
        localStorage.setItem("selectedBranchid", String(order.branchid));
      }
      if (Array.isArray(order.areatabledetails)) {
        for (const area of order.areatabledetails) {
          if (Array.isArray(area?.tables) && area.tables.length > 0) {
            const firstTable = area.tables[0];
            if (firstTable.tableno) {
              localStorage.removeItem("selectedTable");
              localStorage.setItem("selectedTableNo", String(firstTable.tableno));
            }
            if (firstTable._id || firstTable.tableid) {
              localStorage.setItem(
                "selectedTableId",
                String(firstTable._id || firstTable.tableid)
              );
            }
            window.dispatchEvent(
              new CustomEvent("tableChange", {
                detail: {
                  tableNo: String(firstTable.tableno),
                  tableId: String(firstTable._id || firstTable.tableid),
                },
              })
            );
            break;
          }
        }
      }
      if (typeof showSnackbar === "function") {
        showSnackbar(
          `${translations.addingmoreitems} #${order.orderno}`,
          "info"
        );
      }
      navigate("/menu");
    } catch (err) {
      console.error("Failed to set order update session:", err);
    }
  };

  const hasTableDetails = useMemo(() => {
    const areas = order?.areatabledetails;
    if (!Array.isArray(areas) || areas.length === 0) return false;
    return areas.some(
      (area) => Array.isArray(area?.tables) && area.tables.length > 0
    );
  }, [order]);

  const firstTableInfo = useMemo(() => {
    let tNo = order?.tableno;
    let tId = order?.tableid;
    if (!tNo && Array.isArray(order?.areatabledetails)) {
      for (const a of order.areatabledetails) {
        if (Array.isArray(a?.tables) && a.tables.length > 0) {
          tNo = a.tables[0].tableno;
          tId = a.tables[0]._id || a.tables[0].tableid;
          break;
        }
      }
    }
    return { tableNo: tNo, tableId: tId };
  }, [order]);

  const locationDetails = useMemo(() => normalizeLocationDetails(order), [order]);

  const showLocationDetails = useMemo(
    () => Boolean(locationDetails) && isDeliveryOrderType(order?.ordertype),
    [locationDetails, order?.ordertype]
  );

  const canPayOrderBill = useMemo(() => {
    if (!order || !order._id) return false;
    const status = String(order.orderstatus || order.orderStatus || "").trim().toLowerCase();
    const payment = String(order.paymentstatus || order.paymentStatus || "").trim().toLowerCase();
    const isCompleted = status === "completed" || status === "complete";
    if (!isCompleted || payment === "paid" || payment === "refunded" || payment === "refund") return false;
    const hasToken = typeof localStorage !== "undefined" && customerTokenName
      ? Boolean(localStorage.getItem(customerTokenName))
      : false;
    return hasToken;
  }, [order]);

  const showReviewAndInvoiceActions = useMemo(
    () => isEligibleForOrderReview(order),
    [order]
  );

  useEffect(() => {
    if (typeof window === "undefined" || !order?.branchid || !orderId) return undefined;
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get("payment_status");
    const txn = params.get("txn");
    const sessionId = params.get("session_id");
    const tokenParam = params.get("token");
    if (!paymentStatus) return undefined;

    if (paymentStatus === "cancel") {
      showSnackbar(translations.paymentcancelled, "warning");
      navigate(`/orderdetails/${orderId}`, { replace: true });
      return undefined;
    }
    if (paymentStatus === "success" && (txn || sessionId || tokenParam)) {
      let cancelled = false;
      const token = customerTokenName ? localStorage.getItem(customerTokenName) : null;
      (async () => {
        await Promise.resolve();
        if (cancelled) return;
        setIsVerifyingPayReturn(true);
        try {
          const r = await fetch(`${adminPanelBackendPath}/Website/Order/VerifyPaymentAndComplete`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-user": "admin",
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify({
              branchid: order.branchid,
              transactionRef: txn || "",
              sessionId: sessionId || "",
              token: tokenParam || "",
            }),
          });
          const d = await r.json().catch(() => ({}));
          if (cancelled) return;
          if (r.ok) {
            showSnackbar(translations.ordersettledsuccessfully, "success");
            fetchOrderDetail();
          } else {
            showSnackbar(d?.message || translations.paymentfailed, "error");
          }
          navigate(`/orderdetails/${orderId}`, { replace: true });
        } catch {
          if (!cancelled) {
            showSnackbar(translations.paymentfailed, "error");
            navigate(`/orderdetails/${orderId}`, { replace: true });
          }
        } finally {
          if (!cancelled) setIsVerifyingPayReturn(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }
    return undefined;
  }, [order?.branchid, orderId, navigate, showSnackbar, fetchOrderDetail, translations.paymentcancelled, translations.paymentfailed, translations.ordersettledsuccessfully]);

  const beforeTaxCharges = useMemo(() => {
    return (order?.additionalCharges || [])
      .concat(order?.specialDayCharges || [])
      .filter((c) => c.applicationtiming === "before_tax");
  }, [order]);

  const afterTaxCharges = useMemo(() => {
    return (order?.additionalCharges || [])
      .concat(order?.specialDayCharges || [])
      .filter((c) => c.applicationtiming === "after_tax");
  }, [order]);

  const roundoffAmount = Number(
    order?.roundoff?.roundedAmount ?? order?.roundoffAmount ?? 0
  );
  const showRoundoff = order?.roundoff?.status || roundoffAmount !== 0;

  if (loading && !refreshing) {
    return <OrderDetailsShimmer />;
  }

  if (!order) {
    return (
      <div className={`order-details-container ${isRtl ? "is-rtl" : ""}`}>
        <div className="address-empty-card order-details-empty-state">
          <div className="empty-icon-wrap error">
            <CancelOutlinedIcon className="empty-icon" />
          </div>
          <h2 className="empty-title">{translations.orderdetilsnotfound}</h2>
          <p className="empty-subtitle">
            {translations.ordernotfounddesc}
          </p>
          <div className="empty-actions">
            <button
              type="button"
              className="empty-add-btn secondary"
              onClick={onBack}
            >
              <ArrowBackIcon fontSize="small" />
              <span>{translations.backtoorders}</span>
            </button>
            <button
              type="button"
              className="empty-add-btn primary"
              onClick={fetchOrderDetail}
            >
              <RefreshIcon fontSize="small" />
              <span>{translations.taptoretry}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const statusColor = getOrderStatusColor(order.orderstatus);
  const paymentColor = getPaymentStatusColor(order.paymentstatus);
  const isOrderCancelled =
    String(order.orderstatus || "").toLowerCase() === "cancelled";

  return (
    <div className={`order-details-container ${isRtl ? "is-rtl" : ""}`}>
      {/* Header Grid: Synchronized top row across both columns */}
      <div className="order-details-header-grid">
        <div className="order-details-nav-header">
          <div className="header-order-title">
            <h2>
              {translations.orderno} #{order.orderno}
            </h2>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="history-btn"
              onClick={() => setIsHistoryModalOpen(true)}
              title={translations.orderstatushistory}
            >
              <HistoryIcon fontSize="small" />
              <span>{translations.orderstatushistory}</span>
            </button>
          </div>
        </div>

        <div className="order-details-side-header">
          <div className="section-header-outside">
            <div className="section-header-left">
              <AccountBalanceWalletOutlinedIcon className="section-header-icon" />
              <h3>{translations.billdetails}</h3>
            </div>
          </div>
        </div>
      </div>

      <div className="order-details-content-grid">
        {/* Left Column: Status, Items & Tables */}
        <div className="details-main-column">
          {/* Top Status & Meta Card */}
          <div className="detail-card overview-card">
            <div className="card-top-accent green" />
            <div className="overview-card-header">
              <div className="overview-badges-wrap">
                <span
                  className="status-badge"
                  style={{
                    backgroundColor: `${statusColor}18`,
                    color: statusColor,
                    borderColor: `${statusColor}40`,
                  }}
                >
                  <OrderStatusIcon status={order.orderstatus} fontSize="inherit" />
                  <span>
                    {translations[order.orderstatus] ||
                      translations[String(order.orderstatus || "").trim().toLowerCase()] ||
                      order.orderstatus}
                  </span>
                </span>

                <span
                  className="payment-badge"
                  style={{
                    backgroundColor: `${paymentColor}18`,
                    color: paymentColor,
                    borderColor: `${paymentColor}40`,
                  }}
                >
                  <PaymentsOutlinedIcon fontSize="inherit" />
                  <span>
                    {translations[order.paymentstatus] ||
                      translations[String(order.paymentstatus || "").trim().toLowerCase()] ||
                      order.paymentstatus}
                  </span>
                </span>
              </div>

              <div className="overview-header-date">
                <CalendarMonthOutlinedIcon fontSize="small" />
                <span>
                  {order.createdAtDateTimeFormatted ||
                    formatOrderDateTime(
                      order.createdAt,
                      dateFormat,
                      timeFormat,
                      timeZone
                    )}
                </span>
              </div>
            </div>

            <div className="overview-card-body">
              <div className="overview-info-grid">
                <div className="info-row">
                  <div className="info-icon-wrap primary">
                    <StorefrontIcon fontSize="small" />
                  </div>
                  <div className="info-text">
                    <span>{order.businessname}</span>
                  </div>
                </div>

                <div className="info-row">
                  <div className="info-icon-wrap secondary">
                    <LocationOnOutlinedIcon fontSize="small" />
                  </div>
                  <div className="info-text">
                    <span>{order.branchname}</span>
                  </div>
                </div>

                {order.ordertype && (
                  <div className="info-row">
                    <div
                      className="info-icon-wrap"
                      style={{
                        backgroundColor: `${getOrderTypeBackgroundColor(order.ordertype)}18`,
                        color: getOrderTypeBackgroundColor(order.ordertype),
                      }}
                    >
                      {getOrderTypeComponentIcon(order.ordertype)}
                    </div>
                    <div className="info-text">
                      <span>
                        {translations[order.ordertype] ||
                          translations[String(order.ordertype || "").trim().toLowerCase()] ||
                          order.ordertype}
                      </span>
                    </div>
                  </div>
                )}

                {order.paymentmethod && (
                  <div className="info-row">
                    <div className="info-icon-wrap teal">
                      <PaymentsOutlinedIcon fontSize="small" />
                    </div>
                    <div className="info-text payment-method-info-text">
                      <div className="payment-method-top">
                        <span>
                          {translations[String(order.paymentmethod).toLowerCase()] ||
                            translations[order.paymentmethod] ||
                            order.paymentmethod}
                        </span>
                        {order.paymentProvider && (
                          <span className="payment-provider-pill">
                            {translations[String(order.paymentProvider).toLowerCase()] ||
                              order.paymentProvider}
                          </span>
                        )}
                      </div>
                      {order.paymentTransactionRef && (
                        <span className="payment-txn-ref">
                          {order.paymentTransactionRef}
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Table Details Card (Dine-in) */}
          {hasTableDetails && (
            <div className="order-details-section table-details-section">
              <div className="section-header-outside">
                <div className="section-header-left">
                  <TableRestaurantIcon className="section-header-icon teal" />
                  <h3>{translations.tabledetails}</h3>
                </div>
                {order?.orderstatus?.toLowerCase() !== "cancelled" &&
                  order?.orderstatus?.toLowerCase() !== "complete" &&
                  order?.orderstatus?.toLowerCase() !== "completed" &&
                  firstTableInfo?.tableNo && (
                    <button
                      type="button"
                      className="call-waiter-header-btn"
                      onClick={() => setIsWaiterModalOpen(true)}
                    >
                      <RoomServiceIcon fontSize="inherit" />
                      <span>{translations.callwaiter}</span>
                    </button>
                  )}
              </div>
              <div className="detail-card table-details-card">
                <div className="card-top-accent teal" />
                <div className="table-details-body">
                  <div className="table-areas-grid">
                    {order.areatabledetails
                      .filter(
                        (a) => Array.isArray(a?.tables) && a.tables.length > 0
                      )
                      .map((area, idx) => (
                        <div key={idx} className="table-area-card">
                          <div className="area-card-header">
                            <span className="area-title">
                              {area.areaname}
                            </span>
                          </div>
                          <div className="area-tables-list">
                            {area.tables.map((table, tIdx) => (
                              <span key={tIdx} className="table-chip">
                                <TableRestaurantIcon className="table-chip-icon" />
                                <span className="table-chip-number">
                                  {table.tableno}
                                </span>
                              </span>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Delivery Location Details Card */}
          {showLocationDetails && (
            <div className="order-details-section location-details-section">
              <div className="section-header-outside">
                <div className="section-header-left">
                  <PlaceOutlinedIcon className="section-header-icon" />
                  <h3>{translations.locationdetails}</h3>
                </div>
              </div>
              <div className="detail-card location-details-card">
                <div className="card-top-accent green" />
                <div className="location-details-content">
                  <div className="location-address-row">
                    <div
                      className="location-type-icon-wrap"
                      title={formatLocationAddressType(
                        locationDetails.addresstype,
                        translations
                      )}
                      aria-label={formatLocationAddressType(
                        locationDetails.addresstype,
                        translations
                      )}
                    >
                      {locationDetails.addresstype === "work" ? (
                        <WorkOutlineOutlinedIcon className="location-type-icon" />
                      ) : locationDetails.addresstype === "other" ? (
                        <PlaceOutlinedIcon className="location-type-icon" />
                      ) : (
                        <HomeOutlinedIcon className="location-type-icon" />
                      )}
                    </div>
                    <p className="address-full-line">
                      {formatLocationDetailsLine(locationDetails)}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Order-Level Cancellation Details (shown when entire order is cancelled) */}
          {isOrderCancelled && (
            <div className="order-details-section order-cancellation-section">
              <div className="section-header-outside">
                <div className="section-header-left">
                  <CancelOutlinedIcon className="section-header-icon red" />
                  <h3>
                    {translations.cancellationdetails}
                  </h3>
                </div>
              </div>
              <div className="detail-card order-cancellation-card">
                <div className="card-top-accent red" />
                <div className="cancellation-card-body">
                  <div className="cancellation-card">
                    <div className="cancellation-header">
                      <div className="cancellation-title-group">
                        <div className="cancellation-icon-badge">
                          <CancelOutlinedIcon fontSize="inherit" />
                        </div>
                        <span className="cancellation-header-title">
                          {translations.cancellationdetails}
                        </span>
                      </div>
                    </div>

                    {(Boolean(order.cancelledby) ||
                      Boolean(order.cancelledat)) && (
                        <div className="cancellation-meta-container">
                          {Boolean(order.cancelledby) && (
                            <div className="cancellation-meta-badge">
                              <PersonOutlinedIcon className="cancellation-meta-icon" />
                              <span className="cancellation-meta-label">
                                {translations.cancelledby}:
                              </span>
                              <span className="cancellation-meta-value">
                                {order.cancelledby}
                              </span>
                            </div>
                          )}
                          {Boolean(order.cancelledat) && (
                            <div className="cancellation-meta-badge">
                              <AccessTimeIcon className="cancellation-meta-icon" />
                              <span className="cancellation-meta-label">
                                {translations.cancelledtime}:
                              </span>
                              <span className="cancellation-meta-value">
                                {order.cancelledAtDateTimeFormatted ||
                                  formatOrderDateTime(
                                    order.cancelledat,
                                    dateFormat,
                                    timeFormat,
                                    timeZone
                                  )}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                    <div className="cancellation-reason-container">
                      <FormatQuoteOutlinedIcon className="cancellation-quote-icon" />
                      <div className="cancellation-reason-content">
                        <span className="cancellation-reason-label">
                          {translations.cancellationreason}
                        </span>
                        <p className="cancellation-reason-text">
                          {order.cancelreason ||
                            translations.notspecified}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Item Details Card */}
          <div className="order-details-section items-details-section">
            <div className="section-header-outside">
              <div className="section-header-left">
                <ShoppingBasketOutlinedIcon className="section-header-icon" />
                <h3>{translations.itemdetails}</h3>
              </div>
              {canAddMoreItems && (
                <button
                  type="button"
                  className="inline-add-more-btn"
                  onClick={handleAddMoreItems}
                  title={translations.addmoreitems}
                  aria-label={translations.addmoreitems}
                >
                  <AddIcon fontSize="small" />
                </button>
              )}
            </div>
            <div className="detail-card items-details-card">
              <div className="card-top-accent green" />
              <div className="items-list">
                {(order.products || []).map((product, pIndex) => {
                  const cancelled = String(
                    product.itemstatus || ""
                  ).toLowerCase() === "cancelled";
                  const isVeg =
                    String(product.itemtype || "veg").toLowerCase() === "veg";
                  const isOrderPaidFlag =
                    String(order.paymentstatus || "").toLowerCase() === "paid";
                  const itemStatusText = product.itemstatus
                    ? translations[product.itemstatus] ||
                    translations[String(product.itemstatus).toLowerCase()] ||
                    product.itemstatus
                    : "";
                  const itemStatusColor = product.itemstatus
                    ? getItemStatusColor(product.itemstatus)
                    : "";

                  return (
                    <div
                      key={pIndex}
                      className={`order-product-item ${cancelled ? "is-cancelled" : ""}`}
                    >
                      <div className="product-row-top">
                        <div className="diet-dot-wrap">
                          <div
                            className={`diet-box ${isVeg ? "veg" : "non-veg"}`}
                          >
                            <div
                              className={`diet-dot ${isVeg ? "veg" : "non-veg"}`}
                            />
                          </div>
                        </div>

                        <div className="product-info-col">
                          <div className="product-title-row">
                            <span
                              className={`product-name ${cancelled ? "strikethrough" : ""}`}
                            >
                              {product.productname}
                            </span>
                            {!isOrderCancelled && !cancelled && !isOrderPaidFlag && product.itemstatus && (
                              <span
                                className="item-status-pill"
                                style={{
                                  backgroundColor: `${itemStatusColor}18`,
                                  color: itemStatusColor,
                                  borderColor: `${itemStatusColor}40`,
                                }}
                              >
                                {itemStatusText}
                              </span>
                            )}
                            {product.isDeal && (
                              <span className="order-deal-tag">
                                {product.bundletype
                                  ? translations[String(product.bundletype).toLowerCase()] || product.bundletype
                                  : translations.deal}
                              </span>
                            )}
                            {!isOrderCancelled && cancelled && (
                              <span className="cancelled-pill">
                                {translations.Cancelled}
                              </span>
                            )}
                          </div>

                          <div className="product-meta-subline">
                            <span
                              className={`item-qty-badge ${cancelled ? "is-cancelled" : ""}`}
                            >
                              <ShoppingBasketOutlinedIcon fontSize="inherit" />
                              <span>
                                {isWeightedOrderItem(product)
                                  ? formatOrderItemWeightLabel(product)
                                  : `${translations.qty}: ${product.quantity}`}
                              </span>
                            </span>
                            <span
                              className={`unit-price-sub ${cancelled ? "strikethrough" : ""}`}
                            >
                              {formatOrderPrice(product.price, order)}
                              {isWeightedOrderItem(product) ? `/${product.weightUnit || "kg"}` : ""}
                            </span>
                          </div>
                        </div>

                        <div className="product-price-col">
                          <span
                            className={`product-total-price ${cancelled ? "strikethrough" : ""}`}
                          >
                            {formatOrderPrice(product.amount, order)}
                          </span>
                        </div>
                      </div>

                      {/* Addons List */}
                      {product.addons && product.addons.length > 0 && (
                        <div className="product-addons-box">
                          <div className="addons-title">
                            <AddCircleOutlineIcon fontSize="inherit" />
                            <span>{translations.addons}</span>
                          </div>
                          <div className="addons-list">
                            {product.addons.map((addon, aIdx) => (
                              <div key={aIdx} className="addon-line">
                                <span className="addon-name">
                                  • {addon.addonname}
                                  {!isWeightedOrderItem(product) && (
                                    <span className="addon-calc">
                                      ({formatOrderPrice(addon.addonprice, order)} ×{" "}
                                      {product.quantity})
                                    </span>
                                  )}
                                </span>
                                <span className="addon-total">
                                  {formatOrderPrice(addon.amount, order)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}

                      {/* Bundle Items List for Combos / Unlimited Deals */}
                      {product.isDeal && Array.isArray(product.bundleItems) && product.bundleItems.length > 0 && (
                        <div className="product-bundle-box">
                          <div className="bundle-box-heading">
                            <span className="bundle-box-dot"></span>
                            <strong>{translations.includeditems}</strong>
                            <span className="bundle-count-pill">{product.bundleItems.length}</span>
                          </div>
                          <div className="bundle-items-flow">
                            {product.bundleItems.map((bi, biIdx) => {
                              const isItemUnlim = Boolean(bi?.isunlimited);
                              const qty = bi?.qty || bi?.quantity || 1;

                              return (
                                <div key={biIdx} className="bundle-item-row">
                                  {isItemUnlim ? (
                                    <span
                                      className="bundle-pill-qty unlimited"
                                      title={translations.unlimited}
                                    >
                                      <AllInclusiveRoundedIcon className="bundle-unlimited-icon" />
                                    </span>
                                  ) : (
                                    <span className="bundle-pill-qty">{qty}x</span>
                                  )}
                                  <span className="bundle-item-name">{bi.itemname}</span>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      {/* Special Instructions */}
                      {product.specialInstructions && (
                        <div className="product-notes-box">
                          <div className="notes-header">
                            <SpeakerNotesOutlinedIcon fontSize="inherit" />
                            <span>
                              {translations.specialinstructions}
                              :
                            </span>
                          </div>
                          <p className="notes-text">{product.specialInstructions}</p>
                        </div>
                      )}

                      {/* Item Cancellation Details (only shown when order itself is NOT cancelled, but this item was cancelled) */}
                      {!isOrderCancelled && cancelled && (
                        <div className="cancellation-card item-level">
                          <div className="cancellation-header">
                            <div className="cancellation-title-group">
                              <div className="cancellation-icon-badge">
                                <CancelOutlinedIcon fontSize="inherit" />
                              </div>
                              <span className="cancellation-header-title">
                                {translations.cancellationdetails}
                              </span>
                            </div>
                          </div>

                          {(Boolean(product.cancelledby) ||
                            Boolean(product.cancelledat)) && (
                              <div className="cancellation-meta-container">
                                {Boolean(product.cancelledby) && (
                                  <div className="cancellation-meta-badge">
                                    <PersonOutlinedIcon className="cancellation-meta-icon" />
                                    <span className="cancellation-meta-label">
                                      {translations.cancelledby}
                                      :
                                    </span>
                                    <span className="cancellation-meta-value">
                                      {product.cancelledby}
                                    </span>
                                  </div>
                                )}
                                {Boolean(product.cancelledat) && (
                                  <div className="cancellation-meta-badge">
                                    <AccessTimeIcon className="cancellation-meta-icon" />
                                    <span className="cancellation-meta-label">
                                      {translations.cancelledtime}
                                      :
                                    </span>
                                    <span className="cancellation-meta-value">
                                      {product.cancelledAtDateTimeFormatted ||
                                        formatOrderDateTime(
                                          product.cancelledat,
                                          dateFormat,
                                          timeFormat,
                                          timeZone
                                        )}
                                    </span>
                                  </div>
                                )}
                              </div>
                            )}

                          <div className="cancellation-reason-container">
                            <FormatQuoteOutlinedIcon className="cancellation-quote-icon" />
                            <div className="cancellation-reason-content">
                              <span className="cancellation-reason-label">
                                {translations.cancellationreason}
                              </span>
                              <p className="cancellation-reason-text">
                                {product.cancelreason ||
                                  translations.notspecified}
                              </p>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Bill Details, Invoice, Reviews */}
        <div className="details-side-column">
          {/* Bill Summary Card */}
          <div className="order-details-section bill-summary-section">
            {/* Mobile-only Bill Details Header (desktop header is in order-details-header-grid) */}
            <div className="section-header-outside bill-header-mobile">
              <div className="section-header-left">
                <AccountBalanceWalletOutlinedIcon className="section-header-icon" />
                <h3>{translations.billdetails}</h3>
              </div>
            </div>
            <div className="detail-card bill-summary-card">
              <div className="card-top-accent green" />

              <div className="bill-rows-container">
                {/* Subtotal */}
                <div className="bill-row subtotal-row">
                  <span className="label">
                    {translations.subtotal}
                  </span>
                  <span className="value">
                    {formatOrderPrice(order.subtotalprice, order)}
                  </span>
                </div>

                {/* Membership & Coupon Discounts (parity with Owner Panel) */}
                {(() => {
                  const orderMembership = order?.membership || null;
                  const orderMembershipDiscountAmount =
                    Number(
                      order?.membershipDiscountAmount ??
                      ((Number(orderMembership?.discountamount || 0) +
                        Number(orderMembership?.allowanceSavings || 0)) ||
                        0)
                    ) || 0;
                  const orderDiscountAmount =
                    Number(order?.discountAmount ?? order?.coupon?.discountamount ?? 0) || 0;
                  const orderLoyaltyDiscountAmount =
                    Number(order?.loyaltyPointsDiscount ?? order?.loyalty?.discountAmount ?? 0) || 0;
                  const allowSave = Number(orderMembership?.allowanceSavings || 0);
                  const planSave = Number(orderMembership?.discountamount || 0);
                  const afterMember = Math.max(
                    0,
                    (Number(order?.subtotalprice) || 0) - orderMembershipDiscountAmount
                  );
                  const netSubtotalVal = Math.max(
                    0,
                    (Number(order?.subtotalprice) || 0) -
                    orderMembershipDiscountAmount -
                    orderDiscountAmount -
                    orderLoyaltyDiscountAmount
                  );
                  const showMembershipRow = orderMembershipDiscountAmount > 0;

                  return (
                    <>
                      {showMembershipRow && (
                        <>
                          <div className="bill-row discount-row">
                            <span className="label">
                              <span>{translations.membership}</span>
                              {orderMembership?.memberCode && (
                                <span className="rate-badge bill-rate-badge-strong">
                                  ({orderMembership.badgeText || translations.vip} · {orderMembership.memberCode})
                                </span>
                              )}
                            </span>
                            <span className="value">
                              {`- ${formatOrderPrice(orderMembershipDiscountAmount, order)}`}
                            </span>
                          </div>
                          {allowSave > 0 && planSave > 0 && (
                            <div className="bill-row bill-subnote-row">
                              <span className="label">
                                {translations.freeitems}{" "}
                                {formatOrderPrice(allowSave, order)} ·{" "}
                                {translations.plan} {formatOrderPrice(planSave, order)}
                              </span>
                            </div>
                          )}
                          {orderMembershipDiscountAmount > 0 && orderDiscountAmount > 0 && (
                            <div className="bill-row bill-after-membership-row">
                              <span className="label">
                                {translations.aftermembership}
                              </span>
                              <span className="value">{formatOrderPrice(afterMember, order)}</span>
                            </div>
                          )}
                        </>
                      )}

                      {orderDiscountAmount > 0 && (
                        <div className="bill-row discount-row">
                          <span className="label">
                            <span>{translations.discount}</span>
                            {order.coupon?.couponcode && (
                              <span className="rate-badge bill-rate-badge-strong">
                                ({order.coupon.couponcode}
                                {String(order.coupon.discounttype || "").toLowerCase() === "percentage" &&
                                  Number(order.coupon.discountvalue) > 0
                                  ? ` · ${order.coupon.discountvalue}%`
                                  : ""}
                                )
                              </span>
                            )}
                          </span>
                          <span className="value">
                            - {formatOrderPrice(orderDiscountAmount, order)}
                          </span>
                        </div>
                      )}

                      {orderLoyaltyDiscountAmount > 0 && (
                        <div className="bill-row discount-row bill-loyalty-discount-row">
                          <span className="label">
                            <span>{translations.loyaltypointsdiscount}</span>
                            {order.loyalty?.pointsRedeemed > 0 && (
                              <span className="rate-badge bill-rate-badge-strong">
                                ({order.loyalty.pointsRedeemed} {translations.loyaltypointsabbr})
                              </span>
                            )}
                          </span>
                          <span className="value">
                            - {formatOrderPrice(orderLoyaltyDiscountAmount, order)}
                          </span>
                        </div>
                      )}

                      {(orderMembershipDiscountAmount > 0 || orderDiscountAmount > 0 || orderLoyaltyDiscountAmount > 0) && (
                        <div className="bill-row bill-net-subtotal-row">
                          <span className="label">{translations.netsubtotal}</span>
                          <span className="value">{formatOrderPrice(netSubtotalVal, order)}</span>
                        </div>
                      )}
                    </>
                  );
                })()}

                {/* Before-Tax Additional Charges */}
                {beforeTaxCharges.map((chg, idx) => {
                  const rawVal = chg.chargevalue ?? chg.val ?? chg.value;
                  const valLabel =
                    rawVal != null && rawVal !== ""
                      ? chg.chargetype === "percentage"
                        ? ` (${rawVal}%)`
                        : chg.chargetype === "fixed"
                          ? ` (${formatOrderPrice(rawVal, order)})`
                          : ` (${rawVal})`
                      : "";
                  return (
                    <div key={`btc-${idx}`} className="bill-row charge">
                      <span className="label">
                        <span>{chg.name || chg.chargename || chg.eventname}</span>
                        {valLabel && <span className="rate-badge">{valLabel}</span>}
                      </span>
                      <span className="value">
                        {formatOrderPrice(chg.amount, order)}
                      </span>
                    </div>
                  );
                })}

                {/* Itemized Taxes */}
                {Array.isArray(order.taxes) && order.taxes.length > 0 && (
                  <div className="bill-tax-card">
                    <div className="tax-card-header">
                      <span className="tax-card-title">
                        {translations.taxes}
                      </span>
                      {order.taxes.length > 1 && (
                        <span className="tax-card-badge">
                          {order.taxes.length} {translations.taxes}
                        </span>
                      )}
                    </div>
                    <div className="tax-card-items">
                      {order.taxes.map((tax, idx) => {
                        const rateLabel =
                          tax.taxtype === "percentage"
                            ? `(${tax.price ?? tax.rate}%)`
                            : tax.taxtype === "fixed"
                              ? `(${formatOrderPrice(tax.price ?? tax.rate, order)})`
                              : "";
                        return (
                          <div key={`tax-${idx}`} className="tax-card-row">
                            <div className="tax-label">
                              <span className="tax-bullet">+</span>
                              <span className="tax-name">
                                {tax.taxname}
                                {rateLabel && (
                                  <span className="tax-rate">{rateLabel}</span>
                                )}
                              </span>
                            </div>
                            <span className="tax-value">
                              {formatOrderPrice(
                                tax.calculatedAmount ?? tax.amount ?? 0,
                                order
                              )}
                            </span>
                          </div>
                        );
                      })}
                    </div>

                    {/* Total Tax (if more than 1 tax) */}
                    {order.taxes.length > 1 && (
                      <div className="tax-card-total-row">
                        <span className="total-tax-label">
                          {translations.totaltax}
                        </span>
                        <span className="total-tax-value">
                          {formatOrderPrice(order.totaltax, order)}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* After-Tax Additional Charges */}
                {afterTaxCharges.map((chg, idx) => {
                  const rawVal = chg.chargevalue ?? chg.val ?? chg.value;
                  const valLabel =
                    rawVal != null && rawVal !== ""
                      ? chg.chargetype === "percentage"
                        ? ` (${rawVal}%)`
                        : chg.chargetype === "fixed"
                          ? ` (${formatOrderPrice(rawVal, order)})`
                          : ` (${rawVal})`
                      : "";
                  return (
                    <div key={`atc-${idx}`} className="bill-row charge">
                      <span className="label">
                        <span>{chg.name || chg.chargename || chg.eventname}</span>
                        {valLabel && <span className="rate-badge">{valLabel}</span>}
                      </span>
                      <span className="value">
                        {formatOrderPrice(chg.amount, order)}
                      </span>
                    </div>
                  );
                })}

                {/* Round Off */}
                {showRoundoff && (
                  <div className="bill-row roundoff">
                    <span className="label">
                      {translations.roundoff}
                    </span>
                    <span className={`value ${roundoffAmount < 0 ? "negative" : ""}`}>
                      {roundoffAmount > 0
                        ? `+${formatOrderPrice(roundoffAmount, order)}`
                        : roundoffAmount < 0
                          ? `-${formatOrderPrice(Math.abs(roundoffAmount), order)}`
                          : formatOrderPrice(0, order)}
                    </span>
                  </div>
                )}

                {/* Grand Total */}
                <div className="bill-grand-total">
                  <div className="grand-label">
                    <div className="grand-icon-wrap">
                      <AccountBalanceWalletOutlinedIcon fontSize="small" />
                    </div>
                    <span>{translations.grandtotal}</span>
                  </div>
                  <span className="grand-value">
                    {formatOrderPrice(order.totalprice, order)}
                  </span>
                </div>

                {(() => {
                  const gcPaid = Number(order.giftCardPaidAmount ?? order.splitPaymentSummary?.giftCardPaidAmount ?? 0);
                  const walPaid = Number(order.walletPaidAmount ?? order.splitPaymentSummary?.walletPaidAmount ?? 0);
                  const remPaid = Number(order.remainingPaidAmount ?? order.splitPaymentSummary?.remainingPaidAmount ?? 0);
                  const remMethod = order.remainingPaymentMethod ?? order.splitPaymentSummary?.remainingPaymentMethod ?? "";
                  const remMethodKey = String(remMethod || "").trim().toLowerCase();
                  const remMethodLabel =
                    translations[remMethodKey] ||
                    translations[remMethod] ||
                    remMethod ||
                    translations.remainingpaid;
                  const cbEarned = Number(order.cashback?.cashbackAmount ?? order.cashbackEarnedAmount ?? 0);
                  const hasTenderRows = gcPaid > 0 || walPaid > 0;
                  if (!hasTenderRows && cbEarned <= 0) return null;
                  return (
                    <div className="order-split-tender-box">
                      <div className="split-tender-header">
                        <div className="split-tender-icon-wrap">
                          <PaymentsOutlinedIcon fontSize="small" />
                        </div>
                        <span className="split-tender-title">{translations.paymentsummary}</span>
                      </div>

                      <div className="split-tender-rows">
                        {gcPaid > 0 && (
                          <div className="split-tender-row is-deduction">
                            <span className="split-tender-label">
                              <CardGiftcardIcon fontSize="inherit" className="split-row-icon" />
                              <span>{translations.giftcardpaid}</span>
                            </span>
                            <span className="split-tender-value">- {formatOrderPrice(gcPaid, order)}</span>
                          </div>
                        )}
                        {walPaid > 0 && (
                          <div className="split-tender-row is-deduction">
                            <span className="split-tender-label">
                              <AccountBalanceWalletOutlinedIcon fontSize="inherit" className="split-row-icon" />
                              <span>{translations.walletpaid}</span>
                            </span>
                            <span className="split-tender-value">- {formatOrderPrice(walPaid, order)}</span>
                          </div>
                        )}
                        {hasTenderRows && remPaid > 0 && (
                          <div className="split-tender-row is-remaining">
                            <span className="split-tender-label">
                              <PaymentsOutlinedIcon fontSize="inherit" className="split-row-icon" />
                              <span>{remMethodLabel}</span>
                            </span>
                            <span className="split-tender-value">{formatOrderPrice(remPaid, order)}</span>
                          </div>
                        )}
                        {cbEarned > 0 && (
                          <div className="split-tender-row is-cashback-earned">
                            <span className="split-tender-label">
                              <AccountBalanceWalletOutlinedIcon fontSize="inherit" className="split-row-icon" />
                              <span>{translations.cashbackearned}</span>
                            </span>
                            <span className="split-tender-value">
                              +{formatOrderPrice(cbEarned, order)} ({translations.addedtowallet})
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })()}

                {order.loyalty &&
                  (Number(order.loyalty.pointsEarned || 0) > 0 ||
                    Number(order.loyalty.pointsRedeemed || 0) > 0 ||
                    order.loyalty.availablePointsAfter != null) && (
                    <div className="bill-loyalty-card">
                      <div className="loyalty-card-header">
                        <div className="loyalty-icon-wrap">
                          <StarsIcon fontSize="small" />
                        </div>
                        <span className="loyalty-card-title">
                          {translations.loyaltyrewards}
                        </span>
                      </div>

                      <div className="loyalty-card-rows">
                        {Number(order.loyalty.pointsRedeemed || 0) > 0 && (
                          <div className="loyalty-card-row">
                            <span className="loyalty-row-label">
                              {translations.loyaltypointsredeemed}
                            </span>
                            <span className="loyalty-row-value redeemed">
                              -{order.loyalty.pointsRedeemed} {translations.loyaltypointsabbr}
                            </span>
                          </div>
                        )}
                        {Number(order.loyalty.pointsEarned || 0) > 0 && (
                          <div className="loyalty-card-row">
                            <span className="loyalty-row-label">
                              {translations.loyaltypointsearned}
                            </span>
                            <span className="loyalty-row-value earned">
                              +{order.loyalty.pointsEarned} {translations.loyaltypointsabbr}
                            </span>
                          </div>
                        )}
                        {order.loyalty.availablePointsAfter != null && (
                          <div className="loyalty-card-row balance">
                            <span className="loyalty-row-label">
                              {translations.loyaltyupdatedbalance}
                            </span>
                            <span className="loyalty-row-value">
                              {order.loyalty.availablePointsAfter} {translations.loyaltypointsabbr}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                {/* Refund Amount Banner */}
                {(() => {
                  const currentPayStatus = String(order.paymentstatus || order.paymentStatus || "").toLowerCase();
                  const isPaidOrRefunded = currentPayStatus === "paid" || currentPayStatus === "refunded";
                  if (!isPaidOrRefunded) return null;

                  const refundAmt = Number(order.refundAmount || 0) > 0
                    ? Number(order.refundAmount)
                    : (currentPayStatus === "refunded" ? Number(order.totalprice || 0) : 0);
                  if (refundAmt <= 0) return null;

                  const refundList = Array.isArray(order.refundDetails) ? order.refundDetails : [];
                  const itemNames = refundList
                    .filter(r => r.itemname)
                    .map(r => `${r.itemname} (x${r.qty || 1})`);
                  return (
                    <div className="bill-refund-banner">
                      <div className="refund-label">
                        <div className="refund-icon-wrap">
                          <CurrencyExchangeOutlinedIcon fontSize="small" />
                        </div>
                        <div className="refund-text-group">
                          <span className="refund-title">
                            {translations.refundamount}
                          </span>
                          {itemNames.length > 0 && (
                            <span className="refund-subtitle">
                              {itemNames.join(", ")}
                            </span>
                          )}
                        </div>
                      </div>
                      <span className="refund-value">
                        {formatOrderPrice(refundAmt, order)}
                      </span>
                    </div>
                  );
                })()}
              </div>

              {/* Pay Bill CTA for Unpaid Orders */}
              {canPayOrderBill && (
                <div className="invoice-action-wrap">
                  {Number(order.balanceDue || 0) > 0 && String(order.remainingPaymentMethod || "").toLowerCase() === "cash" && (
                    <div className="pay-bill-cash-due-note">
                      <span>{translations.cashdueatcounter}:</span>
                      <strong>{formatOrderPrice(order.balanceDue, order)}</strong>
                    </div>
                  )}
                  <button
                    type="button"
                    className="invoice-download-btn pay-bill-cta-btn"
                    onClick={() => setIsPayBillModalOpen(true)}
                    disabled={isVerifyingPayReturn}
                  >
                    {isVerifyingPayReturn ? (
                      <CircularProgress size={18} color="inherit" />
                    ) : (
                      <PaymentsOutlinedIcon fontSize="small" />
                    )}
                    <span>{translations.paybill}</span>
                  </button>
                </div>
              )}

              {/* Invoice Button (Parity with UserApp: only show when order is Paid and Completed/Delivered) */}
              {showReviewAndInvoiceActions && (
                <div className="invoice-action-wrap">
                  <button
                    type="button"
                    className="invoice-download-btn"
                    onClick={handlePrintInvoice}
                    disabled={isInvoicePrinting}
                  >
                    {isInvoicePrinting ? (
                      <CircularProgress size={18} color="inherit" />
                    ) : (
                      <DownloadOutlinedIcon fontSize="small" />
                    )}
                    <span>
                      {isInvoicePrinting ? (translations.loading) : (translations.generatepdfinvoice)}
                    </span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Dining Reviews Section */}
          {showReviewAndInvoiceActions && (
            <div className="order-details-section reviews-section">
              <div className="section-header-outside">
                <div className="section-header-left">
                  <RateReviewOutlinedIcon className="section-header-icon gold" />
                  <h3>{translations.reviews}</h3>
                </div>
              </div>
              <div className="detail-card reviews-card">
                <div className="card-top-accent gold" />

                {!order.review || !order.review._id ? (
                  <div
                    className="write-review-prompt"
                    onClick={() => {
                      setIsEditReview(false);
                      setIsReviewModalOpen(true);
                    }}
                  >
                    <div className="prompt-left">
                      <span className="prompt-title">
                        {translations.writeareview}
                      </span>
                      <p className="prompt-sub">
                        {translations.writeareviewdesc}
                      </p>
                      <div className="stars-placeholder">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <StarBorderIcon key={s} fontSize="small" />
                        ))}
                      </div>
                    </div>
                    <ChevronRightIcon className="prompt-chevron" />
                  </div>
                ) : (
                  <div className="existing-review-box">
                    <div className="review-top-meta">
                      <div className="review-stars">
                        {[1, 2, 3, 4, 5].map((s) =>
                          s <= order.review.rating ? (
                            <StarIcon key={s} className="star-filled" />
                          ) : (
                            <StarBorderIcon key={s} className="star-empty" />
                          )
                        )}
                      </div>
                      <div className="review-actions">
                        <button
                          type="button"
                          className="icon-action-btn edit"
                          onClick={() => {
                            setIsEditReview(true);
                            setIsReviewModalOpen(true);
                          }}
                          title={translations.editreview}
                          aria-label={translations.editreview}
                        >
                          <EditOutlinedIcon fontSize="small" />
                        </button>
                        <button
                          type="button"
                          className="icon-action-btn delete"
                          onClick={() => setIsDeleteReviewModalOpen(true)}
                          title={translations.deletereview}
                          aria-label={translations.deletereview}
                        >
                          <DeleteOutlineIcon fontSize="small" />
                        </button>
                      </div>
                    </div>

                    <div className="review-quote-bubble">
                      <p>"{order.review.review}"</p>
                    </div>

                    <div className="review-footer-date">
                      <AccessTimeIcon fontSize="inherit" />
                      <span>
                        {order.review.updatedAtDateTimeFormatted ||
                          formatOrderDateTime(
                            order.review.updatedAt,
                            dateFormat,
                            timeFormat,
                            timeZone
                          )}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <OrderStatusHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        order={order}
        dateFormat={dateFormat}
        timeFormat={timeFormat}
        timeZone={timeZone}
        translations={translations}
      />

      <OrderReviewModal
        isOpen={isReviewModalOpen}
        onClose={() => setIsReviewModalOpen(false)}
        order={order}
        isEdit={isEditReview}
        existingReview={order.review}
        onReviewSubmitted={(savedRev) => {
          setOrder((prev) => (prev ? { ...prev, review: savedRev } : prev));
        }}
        showSnackbar={showSnackbar}
        translations={translations}
      />

      {firstTableInfo?.tableNo && (
        <RequestWaiterModal
          isOpen={isWaiterModalOpen}
          onClose={() => setIsWaiterModalOpen(false)}
          tableNo={firstTableInfo.tableNo}
          tableId={firstTableInfo.tableId}
          branchId={
            order?.branchid ||
            (typeof localStorage !== "undefined"
              ? localStorage.getItem("selectedBranchid") || localStorage.getItem("selectedBranchId")
              : null)
          }
          ownerId={order?.owner_id || order?.ownerid}
        />
      )}

      {isPayBillModalOpen && (
        <OrderPayBillModal
          isOpen={isPayBillModalOpen}
          onClose={() => setIsPayBillModalOpen(false)}
          order={order}
          onSettled={() => fetchOrderDetail()}
          showSnackbar={showSnackbar}
        />
      )}

      {/* Delete Review Confirmation Modal (matching ManageAddress delete modal design) */}
      {isDeleteReviewModalOpen && (
        <div
          className="delete-review-modal-overlay"
          onClick={() => !isDeletingReview && setIsDeleteReviewModalOpen(false)}
        >
          <div
            className="delete-modal-dialog"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
          >
            <div className="delete-icon-box">
              <DeleteOutlineIcon className="delete-icon" />
            </div>
            <h3 className="delete-modal-title">
              {translations.deletereviewtitle}
            </h3>
            <p className="delete-modal-text">
              {translations.deletereviewconfirm}
            </p>
            <div className="delete-modal-actions">
              <button
                type="button"
                className="delete-cancel-btn"
                onClick={() => setIsDeleteReviewModalOpen(false)}
                disabled={isDeletingReview}
              >
                {translations.cancel}
              </button>
              <button
                type="button"
                className="delete-confirm-btn"
                onClick={handleDeleteReview}
                disabled={isDeletingReview}
              >
                {isDeletingReview ? (
                  <>
                    <CircularProgress size={16} color="inherit" />
                    <span>{translations.deleting}</span>
                  </>
                ) : (
                  translations.delete
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default OrderDetails;