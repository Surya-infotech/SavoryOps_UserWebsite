import { useCallback, useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import CloseIcon from "@mui/icons-material/Close";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import CreditCardOutlinedIcon from "@mui/icons-material/CreditCardOutlined";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CircularProgress from "@mui/material/CircularProgress";
import { useLanguage } from "../../Context/useLanguage.js";
import { useWebsiteStatus, getWebsiteSubdomain } from "../Partials/websiteStatusContext.js";
import MembershipPerkBox from "../../Components/Common/MembershipPerkBox.jsx";
import CouponBox from "../../Components/Common/CouponBox.jsx";
import RewardRedeemBox from "../../Components/Common/RewardRedeemBox.jsx";
import GiftCardCheckoutBox from "../../Components/Common/GiftCardCheckoutBox.jsx";
import CashbackWalletCheckoutBox from "../../Components/Common/CashbackWalletCheckoutBox.jsx";
import { validateWebsiteMembershipForCart } from "../../utils/membershipService.js";
import { fetchWebsiteRewardProgramAndBalance } from "../../utils/rewardService.js";
import { loadRazorpayCheckoutScript } from "../../utils/loadRazorpayScript.js";
import { formatOrderPrice } from "./orderHelpers.js";
import HandleUnauthorized from "../../utils/HandleUnauthorized.jsx";

const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const customerTokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

const GATEWAY_LOGO_PATHS = {
  razorpay:
    "M22.436 0l-11.91 7.773-1.174 4.276 6.625-4.297L11.65 24h4.391l6.395-24zM14.26 10.098L3.389 17.166 1.564 24h9.008l3.688-13.902Z",
  paypal:
    "M15.607 4.653H8.941L6.645 19.251H1.82L4.862 0h7.995c3.754 0 6.375 2.294 6.473 5.513-.648-.478-2.105-.86-3.722-.86m6.57 5.546c0 3.41-3.01 6.853-6.958 6.853h-2.493L11.595 24H6.74l1.845-11.538h3.592c4.208 0 7.346-3.634 7.153-6.949a5.24 5.24 0 0 1 2.848 4.686M9.653 5.546h6.408c.907 0 1.942.222 2.363.541-.195 2.741-2.655 5.483-6.441 5.483H8.714Z",
  stripe:
    "M13.976 9.15c-2.172-.806-3.356-1.426-3.356-2.409 0-.831.683-1.305 1.901-1.305 2.227 0 4.515.858 6.09 1.631l.89-5.494C18.252.975 15.697 0 12.165 0 9.667 0 7.589.654 6.104 1.872 4.56 3.147 3.757 4.992 3.757 7.218c0 4.039 2.467 5.76 6.476 7.219 2.585.92 3.445 1.574 3.445 2.583 0 .98-.84 1.545-2.354 1.545-1.875 0-4.965-.921-6.99-2.109l-.9 5.555C5.175 22.99 8.385 24 11.714 24c2.641 0 4.843-.624 6.328-1.813 1.664-1.305 2.525-3.236 2.525-5.732 0-4.128-2.524-5.851-6.594-7.305h.003z",
};

const roundMoney2 = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;

const OrderPayBillModal = ({
  isOpen,
  onClose,
  order,
  onSettled,
  showSnackbar,
}) => {
  const { translations = {}, isRtl } = useLanguage();
  const {
    couponEnabled: ctxCouponEnabled,
    membershipEnabled: ctxMembershipEnabled,
    rewardsEnabled: ctxRewardsEnabled,
    giftCardsEnabled: ctxGiftCardsEnabled,
    cashbackEnabled: ctxCashbackEnabled,
  } = useWebsiteStatus();

  const subdomain = getWebsiteSubdomain();
  const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : null;
  const token = typeof localStorage !== "undefined" ? localStorage.getItem(customerTokenName) : null;

  const couponEnabled = Boolean(ctxCouponEnabled || (typeof window !== "undefined" && window.__couponEnabled));
  const membershipEnabled = Boolean(ctxMembershipEnabled || (typeof window !== "undefined" && window.__membershipEnabled));
  const rewardsEnabled = Boolean(ctxRewardsEnabled || (typeof window !== "undefined" && window.__rewardsEnabled));
  const giftCardsEnabled = Boolean(ctxGiftCardsEnabled || (typeof window !== "undefined" && window.__giftCardsEnabled));
  const cashbackEnabled = Boolean(ctxCashbackEnabled || (typeof window !== "undefined" && window.__cashbackEnabled));

  const hasPriorPartialTender =
    Number(order?.giftCardPaidAmount || 0) > 0 || Number(order?.walletPaidAmount || 0) > 0;

  const [membershipState, setMembershipState] = useState(() =>
    order?.membership?.membershipid || order?.membership?.memberCode
      ? { valid: true, membership: order.membership, orderDiscount: order.membership.discountamount || 0 }
      : null
  );
  const [membershipRemoved, setMembershipRemoved] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState(() => (order?.coupon?.couponcode ? order.coupon : null));
  const [couponRemoved, setCouponRemoved] = useState(false);
  const [rewardInfo, setRewardInfo] = useState(null);
  const [appliedReward, setAppliedReward] = useState(() =>
    Number(order?.loyalty?.pointsRedeemed || 0) > 0
      ? {
        valid: true,
        pointsToRedeem: order.loyalty.pointsRedeemed,
        discountAmount: order.loyaltyPointsDiscount ?? order.loyalty.discountAmount ?? 0,
        rewardId: order.loyalty.rewardId || "",
        rewardTitle: order.loyalty.rewardTitle || "",
      }
      : null
  );
  const [rewardRemoved, setRewardRemoved] = useState(false);
  const [appliedGiftCards, setAppliedGiftCards] = useState([]);
  const [walletAmountUsed, setWalletAmountUsed] = useState(0);

  const [activeGateways, setActiveGateways] = useState([]);
  const [loadingGateways, setLoadingGateways] = useState(false);
  const [selectedRemainingMethod, setSelectedRemainingMethod] = useState("Online");
  const [selectedProvider, setSelectedProvider] = useState("");
  const [quote, setQuote] = useState(null);
  const [quoting, setQuoting] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const activeOrderItems = useMemo(() => {
    if (Array.isArray(order?.items) && order.items.length > 0) return order.items;
    const kotItems = (order?.kotDetails || []).flatMap((k) =>
      String(k?.kotStatus || "").trim().toLowerCase() === "cancelled"
        ? []
        : (k?.kotItems || []).filter(
            (it) => String(it?.itemStatus || it?.itemstatus || it?.status || "").trim().toLowerCase() !== "cancelled"
          )
    );
    return kotItems;
  }, [order]);

  const branchCurrencyMeta = useMemo(
    () => ({
      businessid: order?.businessid ?? null,
      branchid: order?.branchid ?? null,
      currency: order?.currency || "",
      currencysymbol: order?.currencysymbol || "$",
      currencyposition: order?.currencyposition || "left",
      thousandseparator: order?.thousandseparator || ",",
      decimalseparator: order?.decimalseparator || ".",
      decimal: order?.decimal ?? 2,
    }),
    [order]
  );

  // Fetch gateways, membership eligibility, and loyalty balance when opened
  useEffect(() => {
    if (!isOpen || !order?.branchid) return undefined;
    let cancelled = false;

    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setLoadingGateways(true);
      try {
        const r = await fetch(`${adminPanelBackendPath}/Website/Setting/GetActivePaymentGateways/${order.branchid}`, {
          method: "GET",
          headers: { "Content-Type": "application/json", "x-user": "admin" },
        });
        const d = await r.json().catch(() => ({}));
        if (cancelled) return;
        const list = Array.isArray(d?.gateways) ? d.gateways : [];
        setActiveGateways(list);
        if (list.length > 0) {
          setSelectedProvider((prev) => (prev && list.some((g) => g.id === prev) ? prev : list[0].id));
          setSelectedRemainingMethod("Online");
        } else {
          setSelectedRemainingMethod("Cash");
        }
      } catch {
        if (!cancelled) {
          setActiveGateways([]);
          setSelectedRemainingMethod("Cash");
        }
      } finally {
        if (!cancelled) setLoadingGateways(false);
      }
    })();

    if (membershipEnabled && !hasPriorPartialTender && subdomain && !order?.membership?.membershipid) {
      validateWebsiteMembershipForCart({
        branchId: order.branchid,
        customerId,
        orderType: order.ordertype || "Dine-in",
        subtotalprice: Number(order.subtotalprice || 0),
        items: activeOrderItems,
        subdomain,
      })
        .then((res) => {
          if (!cancelled && res?.valid && res?.membership) {
            setMembershipState(res);
          }
        })
        .catch(() => { });
    }

    if (rewardsEnabled && !hasPriorPartialTender && subdomain) {
      fetchWebsiteRewardProgramAndBalance({
        subdomain,
        branchId: order.branchid,
        customerId,
      })
        .then((res) => {
          if (!cancelled) setRewardInfo(res || null);
        })
        .catch(() => { });
    }

    return () => {
      cancelled = true;
    };
  }, [isOpen, order, membershipEnabled, rewardsEnabled, hasPriorPartialTender, subdomain, customerId, activeOrderItems]);

  const buildSettlePayload = useCallback(
    () => ({
      channel: "website",
      memberCode: !membershipRemoved ? (membershipState?.membership?.memberCode || "") : "",
      membershipId: !membershipRemoved ? (membershipState?.membership?.membershipid ?? null) : null,
      removeMembership: Boolean(membershipRemoved),
      couponcode: !couponRemoved ? (appliedCoupon?.couponcode || "") : "",
      removeCoupon: Boolean(couponRemoved),
      pointsToRedeem: !rewardRemoved && appliedReward ? Number(appliedReward.pointsToRedeem || 0) : 0,
      rewardId: !rewardRemoved && appliedReward ? (appliedReward.rewardId || "") : "",
      removeLoyalty: Boolean(rewardRemoved),
      giftCards: (appliedGiftCards || [])
        .filter((c) => Number(c.amount || 0) > 0)
        .map((c) => ({
          giftCardId: c.giftCardId,
          code: c.code || undefined,
          qrToken: c.qrToken || undefined,
          amount: Number(c.amount || 0),
        })),
      walletAmount: Number(walletAmountUsed || 0) > 0 ? Number(walletAmountUsed) : 0,
      remainingPaymentMethod: selectedRemainingMethod,
    }),
    [
      membershipRemoved,
      membershipState,
      couponRemoved,
      appliedCoupon,
      rewardRemoved,
      appliedReward,
      appliedGiftCards,
      walletAmountUsed,
      selectedRemainingMethod,
    ]
  );

  // Live server-authoritative quote whenever benefits or tenders change
  useEffect(() => {
    if (!isOpen || !order?._id || !customerId) return undefined;
    let cancelled = false;
    (async () => {
      await Promise.resolve();
      if (cancelled) return;
      setQuoting(true);
      try {
        const r = await fetch(
          `${adminPanelBackendPath}/Website/Order/QuoteExistingOrderPayment/${encodeURIComponent(customerId)}/${encodeURIComponent(order._id)}`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-user": "admin",
              ...(subdomain ? { "x-subdomain": subdomain } : {}),
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            body: JSON.stringify(buildSettlePayload()),
          }
        );
        const d = await r.json().catch(() => ({}));
        if (!cancelled && r.ok && d) {
          setQuote(d);
        }
      } catch {
        // ignore quote failure
      } finally {
        if (!cancelled) setQuoting(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isOpen, order?._id, customerId, subdomain, token, buildSettlePayload]);

  const effectiveTotalAfterDiscounts = Number(quote?.totalprice ?? order?.totalprice ?? 0);
  const effectiveDeposit = Number(quote?.reservationDepositApplied ?? order?.reservationDepositApplied ?? 0);
  const effectiveExistingPaid = roundMoney2(
    Number(order?.giftCardPaidAmount || 0) + Number(order?.walletPaidAmount || 0)
  );
  const grossPayableBeforeNewTenders = roundMoney2(
    Math.max(0, effectiveTotalAfterDiscounts - effectiveDeposit - effectiveExistingPaid)
  );
  const newGiftCardTotal = roundMoney2(
    (appliedGiftCards || []).reduce((s, c) => s + Math.max(0, Number(c.amount || 0)), 0)
  );
  const remainingDue = quote?.remainingBalanceDue != null
    ? Number(quote.remainingBalanceDue)
    : roundMoney2(Math.max(0, grossPayableBeforeNewTenders - newGiftCardTotal - Number(walletAmountUsed || 0)));

  const handleConfirmPayBill = async () => {
    if (submitting || quoting || !order?._id || !customerId) return;

    if (remainingDue > 0 && selectedRemainingMethod === "Online") {
      if (!activeGateways.length) {
        showSnackbar?.(translations.onlinepaymentunavailable, "error");
        return;
      }
      if (!selectedProvider) {
        showSnackbar?.(translations.selectpaymentprovider, "error");
        return;
      }
    }

    setSubmitting(true);
    try {
      const returnUrl = `${window.location.origin}/orderdetails/${order._id}`;
      const res = await fetch(
        `${adminPanelBackendPath}/Website/Order/SettleExistingOrder/${encodeURIComponent(customerId)}/${encodeURIComponent(order._id)}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user": "admin",
            ...(subdomain ? { "x-subdomain": subdomain } : {}),
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            ...buildSettlePayload(),
            ...(remainingDue > 0 && selectedRemainingMethod === "Online"
              ? {
                provider: selectedProvider,
                successUrl: returnUrl,
                cancelUrl: returnUrl,
              }
              : {}),
          }),
        }
      );

      const data = await res.json().catch(() => ({}));
      if (HandleUnauthorized(data)) {
        setSubmitting(false);
        return;
      }
      if (!res.ok) {
        showSnackbar?.(data?.message || translations.paymentfailed, "error");
        setSubmitting(false);
        return;
      }

      if (data.skippedGateway) {
        showSnackbar?.(
          data.paidInFull ? translations.ordersettledsuccessfully : translations.benefitsappliedcashdue,
          "success"
        );
        setSubmitting(false);
        onSettled?.(data.customerOrder || data.order);
        onClose?.();
        return;
      }

      const { transactionRef, session } = data;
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
          showSnackbar?.(translations.paymentfailed, "error");
          setSubmitting(false);
          return;
        }
        const rzp = new window.Razorpay({
          key: session.publicKey,
          order_id: session.providerOrderId,
          currency: session.currency,
          name: order.businessname || translations.businessname,
          description: `${translations.orderno} #${order.orderno}`,
          handler: async (rzpResponse) => {
            try {
              setSubmitting(true);
              const verifyRes = await fetch(`${adminPanelBackendPath}/Website/Order/VerifyPaymentAndComplete`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "x-user": "admin",
                  ...(token ? { Authorization: `Bearer ${token}` } : {}),
                },
                body: JSON.stringify({
                  branchid: order.branchid,
                  transactionRef,
                  verificationPayload: rzpResponse,
                }),
              });
              const verifyData = await verifyRes.json().catch(() => ({}));
              if (verifyRes.ok) {
                showSnackbar?.(translations.ordersettledsuccessfully, "success");
                onSettled?.(verifyData.customerOrder || verifyData.order);
                onClose?.();
              } else {
                showSnackbar?.(verifyData?.message || translations.paymentfailed, "error");
              }
            } catch {
              showSnackbar?.(translations.paymentfailed, "error");
            } finally {
              setSubmitting(false);
            }
          },
          modal: {
            ondismiss: () => {
              setSubmitting(false);
              showSnackbar?.(translations.paymentcancelled, "warning");
            },
          },
          theme: { color: "#028802" },
        });
        rzp.on("payment.failed", (failRes) => {
          setSubmitting(false);
          showSnackbar?.(failRes?.error?.description || translations.paymentfailed, "error");
        });
        rzp.open();
        return;
      }

      showSnackbar?.(translations.paymentfailed, "error");
      setSubmitting(false);
    } catch {
      showSnackbar?.(translations.paymentfailed, "error");
      setSubmitting(false);
    }
  };

  if (!isOpen || !order || typeof document === "undefined") return null;

  const quoteHasLineData = Boolean(
    quote &&
    (Number(quote.subtotalprice || 0) > 0 || Number(order?.subtotalprice || 0) <= 0)
  );
  const subtotalVal = Number(
    (quoteHasLineData ? quote?.subtotalprice : order?.subtotalprice) ??
    order?.subtotalprice ??
    0
  );
  const effectiveAllowCouponStacking = Boolean(
    quote?.allowCouponStacking ??
    quote?.membership?.allowCouponStacking ??
    membershipState?.allowCouponStacking ??
    membershipState?.benefits?.allowCouponStacking ??
    membershipState?.membership?.allowCouponStacking ??
    membershipState?.membership?.benefits?.allowCouponStacking
  );
  const memberDiscVal = Number(
    (quoteHasLineData ? quote?.membershipDiscountAmount : order?.membershipDiscountAmount) ??
    0
  );
  const couponDiscVal = Number(
    (quoteHasLineData
      ? quote?.discountAmount
      : (order?.discountAmount ?? order?.coupon?.discountamount)) ?? 0
  );
  const loyaltyDiscVal = Number(
    (quoteHasLineData
      ? quote?.loyaltyPointsDiscount
      : (order?.loyaltyPointsDiscount ?? order?.loyalty?.discountAmount)) ?? 0
  );
  const activeMemberObj = quoteHasLineData ? (quote?.membership ?? null) : (order?.membership ?? null);
  const activeCouponObj = quoteHasLineData ? (quote?.coupon ?? null) : (order?.coupon ?? null);
  const activeLoyaltyObj = quoteHasLineData ? (quote?.loyalty ?? null) : (order?.loyalty ?? null);
  const allowSave = Number(activeMemberObj?.allowanceSavings || 0);
  const planSave = Number(activeMemberObj?.discountamount || 0);
  const remainingAfterMem = Math.max(0, subtotalVal - memberDiscVal);
  const remainingAfterCouponAndMember = Math.max(0, remainingAfterMem - couponDiscVal);
  const netSubtotalVal =
    quoteHasLineData && quote?.netSubtotal != null
      ? Number(quote.netSubtotal)
      : Math.max(0, subtotalVal - memberDiscVal - couponDiscVal - loyaltyDiscVal);

  const allQuoteOrOrderCharges = (
    (quoteHasLineData ? quote?.additionalCharges : order?.additionalCharges) || []
  ).concat(
    (quoteHasLineData ? quote?.specialDayCharges : order?.specialDayCharges) || []
  );
  const beforeTaxCharges = allQuoteOrOrderCharges.filter(
    (c) => c?.applicationtiming === "before_tax"
  );
  const afterTaxCharges = allQuoteOrOrderCharges.filter(
    (c) => c?.applicationtiming !== "before_tax"
  );
  const taxesList = (
    Array.isArray(quoteHasLineData ? quote?.taxes : order?.taxes)
      ? (quoteHasLineData ? quote.taxes : order.taxes)
      : []
  ).filter(
    (t) =>
      t &&
      t.taxname &&
      String(t.taxcomputation ?? "exclusive").toLowerCase() !== "inclusive"
  );
  const totalTaxVal = Number(
    (quoteHasLineData ? quote?.totaltax : order?.totaltax) ?? order?.totaltax ?? 0
  );
  const roundoffObj =
    (quoteHasLineData ? quote?.roundoff : order?.roundoff) ?? order?.roundoff ?? null;
  const roundoffAmount = Number(
    (quoteHasLineData
      ? (quote?.roundoffAmount ?? quote?.roundoff?.roundedAmount)
      : (order?.roundoffAmount ?? order?.roundoff?.roundedAmount)) ?? 0
  );
  const showRoundoff = Boolean(roundoffObj?.status) || roundoffAmount !== 0;

  const renderChargeRow = (chg, key) => {
    const rawVal = chg?.chargevalue ?? chg?.val ?? chg?.value;
    const valLabel =
      rawVal != null && rawVal !== ""
        ? chg.chargetype === "percentage"
          ? `(${rawVal}%)`
          : chg.chargetype === "fixed"
            ? `(${formatOrderPrice(rawVal, order)})`
            : `(${rawVal})`
        : "";
    return (
      <div key={key} className="pay-bill-sum-row is-charge">
        <span className="pay-bill-sum-label">
          <span>{chg?.name || chg?.chargename || chg?.eventname}</span>
          {valLabel && <span className="pay-bill-rate-badge">{valLabel}</span>}
        </span>
        <span>{formatOrderPrice(chg?.amount ?? 0, order)}</span>
      </div>
    );
  };

  const modalContent = (
    <div
      className={`pay-bill-modal-overlay ${isRtl ? "is-rtl" : ""}`}
      onClick={() => !submitting && onClose?.()}
    >
      <div className="pay-bill-modal-dialog" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true">
        <div className="pay-bill-modal-header">
          <div>
            <h3>
              {translations.paybill} — #{order.orderno}
            </h3>
          </div>
          <button
            type="button"
            className="pay-bill-close-btn"
            onClick={onClose}
            disabled={submitting}
            aria-label={translations.close}
          >
            <CloseIcon fontSize="small" />
          </button>
        </div>

        <div className="pay-bill-modal-body">
          {!hasPriorPartialTender && (
            <>
              <MembershipPerkBox
                membershipEnabled={membershipEnabled}
                membershipState={membershipState}
                membershipDiscountAmount={memberDiscVal}
                subtotal={subtotalVal}
                optedOut={membershipRemoved}
                appliedCoupon={!couponRemoved ? appliedCoupon : null}
                selectedBranch={branchCurrencyMeta}
                showUpsell={false}
                onRemove={() => setMembershipRemoved(true)}
                onReapply={() => setMembershipRemoved(false)}
              />

              <CouponBox
                branchId={order.branchid}
                customerId={customerId}
                selectedBranch={branchCurrencyMeta}
                orderType={order.ordertype || "Dine-in"}
                subtotal={subtotalVal}
                remainingSubtotal={remainingAfterMem}
                blockedByMembership={Boolean(
                  !membershipRemoved &&
                  membershipState?.valid &&
                  membershipState?.membership &&
                  !effectiveAllowCouponStacking
                )}
                subdomain={subdomain}
                couponEnabled={couponEnabled}
                appliedCoupon={!couponRemoved ? appliedCoupon : null}
                discountAmount={couponDiscVal}
                onApplyCoupon={(c) => {
                  setCouponRemoved(false);
                  setAppliedCoupon(c);
                }}
                onRemoveCoupon={() => {
                  setAppliedCoupon(null);
                  setCouponRemoved(true);
                }}
                disabled={submitting}
                showSnackbar={showSnackbar}
              />

              <RewardRedeemBox
                rewardsEnabled={rewardsEnabled}
                rewardInfo={rewardInfo}
                appliedReward={!rewardRemoved ? appliedReward : null}
                estimatedEarnPoints={0}
                loyaltyBlocked={false}
                loyaltyBlockedByMembership={false}
                selectedBranch={branchCurrencyMeta}
                branchId={order.branchid}
                customerId={customerId}
                subtotal={subtotalVal}
                remainingAfterCouponAndMember={remainingAfterCouponAndMember}
                hasCoupon={couponDiscVal > 0}
                hasMembership={Boolean(!membershipRemoved && membershipState?.valid && membershipState?.membership)}
                items={activeOrderItems}
                subdomain={subdomain}
                onApplyReward={(r) => {
                  setRewardRemoved(false);
                  setAppliedReward(r);
                }}
                onRemoveReward={() => {
                  setAppliedReward(null);
                  setRewardRemoved(true);
                }}
                disabled={submitting}
                showSnackbar={showSnackbar}
              />
            </>
          )}

          <GiftCardCheckoutBox
            giftCardsEnabled={giftCardsEnabled}
            subdomain={subdomain}
            businessId={order.businessid}
            branchId={order.branchid}
            selectedBranch={branchCurrencyMeta}
            grandTotal={grossPayableBeforeNewTenders}
            appliedGiftCards={appliedGiftCards}
            onUpdateGiftCards={setAppliedGiftCards}
            disabled={submitting}
            showSnackbar={showSnackbar}
          />

          <CashbackWalletCheckoutBox
            cashbackEnabled={cashbackEnabled}
            subdomain={subdomain}
            branchId={order.branchid}
            selectedBranch={branchCurrencyMeta}
            dueAfterGiftCard={Math.max(0, grossPayableBeforeNewTenders - newGiftCardTotal)}
            walletAmountUsed={walletAmountUsed}
            onUpdateWallet={setWalletAmountUsed}
            disabled={submitting}
          />

          <div className="pay-bill-summary-card">
            <div className="pay-bill-sum-row is-subtotal">
              <span>{translations.subtotal}</span>
              <span>{formatOrderPrice(subtotalVal, order)}</span>
            </div>
            {memberDiscVal > 0 && (
              <>
                <div className="pay-bill-sum-row is-discount">
                  <span className="pay-bill-sum-label">
                    <span>{translations.membership}</span>
                    {activeMemberObj?.memberCode && (
                      <span className="pay-bill-rate-badge is-discount-badge">
                        ({activeMemberObj.badgeText || translations.vip} · {activeMemberObj.memberCode})
                      </span>
                    )}
                  </span>
                  <span>- {formatOrderPrice(memberDiscVal, order)}</span>
                </div>
                {allowSave > 0 && planSave > 0 && (
                  <div className="pay-bill-sum-row is-subnote">
                    <span>
                      {translations.freeitems} {formatOrderPrice(allowSave, order)} ·{" "}
                      {translations.plan} {formatOrderPrice(planSave, order)}
                    </span>
                  </div>
                )}
                {couponDiscVal > 0 && (
                  <div className="pay-bill-sum-row is-subtotal-step">
                    <span>{translations.aftermembership}</span>
                    <span>{formatOrderPrice(remainingAfterMem, order)}</span>
                  </div>
                )}
              </>
            )}
            {couponDiscVal > 0 && (
              <div className="pay-bill-sum-row is-discount">
                <span className="pay-bill-sum-label">
                  <span>{translations.discount}</span>
                  {activeCouponObj?.couponcode && (
                    <span className="pay-bill-rate-badge is-discount-badge">
                      ({activeCouponObj.couponcode}
                      {String(activeCouponObj.discounttype || "").toLowerCase() === "percentage" &&
                        Number(activeCouponObj.discountvalue) > 0
                        ? ` · ${activeCouponObj.discountvalue}%`
                        : ""}
                      )
                    </span>
                  )}
                </span>
                <span>- {formatOrderPrice(couponDiscVal, order)}</span>
              </div>
            )}
            {loyaltyDiscVal > 0 && (
              <div className="pay-bill-sum-row is-loyalty">
                <span className="pay-bill-sum-label">
                  <span>{translations.loyaltypointsdiscount}</span>
                  {activeLoyaltyObj?.pointsRedeemed > 0 && (
                    <span className="pay-bill-rate-badge is-loyalty-badge">
                      ({activeLoyaltyObj.pointsRedeemed} {translations.loyaltypointsabbr})
                    </span>
                  )}
                </span>
                <span>- {formatOrderPrice(loyaltyDiscVal, order)}</span>
              </div>
            )}
            {(memberDiscVal > 0 || couponDiscVal > 0 || loyaltyDiscVal > 0) && (
              <div className="pay-bill-sum-row is-subtotal-step">
                <span>{translations.netsubtotal}</span>
                <span>{formatOrderPrice(netSubtotalVal, order)}</span>
              </div>
            )}
            {beforeTaxCharges.map((chg, idx) => renderChargeRow(chg, `btc-${idx}`))}
            {taxesList.length > 0 ? (
              <div className="pay-bill-tax-card">
                <div className="pay-bill-tax-header">
                  <span className="pay-bill-tax-title">{translations.taxes}</span>
                  {taxesList.length > 1 && (
                    <span className="pay-bill-tax-badge">
                      {taxesList.length} {translations.taxes}
                    </span>
                  )}
                </div>
                <div className="pay-bill-tax-items">
                  {taxesList.map((tax, idx) => {
                    const rateLabel =
                      tax.taxtype === "percentage"
                        ? `(${tax.price ?? tax.rate}%)`
                        : tax.taxtype === "fixed"
                          ? `(${formatOrderPrice(tax.price ?? tax.rate, order)})`
                          : "";
                    return (
                      <div key={`pbtax-${idx}`} className="pay-bill-tax-row">
                        <div className="pay-bill-tax-label">
                          <span className="pay-bill-tax-bullet">+</span>
                          <span className="pay-bill-tax-name">
                            {tax.taxname}
                            {rateLabel && <span className="pay-bill-tax-rate">{rateLabel}</span>}
                          </span>
                        </div>
                        <span className="pay-bill-tax-value">
                          {formatOrderPrice(tax.calculatedAmount ?? tax.amount ?? 0, order)}
                        </span>
                      </div>
                    );
                  })}
                </div>
                {taxesList.length > 1 && (
                  <div className="pay-bill-tax-total-row">
                    <span className="pay-bill-total-tax-label">{translations.totaltax}</span>
                    <span className="pay-bill-total-tax-value">
                      {formatOrderPrice(totalTaxVal, order)}
                    </span>
                  </div>
                )}
              </div>
            ) : (
              totalTaxVal > 0 && (
                <div className="pay-bill-sum-row">
                  <span>{translations.taxes}</span>
                  <span>{formatOrderPrice(totalTaxVal, order)}</span>
                </div>
              )
            )}
            {afterTaxCharges.map((chg, idx) => renderChargeRow(chg, `atc-${idx}`))}
            {showRoundoff && (
              <div className="pay-bill-sum-row is-roundoff">
                <span>{translations.roundoff}</span>
                <span className={roundoffAmount < 0 ? "is-negative" : ""}>
                  {roundoffAmount > 0
                    ? `+${formatOrderPrice(roundoffAmount, order)}`
                    : roundoffAmount < 0
                      ? `-${formatOrderPrice(Math.abs(roundoffAmount), order)}`
                      : formatOrderPrice(0, order)}
                </span>
              </div>
            )}
            <div className="pay-bill-sum-row is-total">
              <span>{translations.grandtotal}</span>
              <span>{formatOrderPrice(effectiveTotalAfterDiscounts, order)}</span>
            </div>
            {effectiveDeposit > 0 && (
              <div className="pay-bill-sum-row is-discount">
                <span>{translations.bookingdeposit}</span>
                <span>- {formatOrderPrice(effectiveDeposit, order)}</span>
              </div>
            )}
            {effectiveExistingPaid > 0 && (
              <div className="pay-bill-sum-row is-discount">
                <span>{translations.giftcardpaid} / {translations.walletpaid}</span>
                <span>- {formatOrderPrice(effectiveExistingPaid, order)}</span>
              </div>
            )}
            {newGiftCardTotal > 0 && (
              <div className="pay-bill-sum-row is-discount">
                <span>{translations.giftcard}</span>
                <span>- {formatOrderPrice(newGiftCardTotal, order)}</span>
              </div>
            )}
            {Number(walletAmountUsed || 0) > 0 && (
              <div className="pay-bill-sum-row is-discount">
                <span>{translations.wallet}</span>
                <span>- {formatOrderPrice(walletAmountUsed, order)}</span>
              </div>
            )}
            <div className="pay-bill-sum-row is-remaining">
              <span>{translations.posremainingtopay}</span>
              <span>{formatOrderPrice(remainingDue, order)}</span>
            </div>
          </div>

          {remainingDue > 0 && (
            <div className="pay-bill-method-section">
              <div className="pay-bill-method-title">{translations.paymentmethod}</div>
              <div className="pay-bill-gateway-grid">
                {activeGateways.map((gw) => {
                  const key = String(gw.id || "").toLowerCase();
                  const selected = selectedRemainingMethod === "Online" && selectedProvider === gw.id;
                  return (
                    <button
                      key={gw.id}
                      type="button"
                      className={`pay-bill-method-pill ${selected ? "active" : ""}`}
                      onClick={() => {
                        setSelectedRemainingMethod("Online");
                        setSelectedProvider(gw.id);
                      }}
                      disabled={submitting || loadingGateways}
                    >
                      {GATEWAY_LOGO_PATHS[key] ? (
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                          <path d={GATEWAY_LOGO_PATHS[key]} />
                        </svg>
                      ) : (
                        <CreditCardOutlinedIcon fontSize="small" />
                      )}
                      <span>{translations[key] || gw.name}</span>
                      {selected && <CheckCircleIcon fontSize="small" className="pill-check" />}
                    </button>
                  );
                })}

                <button
                  type="button"
                  className={`pay-bill-method-pill ${selectedRemainingMethod === "Cash" ? "active" : ""}`}
                  onClick={() => setSelectedRemainingMethod("Cash")}
                  disabled={submitting}
                >
                  <PaymentsOutlinedIcon fontSize="small" />
                  <span>{translations.payatcounter}</span>
                  {selectedRemainingMethod === "Cash" && <CheckCircleIcon fontSize="small" className="pill-check" />}
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="pay-bill-modal-footer">
          <button type="button" className="pay-bill-cancel-btn" onClick={onClose} disabled={submitting}>
            {translations.cancel}
          </button>
          <button
            type="button"
            className="pay-bill-submit-btn"
            onClick={handleConfirmPayBill}
            disabled={submitting || quoting}
          >
            {submitting || quoting ? (
              <CircularProgress size={18} color="inherit" />
            ) : remainingDue <= 0 ? (
              translations.completepayment
            ) : selectedRemainingMethod === "Cash" ? (
              translations.paycashatcounter
            ) : (
              translations.payremainingonline
            )}
          </button>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
};

export default OrderPayBillModal;
