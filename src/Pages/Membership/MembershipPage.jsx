import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import BoltIcon from "@mui/icons-material/Bolt";
import CakeOutlinedIcon from "@mui/icons-material/CakeOutlined";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import CheckIcon from "@mui/icons-material/Check";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CreditCardOutlinedIcon from "@mui/icons-material/CreditCardOutlined";
import DiamondIcon from "@mui/icons-material/Diamond";
import EmojiEventsIcon from "@mui/icons-material/EmojiEvents";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import LoyaltyIcon from "@mui/icons-material/Loyalty";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import ScheduleIcon from "@mui/icons-material/Schedule";
import StarIcon from "@mui/icons-material/Star";
import StorefrontIcon from "@mui/icons-material/Storefront";
import VerifiedIcon from "@mui/icons-material/Verified";
import WorkspacePremiumIcon from "@mui/icons-material/WorkspacePremium";
import CloseIcon from "@mui/icons-material/Close";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { getActiveBranch } from "../../utils/formatCurrency.js";
import {
  fetchWebsiteMembershipHistory,
  fetchWebsiteMembershipPlans,
  fetchWebsitePaymentGateways,
  formatAllowancePeriod,
  formatMembershipDateValue,
  saveAppliedWebsiteMembership,
} from "../../utils/membershipService.js";
import {
  buildPlanPerks,
  computePlanCheckoutBreakdown,
  createMembershipAmountFormatter,
  formatCycleLabel,
  getPlanTypeLabel,
  resolvePlanAccent,
} from "../../utils/membershipDisplay.js";
import "../../Scss/Pages/Membership/membershippage.scss";

const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

const loadRazorpayScript = () =>
  new Promise((resolve) => {
    if (typeof window !== "undefined" && typeof window.Razorpay === "function") {
      resolve(true);
      return;
    }
    const existing = document.getElementById("razorpay-checkout-js");
    if (existing) {
      existing.addEventListener("load", () => resolve(typeof window.Razorpay === "function"), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.id = "razorpay-checkout-js";
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(typeof window.Razorpay === "function");
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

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

const PLAN_ICON_MAP = {
  crown: WorkspacePremiumIcon,
  card_membership: CardMembershipIcon,
  star: StarIcon,
  diamond: DiamondIcon,
  verified: VerifiedIcon,
  loyalty: LoyaltyIcon,
  award: EmojiEventsIcon,
  bolt: BoltIcon,
};

const PlanBadgeIcon = ({ icon = "crown" }) => {
  const IconComp = PLAN_ICON_MAP[icon] || WorkspacePremiumIcon;
  return <IconComp style={{ fontSize: 14 }} />;
};

const getPlanCtaLabel = ({ isPaid }) => (isPaid ? "Join Now" : "Claim Tier / Activate");

const formatReadableDate = (value, settings = null) =>
  formatMembershipDateValue(value, settings, false);

const getFormattedMemberDate = (membership, field) => {
  if (!membership) return "";
  return (
    membership[`${field}Formatted`] ||
    formatMembershipDateValue(membership[field], membership.dateTimeSettings, false)
  );
};

const computeExtendedDateLabel = (baseIso, durationDays, settings = null) => {
  if (!baseIso || !Number(durationDays)) return "";
  const baseMs = new Date(baseIso).getTime();
  if (!Number.isFinite(baseMs)) return "";
  return formatReadableDate(new Date(baseMs + Number(durationDays) * 86400 * 1000).toISOString(), settings);
};

const getPlanBranchSummary = (plan, { compact = false } = {}) => {
  const branchNames = Array.isArray(plan?.eligibleBranches)
    ? plan.eligibleBranches.map((b) => b.branchname).filter(Boolean)
    : [];
  const currLabel = plan?.currency ? `All ${String(plan.currency).toUpperCase()} Branches` : "All Branches";
  if (plan?.planLevel === "business") {
    if (compact) return currLabel;
    return branchNames.length > 0 ? branchNames.join(", ") : currLabel;
  }
  if (branchNames.length === 0) return currLabel;
  if (compact && branchNames.length > 1) return `${branchNames.length} Branches`;
  return branchNames.join(", ");
};

const GatewayLogo = ({ id }) => {
  const key = String(id || "").toLowerCase().trim();
  const path = GATEWAY_LOGO_PATHS[key];
  return (
    <div className={`gateway-logo-badge ${path ? `${key}-logo` : "default-logo"}`} aria-hidden="true">
      {path ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor">
          <path d={path} />
        </svg>
      ) : (
        <CreditCardOutlinedIcon fontSize="small" />
      )}
    </div>
  );
};

const PlanShimmerCard = () => (
  <div className="plan-card shimmer-tile">
    <div className="shimmer-bar" />
    <div className="plan-card-body">
      <div className="shimmer-line line-pill" />
      <div className="shimmer-line line-title" />
      <div className="shimmer-line line-price" />
      <div className="plan-card-divider" />
      <div className="shimmer-line line-meta" />
      <div className="shimmer-line line-meta short" />
      <div className="shimmer-line line-btn" />
    </div>
  </div>
);

const MembershipPage = () => {
  const { translations = {}, isRtl } = useLanguage();
  const { showSnackbar } = useSnackbar();
  const { business, membershipEnabled } = useWebsiteStatus();
  const location = useLocation();
  const navigate = useNavigate();

  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState([]);
  const [activeMembership, setActiveMembership] = useState(null);
  const [scheduledMembership, setScheduledMembership] = useState(null);
  const [hasPriorMembership, setHasPriorMembership] = useState(false);
  const [currencyMeta, setCurrencyMeta] = useState(null);
  const [gatewaysInfo, setGatewaysInfo] = useState({ onlineEnabled: false, gateways: [] });

  const [detailPlan, setDetailPlan] = useState(null);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [selectedProvider, setSelectedProvider] = useState("");
  const [processingPayment, setProcessingPayment] = useState(false);
  const handledReturnTxnsRef = useRef(new Set());

  const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : "";
  const subdomain = getWebsiteSubdomain();
  const branchId = selectedBranch?.branchid ?? selectedBranch?._id ?? currencyMeta?.branchId ?? "";

  const formatAmt = useMemo(
    () => createMembershipAmountFormatter(currencyMeta, selectedBranch),
    [currencyMeta, selectedBranch]
  );

  const loadMembershipData = useCallback(async () => {
    if (!subdomain) return;
    setLoading(true);
    try {
      const activeBranchKey = selectedBranch?._id || selectedBranch?.branchid || null;
      const plansRes = await fetchWebsiteMembershipPlans({ subdomain, branchId: activeBranchKey });

      setPlans(Array.isArray(plansRes?.plans) ? plansRes.plans : []);
      if (plansRes?.currencyMeta) setCurrencyMeta(plansRes.currencyMeta);

      const resolvedBranchId = selectedBranch?._id || selectedBranch?.branchid || plansRes?.currencyMeta?.branchId;
      const [gwRes, historyRes] = await Promise.all([
        resolvedBranchId
          ? fetchWebsitePaymentGateways({ branchId: resolvedBranchId, subdomain })
          : Promise.resolve(null),
        customerId
          ? fetchWebsiteMembershipHistory({ customerId, branchId: resolvedBranchId, subdomain })
          : Promise.resolve(null),
      ]);

      if (gwRes) {
        setGatewaysInfo(gwRes || { onlineEnabled: false, gateways: [] });
        if (Array.isArray(gwRes?.gateways) && gwRes.gateways.length > 0) {
          const firstProvider = gwRes.gateways[0].provider || gwRes.gateways[0].id || "";
          setSelectedProvider((prev) => prev || firstProvider);
        }
      }

      if (historyRes) {
        const list = Array.isArray(historyRes?.memberships) ? historyRes.memberships : [];
        const active =
          (historyRes?.activeMembership?.status === "active" ? historyRes.activeMembership : null) ||
          list.find((m) => m.status === "active") ||
          null;
        const scheduled =
          historyRes?.scheduledMembership ||
          list.find((m) => m.status === "scheduled") ||
          null;
        setActiveMembership(active);
        setScheduledMembership(scheduled);
        setHasPriorMembership(list.length > 0);
      } else {
        setActiveMembership(null);
        setScheduledMembership(null);
        setHasPriorMembership(false);
      }
    } catch (err) {
      console.error("Failed loading website membership data:", err);
    } finally {
      setLoading(false);
    }
  }, [subdomain, selectedBranch, customerId]);

  useEffect(() => {
    document.title = `${translations.membership || "Membership"} | ${business?.businessname || "SavoryOps"}`;
  }, [translations, business]);

  useEffect(() => {
    const handleBranch = (e) => {
      if (e?.detail) setSelectedBranch(e.detail);
    };
    window.addEventListener("branchChange", handleBranch);
    return () => window.removeEventListener("branchChange", handleBranch);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      loadMembershipData();
    }, 0);
    return () => clearTimeout(t);
  }, [loadMembershipData]);

  // Verify Stripe / PayPal return redirect automatically
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const paymentStatus = params.get("payment_status");
    const txn = params.get("txn");
    if (!paymentStatus || !txn || !subdomain) return;

    const returnKey = `${paymentStatus}:${txn}`;
    if (handledReturnTxnsRef.current.has(returnKey)) return;
    handledReturnTxnsRef.current.add(returnKey);

    const handleReturn = async () => {
      if (paymentStatus === "cancel") {
        showSnackbar(translations.paymentcancelled || "Membership payment was cancelled.", "warning");
        navigate("/membership", { replace: true });
        return;
      }
      if (paymentStatus === "success") {
        setProcessingPayment(true);
        try {
          const res = await fetch(`${adminPanelBackendPath}/Website/Membership/VerifyPaymentAndComplete`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "x-user": "admin",
              "x-subdomain": subdomain,
            },
            body: JSON.stringify({
              transactionRef: txn,
              branchId,
              sessionId: params.get("session_id") || "",
              token: params.get("token") || "",
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data?.membership) {
            if (data.membership.status === "scheduled") {
              const planLabel = data.membership.planname || data.membership.planSnapshot?.planname || "Your new plan";
              const startsOn = getFormattedMemberDate(data.membership, "startDate");
              showSnackbar(
                `${planLabel} scheduled! It will start automatically on ${startsOn}.`,
                "success"
              );
            } else {
              saveAppliedWebsiteMembership(data.membership);
              showSnackbar("Membership activated! Welcome to VIP perks.", "success");
            }
          } else {
            showSnackbar(data?.message || "Payment verification failed.", "error");
          }
        } catch {
          showSnackbar("Unable to verify payment right now.", "error");
        } finally {
          setProcessingPayment(false);
          navigate("/membership", { replace: true });
          loadMembershipData();
        }
      }
    };
    handleReturn();
  }, [location.search, subdomain, branchId, navigate, showSnackbar, translations, loadMembershipData]);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        if (checkoutPlan && !processingPayment) setCheckoutPlan(null);
        else if (detailPlan) setDetailPlan(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [detailPlan, checkoutPlan, processingPayment]);

  const handleJoinOrRenewClick = (plan) => {
    if (!customerId) {
      navigate("/signin", { state: { from: "/membership" } });
      return;
    }
    const actionState = getPlanActionState(plan);
    if (actionState.disabled) {
      if (actionState.helperText) {
        showSnackbar(actionState.helperText, "info");
      }
      return;
    }
    const upfront = Number(plan.price || 0) + (hasPriorMembership ? 0 : Number(plan.signupFee || 0));
    if (plan.planType !== "paid" || upfront <= 0) {
      handleFreeOrTierEnroll(plan);
      return;
    }
    setCheckoutPlan(plan);
  };

  const handleFreeOrTierEnroll = async (plan) => {
    setProcessingPayment(true);
    try {
      const res = await fetch(`${adminPanelBackendPath}/Website/Membership/EnrollFreeOrTier`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user": "admin",
          "x-subdomain": subdomain,
        },
        body: JSON.stringify({
          customerId,
          planId: plan.planid,
          branchId,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.membership) {
        if (data.membership.status === "scheduled") {
          showSnackbar(
            data.message ||
            `Scheduled! Your new plan will start automatically on ${getFormattedMemberDate(data.membership, "startDate")}.`,
            "success"
          );
        } else {
          saveAppliedWebsiteMembership(data.membership);
          showSnackbar(data.message || "Membership activated!", "success");
        }
        loadMembershipData();
      } else {
        showSnackbar(data?.message || "Unable to activate tier.", "error");
      }
    } catch {
      showSnackbar("Server error activating membership.", "error");
    } finally {
      setProcessingPayment(false);
    }
  };

  const handleOnlineMembershipPay = async () => {
    if (!checkoutPlan || !selectedProvider) return;
    setProcessingPayment(true);
    try {
      const sessionRes = await fetch(`${adminPanelBackendPath}/Website/Membership/CreatePaymentSession`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-user": "admin",
          "x-subdomain": subdomain,
        },
        body: JSON.stringify({
          customerId,
          planId: checkoutPlan.planid,
          branchId,
          provider: selectedProvider,
          idempotencyKey: `web_mem_${customerId}_${checkoutPlan.planid}_${Date.now()}`,
        }),
      });

      const sessionData = await sessionRes.json().catch(() => ({}));
      if (!sessionRes.ok) {
        showSnackbar(sessionData?.message || "Unable to start payment session.", "error");
        setProcessingPayment(false);
        return;
      }

      if (sessionData.alreadyPaid) {
        setCheckoutPlan(null);
        loadMembershipData();
        setProcessingPayment(false);
        return;
      }

      const { provider, session, transactionRef } = sessionData;
      if (provider === "stripe" && session?.checkoutUrl) {
        window.location.href = session.checkoutUrl;
        return;
      }
      if (provider === "paypal" && session?.approvalUrl) {
        window.location.href = session.approvalUrl;
        return;
      }
      if (provider === "razorpay" && session?.providerOrderId) {
        const ok = await loadRazorpayScript();
        if (!ok) {
          showSnackbar("Unable to load Razorpay Checkout.", "error");
          setProcessingPayment(false);
          return;
        }
        const rzp = new window.Razorpay({
          key: session.publicKey,
          order_id: session.providerOrderId,
          name: business?.businessname || "SavoryOps",
          description: `${checkoutPlan.planname} Membership`,
          theme: { color: resolvePlanAccent(checkoutPlan.badgeColor) },
          handler: async (response) => {
            try {
              const verifyRes = await fetch(`${adminPanelBackendPath}/Website/Membership/VerifyPaymentAndComplete`, {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  "x-user": "admin",
                  "x-subdomain": subdomain,
                },
                body: JSON.stringify({
                  transactionRef,
                  branchId,
                  verificationPayload: response,
                }),
              });
              const verifyData = await verifyRes.json().catch(() => ({}));
              if (verifyRes.ok && verifyData?.membership) {
                setCheckoutPlan(null);
                if (verifyData.membership.status === "scheduled") {
                  const planLabel = verifyData.membership.planname || verifyData.membership.planSnapshot?.planname || "Your new plan";
                  const startsOn = getFormattedMemberDate(verifyData.membership, "startDate");
                  showSnackbar(
                    `${planLabel} scheduled! It will start automatically on ${startsOn}.`,
                    "success"
                  );
                } else {
                  saveAppliedWebsiteMembership(verifyData.membership);
                  showSnackbar("Membership activated!", "success");
                }
                loadMembershipData();
              } else {
                showSnackbar(verifyData?.message || "Payment verification failed.", "error");
              }
            } catch {
              showSnackbar("Payment verification failed.", "error");
            } finally {
              setProcessingPayment(false);
            }
          },
          modal: {
            ondismiss: () => setProcessingPayment(false),
          },
        });
        rzp.open();
        return;
      }

      showSnackbar("Unsupported gateway session returned.", "error");
      setProcessingPayment(false);
    } catch {
      showSnackbar("Payment initialization failed.", "error");
      setProcessingPayment(false);
    }
  };

  const getPlanActionState = useCallback(
    (plan) => {
      const isPaid = plan.planType === "paid" && Number(plan.price || 0) + Number(plan.signupFee || 0) > 0;
      const durationDays = Number(plan.durationDays || 0);
      const isCurrentActive = Boolean(
        activeMembership && Number(activeMembership.planid) === Number(plan.planid)
      );
      const isQueuedPlan = Boolean(
        scheduledMembership && Number(scheduledMembership.planid) === Number(plan.planid)
      );

      if (isQueuedPlan) {
        const startsOn = getFormattedMemberDate(scheduledMembership, "startDate");
        return {
          mode: "already_queued",
          disabled: true,
          chipText: "Upcoming",
          chipClass: "plan-upcoming-chip",
          ctaLabel: startsOn ? `Scheduled • Starts ${startsOn}` : "Scheduled Next",
          helperText: startsOn
            ? `Starts automatically on ${startsOn} when your current plan ends.`
            : "Scheduled to start after your current plan ends.",
        };
      }

      if (isCurrentActive) {
        const endsOn = getFormattedMemberDate(activeMembership, "endDate");
        if (!activeMembership.endDate) {
          return {
            mode: "current_lifetime",
            disabled: true,
            chipText: "Current Plan",
            chipClass: "plan-current-chip",
            ctaLabel: "Current Plan • Lifetime",
            helperText: "Your Lifetime membership is active.",
          };
        }
        if (isPaid && durationDays > 0) {
          const extendedUntil = computeExtendedDateLabel(
            activeMembership.endDate,
            durationDays,
            activeMembership.dateTimeSettings
          );
          return {
            mode: "renew",
            disabled: false,
            chipText: "Current Plan",
            chipClass: "plan-current-chip",
            ctaLabel: `Renew Early (+${durationDays} Days)`,
            helperText: extendedUntil
              ? `Extends your active plan from ${endsOn} to ${extendedUntil}.`
              : `Extends your active plan beyond ${endsOn}.`,
          };
        }
        return {
          mode: "current_active",
          disabled: true,
          chipText: "Current Plan",
          chipClass: "plan-current-chip",
          ctaLabel: endsOn ? `Active until ${endsOn}` : "Current Plan",
          helperText: endsOn ? `Active until ${endsOn}.` : "Currently active.",
        };
      }

      if (activeMembership) {
        if (!activeMembership.endDate) {
          return {
            mode: "blocked_lifetime",
            disabled: true,
            chipText: "",
            chipClass: "",
            ctaLabel: "Lifetime Plan Active",
            helperText: "You already have a Lifetime membership active.",
          };
        }
        if (scheduledMembership) {
          const queuedName = scheduledMembership.planname || scheduledMembership.planSnapshot?.planname || "another plan";
          const startsOn = getFormattedMemberDate(scheduledMembership, "startDate");
          return {
            mode: "blocked_queued",
            disabled: true,
            chipText: "",
            chipClass: "",
            ctaLabel: "Upcoming Plan Scheduled",
            helperText: startsOn
              ? `${queuedName} is already queued for ${startsOn}.`
              : `${queuedName} is already queued.`,
          };
        }

        const currentName = activeMembership.planname || activeMembership.planSnapshot?.planname || "your current plan";
        const startsOn = getFormattedMemberDate(activeMembership, "endDate");
        return {
          mode: "queue",
          disabled: false,
          chipText: "",
          chipClass: "",
          ctaLabel: "Schedule Next Plan",
          helperText: startsOn
            ? `Your new plan will start automatically on ${startsOn} when your ${currentName} ends.`
            : `Your new plan will start automatically when your ${currentName} ends.`,
        };
      }

      return {
        mode: "new",
        disabled: false,
        chipText: "",
        chipClass: "",
        ctaLabel: getPlanCtaLabel({ isPaid }),
        helperText: "",
      };
    },
    [activeMembership, scheduledMembership]
  );

  if (!membershipEnabled && !loading) {
    return (
      <div className={`membership-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
        <Breadcrumbs items={[{ label: translations.home || "Home", path: "/" }, { label: translations.membership || "Membership" }]} />
        <div className="membership-container">
          <div className="membership-empty-state">
            <div className="empty-icon-wrap">
              <CardMembershipIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">
              {translations.membershipunavailable || "Membership program is currently unavailable"}
            </h2>
            <p className="empty-subtitle">
              Check back later or explore our current menu and offers.
            </p>
            <button
              type="button"
              className="empty-add-btn"
              onClick={() => navigate("/menu")}
            >
              <RestaurantMenuIcon fontSize="small" />
              <span>{translations.exploremenu || "Explore Menu"}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`membership-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
      <Breadcrumbs
        items={[{ label: translations.home || "Home", path: "/" }, { label: translations.membership || "Membership" }]}
      />
      <div className="membership-container">
        {!loading && (activeMembership || scheduledMembership) && (
          <div className="membership-active-status-banner">
            <div className="status-banner-main">
              <div className="status-banner-icon">
                <WorkspacePremiumIcon fontSize="small" />
              </div>
              <div className="status-banner-copy">
                {activeMembership && (
                  <p className="status-banner-title">
                    Active Plan: <strong>{activeMembership.planname || activeMembership.planSnapshot?.planname || "Membership"}</strong>
                    <span className="status-banner-meta">
                      {activeMembership.endDate
                        ? ` · Valid until ${getFormattedMemberDate(activeMembership, "endDate")}`
                        : " · Lifetime"}
                    </span>
                  </p>
                )}
                {scheduledMembership ? (
                  <p className="status-banner-sub">
                    Queued Next: <strong>{scheduledMembership.planname || scheduledMembership.planSnapshot?.planname || "New Plan"}</strong> — starts automatically on{" "}
                    <strong>{getFormattedMemberDate(scheduledMembership, "startDate")}</strong>.
                  </p>
                ) : activeMembership?.endDate ? (
                  <p className="status-banner-sub">
                    Selecting another plan will schedule it to start automatically on{" "}
                    <strong>{getFormattedMemberDate(activeMembership, "endDate")}</strong> when your current plan ends.
                  </p>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              className="status-banner-link-btn"
              onClick={() => navigate("/membershiphistory")}
            >
              <span>View Pass</span>
              <ArrowForwardIcon style={{ fontSize: 15 }} />
            </button>
          </div>
        )}

        {loading ? (
          <div className="plans-grid">
            {[1, 2, 3].map((k) => (
              <PlanShimmerCard key={k} />
            ))}
          </div>
        ) : plans.length === 0 ? (
          <div className="membership-empty-state">
            <div className="empty-icon-wrap">
              <CardMembershipIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">No membership plans found</h2>
            <p className="empty-subtitle">
              {selectedBranch?.currency
                ? `No membership plans are currently available for ${selectedBranch.branchname || "this branch"} (${String(selectedBranch.currency).toUpperCase()}). Switch branches or check back later.`
                : "Check back later for new membership plans or browse our latest menu and offers."}
            </p>
            <button
              type="button"
              className="empty-add-btn"
              onClick={() => navigate("/menu")}
            >
              <RestaurantMenuIcon fontSize="small" />
              <span>{translations.exploremenu || "Explore Menu"}</span>
            </button>
          </div>
        ) : (
          <div className="plans-grid">
            {plans.map((plan) => {
              const isPaid = plan.planType === "paid" && Number(plan.price || 0) + Number(plan.signupFee || 0) > 0;
              const canJoinPaid = !isPaid || gatewaysInfo.onlineEnabled;
              const accentColor = resolvePlanAccent(plan.badgeColor);
              const compactPerks = buildPlanPerks(plan, formatAmt, { compact: true });
              const visiblePerks = compactPerks.slice(0, 3);
              const hiddenPerksCount = Math.max(0, compactPerks.length - visiblePerks.length);
              const durationText =
                Number(plan.durationDays || 0) > 0
                  ? `${plan.durationDays} Days`
                  : "Lifetime";
              const branchesLabel = getPlanBranchSummary(plan, { compact: true });
              const allowStacking = Boolean(plan.benefits?.allowCouponStacking);
              const actionState = getPlanActionState(plan);

              return (
                <div
                  key={plan.planid}
                  className={`plan-card ${actionState.mode.startsWith("current") ? "is-current-plan" : ""} ${actionState.mode === "already_queued" ? "is-queued-plan" : ""}`}
                >
                  <div
                    className="plan-card-accent-bar"
                    style={{ background: `linear-gradient(90deg, ${accentColor} 0%, #22c55e 100%)` }}
                  />
                  <div className="plan-card-body">
                    <div className="plan-card-top">
                      <span className="plan-badge" style={{ background: accentColor }}>
                        <PlanBadgeIcon icon={plan.icon} />
                        {plan.badgeText || "VIP"}
                      </span>
                      <div className="plan-top-chips">
                        {actionState.chipText && (
                          <span className={actionState.chipClass}>{actionState.chipText}</span>
                        )}
                        <span className="plan-type-chip">{getPlanTypeLabel(plan.planType)}</span>
                      </div>
                    </div>

                    <div className="plan-header-block">
                      <h3 className="plan-name">{plan.planname}</h3>
                      {plan.tagline && (
                        <p className="plan-tagline is-clamped" title={plan.tagline}>
                          {plan.tagline}
                        </p>
                      )}
                    </div>

                    <div className="plan-price-row">
                      <span className="price">{isPaid ? formatAmt(plan.price, plan) : "Free"}</span>
                      {isPaid && <span className="cycle">/ {formatCycleLabel(plan.billingCycle)}</span>}
                    </div>
                    {Number(plan.signupFee || 0) > 0 && (
                      <div className="plan-signup-fee">
                        + {formatAmt(plan.signupFee, plan)} one-time signup fee
                      </div>
                    )}
                    {isPaid && Array.isArray(plan.taxes) && plan.taxes.length > 0 && (() => {
                      const cardBreak = computePlanCheckoutBreakdown(plan, { hasPriorMembership });
                      if (cardBreak.exclusiveTaxes.length > 0) {
                        return (
                          <div className="plan-tax-hint is-exclusive">
                            + {formatAmt(cardBreak.exclusiveTaxAmount, plan)} tax ({cardBreak.exclusiveTaxes.map((t) => `${t.taxname} ${t.taxtype === "fixed" ? formatAmt(t.price, plan) : `${t.price}%`}`).join(", ")})
                          </div>
                        );
                      }
                      if (cardBreak.inclusiveTaxes.length > 0) {
                        return <div className="plan-tax-hint">Incl. taxes</div>;
                      }
                      return null;
                    })()}

                    <div className="plan-specs-card">
                      <div className="plan-spec-row">
                        <span className="plan-spec-label">
                          <ScheduleIcon className="plan-spec-icon" />
                          <span>Validity</span>
                        </span>
                        <span className="plan-spec-value">{durationText}</span>
                      </div>
                      <div className="plan-spec-row">
                        <span className="plan-spec-label">
                          <StorefrontIcon className="plan-spec-icon" />
                          <span>Branches</span>
                        </span>
                        <span className="plan-spec-value">{branchesLabel}</span>
                      </div>
                      <div className="plan-spec-row">
                        <span className="plan-spec-label">
                          <LocalOfferOutlinedIcon className="plan-spec-icon" />
                          <span>Promo Coupons</span>
                        </span>
                        <span className={`plan-spec-badge ${allowStacking ? "is-allowed" : "is-restricted"}`}>
                          {allowStacking ? "Allowed" : "Not Allowed"}
                        </span>
                      </div>
                    </div>

                    {visiblePerks.length > 0 && (
                      <ul className="plan-perks is-compact">
                        {visiblePerks.map((perk) => (
                          <li key={perk.key}>
                            <span className="perk-check-icon">
                              <CheckIcon fontSize="inherit" />
                            </span>
                            <span>{perk.text}</span>
                          </li>
                        ))}
                      </ul>
                    )}

                    <div className="plan-card-footer">
                      <button
                        type="button"
                        className="plan-details-link-btn"
                        onClick={() => setDetailPlan(plan)}
                      >
                        <span>
                          {hiddenPerksCount > 0
                            ? `View Full Details (+${hiddenPerksCount} more)`
                            : "View Full Details"}
                        </span>
                        <ArrowForwardIcon style={{ fontSize: 15 }} />
                      </button>

                      {canJoinPaid ? (
                        <>
                          <button
                            type="button"
                            className={`plan-cta-btn ${actionState.mode === "queue" ? "is-schedule-btn" : ""}`}
                            disabled={processingPayment || actionState.disabled}
                            onClick={() => handleJoinOrRenewClick(plan)}
                          >
                            {actionState.ctaLabel}
                          </button>
                          {actionState.mode === "queue" && actionState.helperText && (
                            <p className="plan-queue-hint">{actionState.helperText}</p>
                          )}
                        </>
                      ) : (
                        <div className="plan-counter-notice">
                          Enroll at Counter — Visit any branch to join this plan.
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Full Plan Details Modal */}
      {detailPlan && (() => {
        const isPaid = detailPlan.planType === "paid" && Number(detailPlan.price || 0) + Number(detailPlan.signupFee || 0) > 0;
        const canJoinPaid = !isPaid || gatewaysInfo.onlineEnabled;
        const accentColor = resolvePlanAccent(detailPlan.badgeColor);
        const detailActionState = getPlanActionState(detailPlan);
        const allPerks = buildPlanPerks(detailPlan, formatAmt, { compact: false }).filter(
          (perk) => !perk.key.startsWith("allowance-")
        );
        const allowances = Array.isArray(detailPlan.itemAllowances) ? detailPlan.itemAllowances : [];
        const orderTypes = Array.isArray(detailPlan.ordertypes) ? detailPlan.ordertypes.filter(Boolean) : [];
        const branchesText = getPlanBranchSummary(detailPlan, { compact: false });
        const allowStacking = Boolean(detailPlan.benefits?.allowCouponStacking);
        const birthdayPerk = String(detailPlan.benefits?.birthdayPerkText || "").trim();
        const durationText =
          Number(detailPlan.durationDays || 0) > 0
            ? `${detailPlan.durationDays} Days Validity`
            : "Lifetime Validity";

        return (
          <div className="membership-checkout-modal-backdrop" onClick={() => setDetailPlan(null)}>
            <div className="membership-detail-modal" onClick={(e) => e.stopPropagation()}>
              <div
                className="detail-modal-accent-bar"
                style={{ background: `linear-gradient(90deg, ${accentColor} 0%, #22c55e 100%)` }}
              />
              <div className="detail-modal-inner">
                <div className="modal-header-row">
                  <div className="detail-modal-badges">
                    <span className="plan-badge" style={{ background: accentColor }}>
                      <PlanBadgeIcon icon={detailPlan.icon} />
                      {detailPlan.badgeText || "VIP"}
                    </span>
                    {detailActionState.chipText && (
                      <span className={detailActionState.chipClass}>{detailActionState.chipText}</span>
                    )}
                    <span className="plan-type-chip">{getPlanTypeLabel(detailPlan.planType)}</span>
                  </div>
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => setDetailPlan(null)}
                  >
                    <CloseIcon fontSize="small" />
                  </button>
                </div>

                <div className="detail-modal-title-row">
                  <div>
                    <h3>{detailPlan.planname}</h3>
                    {detailPlan.tagline && <p className="detail-modal-tagline">{detailPlan.tagline}</p>}
                  </div>
                  <div className="detail-modal-price-box">
                    <span className="price">{isPaid ? formatAmt(detailPlan.price, detailPlan) : "Free"}</span>
                    {isPaid && <span className="cycle">/ {formatCycleLabel(detailPlan.billingCycle)}</span>}
                    {Number(detailPlan.signupFee || 0) > 0 && (
                      <div className="detail-signup-note">
                        + {formatAmt(detailPlan.signupFee, detailPlan)} signup fee
                      </div>
                    )}
                    {isPaid && Array.isArray(detailPlan.taxes) && detailPlan.taxes.length > 0 && (() => {
                      const detailBreak = computePlanCheckoutBreakdown(detailPlan, { hasPriorMembership });
                      if (detailBreak.exclusiveTaxes.length > 0) {
                        return (
                          <div className="detail-signup-note">
                            + {formatAmt(detailBreak.exclusiveTaxAmount, detailPlan)} tax · Total {formatAmt(detailBreak.totalPayable, detailPlan)}
                          </div>
                        );
                      }
                      if (detailBreak.inclusiveTaxes.length > 0) {
                        return <div className="detail-signup-note">Incl. taxes</div>;
                      }
                      return null;
                    })()}
                  </div>
                </div>

                <div className="detail-specs-grid">
                  <div className="detail-spec-cell">
                    <span className="detail-spec-label">Validity</span>
                    <span className="detail-spec-val">{durationText}</span>
                  </div>
                  <div className="detail-spec-cell">
                    <span className="detail-spec-label">Promo Coupons</span>
                    <span className={`plan-spec-badge ${allowStacking ? "is-allowed" : "is-restricted"}`}>
                      {allowStacking ? "Allowed" : "Not Allowed"}
                    </span>
                  </div>
                  <div className="detail-spec-cell is-full">
                    <span className="detail-spec-label">Eligible Branches</span>
                    <span className="detail-spec-val">{branchesText}</span>
                  </div>
                </div>

                {allPerks.length > 0 && (
                  <div className="detail-modal-section">
                    <span className="plan-section-mini-label">Plan Benefits & Rules</span>
                    <ul className="plan-perks">
                      {allPerks.map((perk) => (
                        <li key={perk.key}>
                          <span className="perk-check-icon">
                            <CheckIcon fontSize="inherit" />
                          </span>
                          <span>{perk.text}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {allowances.length > 0 && (
                  <div className="detail-modal-section">
                    <span className="plan-section-mini-label">Free Item Allowances ({allowances.length})</span>
                    <div className="detail-allowance-pills">
                      {allowances.map((a, idx) => (
                        <span key={`${a.itemid}_${idx}`} className="detail-allowance-pill">
                          {a.itemname || `Item #${a.itemid}`} · {a.maxQtyPerPeriod || 1}/{formatAllowancePeriod(a.period)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {birthdayPerk && (
                  <div className="detail-modal-section">
                    <span className="plan-section-mini-label">Birthday Perk</span>
                    <div className="detail-birthday-box">
                      <CakeOutlinedIcon className="birthday-icon" />
                      <span>{birthdayPerk}</span>
                    </div>
                  </div>
                )}

                {orderTypes.length > 0 && (
                  <div className="detail-modal-section">
                    <span className="plan-section-mini-label">Valid Order Types</span>
                    <div className="plan-ordertype-chips">
                      {orderTypes.map((ot) => (
                        <span key={ot} className="plan-ordertype-chip">
                          {ot}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {detailPlan.termsAndConditions && (
                  <div className="detail-modal-section">
                    <span className="plan-section-mini-label">Terms & Conditions</span>
                    <div className="plan-terms-box">
                      <p>{detailPlan.termsAndConditions}</p>
                    </div>
                  </div>
                )}

                <div className="detail-modal-footer">
                  <button
                    type="button"
                    className="detail-modal-secondary-btn"
                    onClick={() => setDetailPlan(null)}
                  >
                    Close
                  </button>
                  {canJoinPaid ? (
                    <button
                      type="button"
                      className={`plan-cta-btn ${detailActionState.mode === "queue" ? "is-schedule-btn" : ""}`}
                      disabled={processingPayment || detailActionState.disabled}
                      onClick={() => {
                        const target = detailPlan;
                        setDetailPlan(null);
                        handleJoinOrRenewClick(target);
                      }}
                    >
                      {detailActionState.ctaLabel}
                    </button>
                  ) : (
                    <div className="plan-counter-notice">
                      Enroll at Counter — Visit any branch to join.
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Payment Gateway Checkout Modal */}
      {checkoutPlan && (() => {
        const checkoutActionState = getPlanActionState(checkoutPlan);
        const breakdown = computePlanCheckoutBreakdown(checkoutPlan, { hasPriorMembership });
        const formattedTotalPayable = formatAmt(breakdown.totalPayable, checkoutPlan);
        const payCtaLabel = processingPayment
          ? "Processing..."
          : checkoutActionState.mode === "queue"
            ? `Pay ${formattedTotalPayable} & Schedule`
            : checkoutActionState.mode === "renew"
              ? `Pay ${formattedTotalPayable} & Renew Early`
              : `Pay ${formattedTotalPayable} & Activate`;

        return (
          <div className="membership-checkout-modal-backdrop" onClick={() => !processingPayment && setCheckoutPlan(null)}>
            <div className="membership-checkout-modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header-row">
                <h3>
                  {checkoutActionState.mode === "queue"
                    ? "Schedule Next Membership"
                    : checkoutActionState.mode === "renew"
                      ? "Renew Membership Early"
                      : "Complete Membership Payment"}
                </h3>
                <button
                  type="button"
                  className="modal-close-btn"
                  onClick={() => !processingPayment && setCheckoutPlan(null)}
                >
                  <CloseIcon fontSize="small" />
                </button>
              </div>
              <div className="modal-checkout-breakdown">
                <div className="breakdown-row">
                  <span>
                    {checkoutPlan.planname} ({formatCycleLabel(checkoutPlan.billingCycle)})
                  </span>
                  <span>{formatAmt(breakdown.planPrice, checkoutPlan)}</span>
                </div>
                {breakdown.signupFee > 0 && (
                  <div className="breakdown-row">
                    <span>One-Time Signup Fee</span>
                    <span>+ {formatAmt(breakdown.signupFee, checkoutPlan)}</span>
                  </div>
                )}
                {breakdown.signupFeeWaived && (
                  <div className="breakdown-row is-muted">
                    <span>One-Time Signup Fee (Waived)</span>
                    <span>{formatAmt(0, checkoutPlan)}</span>
                  </div>
                )}
                {breakdown.exclusiveTaxes.length > 0 && (
                  <>
                    <div className="breakdown-row is-subtotal">
                      <span>Subtotal</span>
                      <span>{formatAmt(breakdown.baseAmount, checkoutPlan)}</span>
                    </div>
                    {breakdown.exclusiveTaxes.map((tx, idx) => (
                      <div key={tx.taxid || idx} className="breakdown-row is-tax">
                        <span>
                          {tx.taxname} ({tx.taxtype === "fixed" ? formatAmt(tx.price, checkoutPlan) : `${tx.price}%`})
                        </span>
                        <span>+ {formatAmt(tx.calculatedAmount, checkoutPlan)}</span>
                      </div>
                    ))}
                  </>
                )}
                <div className="breakdown-row is-total">
                  <span>Total Payable</span>
                  <span>{formattedTotalPayable}</span>
                </div>
                {breakdown.inclusiveTaxes.length > 0 && (
                  <div className="breakdown-inclusive-note">
                    Includes inclusive tax
                    {breakdown.inclusiveTaxes.length > 1 ? "es" : ""}:{" "}
                    {breakdown.inclusiveTaxes
                      .map(
                        (tx) =>
                          `${tx.taxname} (${tx.taxtype === "fixed" ? formatAmt(tx.price, checkoutPlan) : `${tx.price}%`} · ${formatAmt(tx.calculatedAmount, checkoutPlan)})`
                      )
                      .join(", ")}
                  </div>
                )}
              </div>

              {checkoutActionState.helperText && (
                <div className="modal-queue-notice">
                  <ScheduleIcon style={{ fontSize: 18, flexShrink: 0 }} />
                  <span>{checkoutActionState.helperText}</span>
                </div>
              )}

              <div className="gateway-options-list">
                {gatewaysInfo.gateways.map((gw) => {
                  const gwId = gw.provider || gw.id;
                  const gwKey = String(gwId || "").toLowerCase().trim();
                  const gwLabel = gw.displayName || gw.name || gwId;
                  const subtitleKey = GATEWAY_SUBTITLE_KEYS[gwKey] || "creditdebitcardnetbanking";
                  const isSelected = selectedProvider === gwId;
                  return (
                    <button
                      key={gwId}
                      type="button"
                      className={`gateway-option ${isSelected ? "selected" : ""}`}
                      onClick={() => setSelectedProvider(gwId)}
                    >
                      <GatewayLogo id={gwId} />
                      <div className="gateway-info">
                        <span className="gateway-title">{translations[gwKey] || gwLabel}</span>
                        <span className="gateway-subtitle">{translations[subtitleKey] || "Cards / Online Payment"}</span>
                      </div>
                      {isSelected && <CheckCircleIcon className="gateway-check-icon" />}
                    </button>
                  );
                })}
              </div>


              <button
                type="button"
                className="modal-pay-btn"
                disabled={processingPayment || !selectedProvider}
                onClick={handleOnlineMembershipPay}
              >
                {payCtaLabel}
              </button>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default MembershipPage;