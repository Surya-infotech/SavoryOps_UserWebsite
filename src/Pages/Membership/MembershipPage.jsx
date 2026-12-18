import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CakeOutlinedIcon from "@mui/icons-material/CakeOutlined";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import CheckIcon from "@mui/icons-material/Check";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import CreditCardOutlinedIcon from "@mui/icons-material/CreditCardOutlined";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import ScheduleIcon from "@mui/icons-material/Schedule";
import StorefrontIcon from "@mui/icons-material/Storefront";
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
import { loadRazorpayCheckoutScript } from "../../utils/loadRazorpayScript.js";
import MembershipPlanIcon from "./MembershipPlanIcon.jsx";
import { getSwrCache, setSwrCache } from "../../utils/swrCache.js";
import "../../Scss/Pages/Membership/membershippage.scss";

const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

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

const PlanBadgeIcon = ({ icon = "crown" }) => (
  <MembershipPlanIcon icon={icon} className="plan-badge-icon" />
);

const getPlanCtaLabel = ({ isPaid, translations = {} }) =>
  isPaid ? translations.joinmembership : translations.joinforfree;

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

const getPlanBranchSummary = (plan, { compact = false, translations = {} } = {}) => {
  const branchNames = Array.isArray(plan?.eligibleBranches)
    ? plan.eligibleBranches.map((b) => b.branchname).filter(Boolean)
    : [];
  const currLabel = plan?.currency
    ? `${translations.all} ${String(plan.currency).toUpperCase()} ${translations.branches}`
    : translations.allbranches;
  if (plan?.planLevel === "business") {
    if (compact) return currLabel;
    return branchNames.length > 0 ? branchNames.join(", ") : currLabel;
  }
  if (branchNames.length === 0) return currLabel;
  if (compact && branchNames.length > 1) return `${branchNames.length} ${translations.branches}`;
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
  const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : "";
  const subdomain = getWebsiteSubdomain();
  const activeBranchKeyInitial = selectedBranch?._id || selectedBranch?.branchid || "";
  const membershipCacheKey = `membership:${subdomain || ""}:${activeBranchKeyInitial}:${customerId || ""}`;
  const initialCached = getSwrCache(membershipCacheKey);

  const [loading, setLoading] = useState(!initialCached);
  const [plans, setPlans] = useState(initialCached?.plans || []);
  const [activeMembership, setActiveMembership] = useState(initialCached?.activeMembership || null);
  const [scheduledMembership, setScheduledMembership] = useState(initialCached?.scheduledMembership || null);
  const [hasPriorMembership, setHasPriorMembership] = useState(Boolean(initialCached?.hasPriorMembership));
  const [currencyMeta, setCurrencyMeta] = useState(initialCached?.currencyMeta || null);
  const [gatewaysInfo, setGatewaysInfo] = useState(initialCached?.gatewaysInfo || { onlineEnabled: false, gateways: [] });

  const [detailPlan, setDetailPlan] = useState(null);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [selectedProvider, setSelectedProvider] = useState("");
  const [processingPayment, setProcessingPayment] = useState(false);
  const handledReturnTxnsRef = useRef(new Set());

  const branchId = selectedBranch?.branchid ?? selectedBranch?._id ?? currencyMeta?.branchId ?? "";

  const formatAmt = useMemo(
    () => createMembershipAmountFormatter(currencyMeta, selectedBranch),
    [currencyMeta, selectedBranch]
  );

  const loadMembershipData = useCallback(async () => {
    if (!subdomain) return;
    const activeBranchKey = selectedBranch?._id || selectedBranch?.branchid || null;
    const key = `membership:${subdomain || ""}:${activeBranchKey || ""}:${customerId || ""}`;
    const cached = getSwrCache(key);
    if (cached) {
      setPlans(cached.plans || []);
      if (cached.currencyMeta) setCurrencyMeta(cached.currencyMeta);
      if (cached.gatewaysInfo) setGatewaysInfo(cached.gatewaysInfo);
      setActiveMembership(cached.activeMembership || null);
      setScheduledMembership(cached.scheduledMembership || null);
      setHasPriorMembership(Boolean(cached.hasPriorMembership));
      setLoading(false);
    } else {
      setLoading(true);
    }
    try {
      const plansRes = await fetchWebsiteMembershipPlans({ subdomain, branchId: activeBranchKey });

      const nextPlans = Array.isArray(plansRes?.plans) ? plansRes.plans : [];
      setPlans(nextPlans);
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

      let nextGatewaysInfo = { onlineEnabled: false, gateways: [] };
      if (gwRes) {
        nextGatewaysInfo = gwRes || { onlineEnabled: false, gateways: [] };
        setGatewaysInfo(nextGatewaysInfo);
        if (Array.isArray(gwRes?.gateways) && gwRes.gateways.length > 0) {
          const firstProvider = gwRes.gateways[0].provider || gwRes.gateways[0].id || "";
          setSelectedProvider((prev) => prev || firstProvider);
        }
      }

      let nextActive = null;
      let nextScheduled = null;
      let nextHasPrior = false;
      if (historyRes) {
        const list = Array.isArray(historyRes?.memberships) ? historyRes.memberships : [];
        nextActive =
          (historyRes?.activeMembership?.status === "active" ? historyRes.activeMembership : null) ||
          list.find((m) => m.status === "active") ||
          null;
        nextScheduled =
          historyRes?.scheduledMembership ||
          list.find((m) => m.status === "scheduled") ||
          null;
        nextHasPrior = list.length > 0;
        setActiveMembership(nextActive);
        setScheduledMembership(nextScheduled);
        setHasPriorMembership(nextHasPrior);
      } else {
        setActiveMembership(null);
        setScheduledMembership(null);
        setHasPriorMembership(false);
      }
      setSwrCache(key, {
        plans: nextPlans,
        currencyMeta: plansRes?.currencyMeta || null,
        gatewaysInfo: nextGatewaysInfo,
        activeMembership: nextActive,
        scheduledMembership: nextScheduled,
        hasPriorMembership: nextHasPrior,
      });
    } catch (err) {
      console.error("Failed loading website membership data:", err);
    } finally {
      setLoading(false);
    }
  }, [subdomain, selectedBranch, customerId]);

  useEffect(() => {
    document.title = `${translations.membership} | ${business?.businessname || translations.businessname}`;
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
        showSnackbar(translations.paymentcancelled, "warning");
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
              const planLabel = data.membership.planname || data.membership.planSnapshot?.planname || translations.yournewplan;
              const startsOn = getFormattedMemberDate(data.membership, "startDate");
              showSnackbar(
                `${planLabel} ${translations.scheduledwillstarton} ${startsOn}.`,
                "success"
              );
            } else {
              saveAppliedWebsiteMembership(data.membership);
              showSnackbar(translations.membershipactivatedwelcome, "success");
            }
          } else {
            showSnackbar(data?.message || translations.paymentfailed, "error");
          }
        } catch {
          showSnackbar(translations.unabletoverifypayment, "error");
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
            `${translations.scheduledplanstartsmsg} ${getFormattedMemberDate(data.membership, "startDate")}.`,
            "success"
          );
        } else {
          saveAppliedWebsiteMembership(data.membership);
          showSnackbar(data.message || translations.membershipactivated, "success");
        }
        loadMembershipData();
      } else {
        showSnackbar(data?.message || translations.unabletoactivatetier, "error");
      }
    } catch {
      showSnackbar(translations.servererroractivatingmembership, "error");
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
        showSnackbar(sessionData?.message || translations.unabletostartpaymentsession, "error");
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
        const ok = await loadRazorpayCheckoutScript();
        if (!ok) {
          showSnackbar(translations.unabletoloadrazorpay, "error");
          setProcessingPayment(false);
          return;
        }
        const rzp = new window.Razorpay({
          key: session.publicKey,
          order_id: session.providerOrderId,
          name: business?.businessname || translations.businessname,
          description: `${checkoutPlan.planname} ${translations.membership}`,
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
                  const planLabel = verifyData.membership.planname || verifyData.membership.planSnapshot?.planname || translations.yournewplan;
                  const startsOn = getFormattedMemberDate(verifyData.membership, "startDate");
                  showSnackbar(
                    `${planLabel} ${translations.scheduledwillstarton} ${startsOn}.`,
                    "success"
                  );
                } else {
                  saveAppliedWebsiteMembership(verifyData.membership);
                  showSnackbar(translations.membershipactivated, "success");
                }
                loadMembershipData();
              } else {
                showSnackbar(verifyData?.message || translations.paymentfailed, "error");
              }
            } catch {
              showSnackbar(translations.paymentfailed, "error");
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

      showSnackbar(translations.unsupportedgatewaysession, "error");
      setProcessingPayment(false);
    } catch {
      showSnackbar(translations.paymentinitfailed, "error");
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
          chipText: translations.upcoming,
          chipClass: "plan-upcoming-chip",
          ctaLabel: startsOn ? `${translations.scheduledstarts} ${startsOn}` : translations.schedulednext,
          helperText: startsOn
            ? `${translations.startsautomaticallyonprefix} ${startsOn} ${translations.whencurrentplanends}`
            : translations.scheduledaftercurrentends,
        };
      }

      if (isCurrentActive) {
        const endsOn = getFormattedMemberDate(activeMembership, "endDate");
        if (!activeMembership.endDate) {
          return {
            mode: "current_lifetime",
            disabled: true,
            chipText: translations.currentplan,
            chipClass: "plan-current-chip",
            ctaLabel: translations.currentplanlifetime,
            helperText: translations.lifetimemembershipactive,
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
            chipText: translations.currentplan,
            chipClass: "plan-current-chip",
            ctaLabel: `${translations.renewearly} (+${durationDays} ${translations.days})`,
            helperText: extendedUntil
              ? `${translations.extendsactiveplanfrom} ${endsOn} ${translations.to} ${extendedUntil}.`
              : `${translations.extendsactiveplanbeyond} ${endsOn}.`,
          };
        }
        return {
          mode: "current_active",
          disabled: true,
          chipText: translations.currentplan,
          chipClass: "plan-current-chip",
          ctaLabel: endsOn ? `${translations.activeuntil} ${endsOn}` : translations.currentplan,
          helperText: endsOn ? `${translations.activeuntil} ${endsOn}.` : translations.currentlyactive,
        };
      }

      if (activeMembership) {
        if (!activeMembership.endDate) {
          return {
            mode: "blocked_lifetime",
            disabled: true,
            chipText: "",
            chipClass: "",
            ctaLabel: translations.lifetimeplanactive,
            helperText: translations.alreadylifetimeactive,
          };
        }
        if (scheduledMembership) {
          const queuedName = scheduledMembership.planname || scheduledMembership.planSnapshot?.planname || translations.anotherplan;
          const startsOn = getFormattedMemberDate(scheduledMembership, "startDate");
          return {
            mode: "blocked_queued",
            disabled: true,
            chipText: "",
            chipClass: "",
            ctaLabel: translations.upcomingplanscheduled,
            helperText: startsOn
              ? `${queuedName} ${translations.isalreadyqueuedfor} ${startsOn}.`
              : `${queuedName} ${translations.isalreadyqueued}`,
          };
        }

        const currentName = activeMembership.planname || activeMembership.planSnapshot?.planname || translations.yourcurrentplan;
        const startsOn = getFormattedMemberDate(activeMembership, "endDate");
        return {
          mode: "queue",
          disabled: false,
          chipText: "",
          chipClass: "",
          ctaLabel: translations.schedulenextplan,
          helperText: startsOn
            ? `${translations.yournewplanwillstarton} ${startsOn} ${translations.whenyour} ${currentName} ${translations.ends}`
            : `${translations.yournewplanwillstartauto} ${translations.whenyour} ${currentName} ${translations.ends}`,
        };
      }

      return {
        mode: "new",
        disabled: false,
        chipText: "",
        chipClass: "",
        ctaLabel: getPlanCtaLabel({ isPaid, translations }),
        helperText: "",
      };
    },
    [activeMembership, scheduledMembership, translations]
  );

  if (!membershipEnabled && !loading) {
    return (
      <div className={`membership-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
        <Breadcrumbs items={[{ label: translations.home, path: "/" }, { label: translations.membership }]} />
        <div className="membership-container">
          <div className="membership-empty-state">
            <div className="empty-icon-wrap">
              <CardMembershipIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">
              {translations.membershipunavailable}
            </h2>
            <p className="empty-subtitle">
              {translations.membershipunavailablesubtitle}
            </p>
            <button
              type="button"
              className="empty-add-btn"
              onClick={() => navigate("/menu")}
            >
              <RestaurantMenuIcon fontSize="small" />
              <span>{translations.exploremenu}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={`membership-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
      <Breadcrumbs
        items={[{ label: translations.home, path: "/" }, { label: translations.membership }]}
      />
      <div className="membership-container">
        {!loading && (activeMembership || scheduledMembership) && (
          <div className="membership-active-status-banner">
            <div className="status-banner-main">
              <div className="status-banner-icon">
                <MembershipPlanIcon
                  icon={activeMembership?.icon || scheduledMembership?.icon || "crown"}
                  fontSize="small"
                />
              </div>
              <div className="status-banner-copy">
                {activeMembership && (
                  <p className="status-banner-title">
                    {translations.activeplanlabel} <strong>{activeMembership.planname || activeMembership.planSnapshot?.planname || translations.membership}</strong>
                    <span className="status-banner-meta">
                      {activeMembership.endDate
                        ? ` · ${translations.validuntilprefix} ${getFormattedMemberDate(activeMembership, "endDate")}`
                        : ` · ${translations.lifetime}`}
                    </span>
                  </p>
                )}
                {scheduledMembership ? (
                  <p className="status-banner-sub">
                    {translations.queuednext} <strong>{scheduledMembership.planname || scheduledMembership.planSnapshot?.planname || translations.yournewplan}</strong> — {translations.startsautomaticallyon}{" "}
                    <strong>{getFormattedMemberDate(scheduledMembership, "startDate")}</strong>.
                  </p>
                ) : activeMembership?.endDate ? (
                  <p className="status-banner-sub">
                    {translations.selectnextplanschedulestart}{" "}
                    <strong>{getFormattedMemberDate(activeMembership, "endDate")}</strong> {translations.whencurrentplanends}
                  </p>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              className="status-banner-link-btn"
              onClick={() => navigate("/membershiphistory")}
            >
              <span>{translations.viewpass}</span>
              <ArrowForwardIcon className="plan-link-arrow-icon" />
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
            <h2 className="empty-title">{translations.nomembershipplansfound}</h2>
            <p className="empty-subtitle">
              {selectedBranch?.currency
                ? `${translations.noplansforbranch} ${selectedBranch.branchname || translations.thisbranch} (${String(selectedBranch.currency).toUpperCase()}). ${translations.switchbrancheschecklater}`
                : translations.noplanssubtitle}
            </p>
            <button
              type="button"
              className="empty-add-btn"
              onClick={() => navigate("/menu")}
            >
              <RestaurantMenuIcon fontSize="small" />
              <span>{translations.exploremenu}</span>
            </button>
          </div>
        ) : (
          <div className="plans-grid">
            {plans.map((plan) => {
              const isPaid = plan.planType === "paid" && Number(plan.price || 0) + Number(plan.signupFee || 0) > 0;
              const canJoinPaid = !isPaid || gatewaysInfo.onlineEnabled;
              const accentColor = resolvePlanAccent(plan.badgeColor);
              const compactPerks = buildPlanPerks(plan, formatAmt, { compact: true, translations });
              const visiblePerks = compactPerks.slice(0, 3);
              const hiddenPerksCount = Math.max(0, compactPerks.length - visiblePerks.length);
              const durationText =
                Number(plan.durationDays || 0) > 0
                  ? `${plan.durationDays} ${translations.days}`
                  : translations.lifetime;
              const branchesLabel = getPlanBranchSummary(plan, { compact: true, translations });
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
                        {plan.badgeText || translations.vip}
                      </span>
                      <div className="plan-top-chips">
                        {actionState.chipText && (
                          <span className={actionState.chipClass}>{actionState.chipText}</span>
                        )}
                        <span className="plan-type-chip">{getPlanTypeLabel(plan.planType, translations)}</span>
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
                      <span className="price">{isPaid ? formatAmt(plan.price, plan) : translations.free}</span>
                      {isPaid && <span className="cycle">/ {formatCycleLabel(plan.billingCycle, translations)}</span>}
                    </div>
                    {Number(plan.signupFee || 0) > 0 && (
                      <div className="plan-signup-fee">
                        + {formatAmt(plan.signupFee, plan)} {translations.onetimesignupfee}
                      </div>
                    )}
                    {isPaid && Array.isArray(plan.taxes) && plan.taxes.length > 0 && (() => {
                      const cardBreak = computePlanCheckoutBreakdown(plan, { hasPriorMembership });
                      if (cardBreak.exclusiveTaxes.length > 0) {
                        return (
                          <div className="plan-tax-hint is-exclusive">
                            + {formatAmt(cardBreak.exclusiveTaxAmount, plan)} {translations.tax} ({cardBreak.exclusiveTaxes.map((t) => `${t.taxname || translations.tax} ${t.taxtype === "fixed" ? formatAmt(t.price, plan) : `${t.price}%`}`).join(", ")})
                          </div>
                        );
                      }
                      if (cardBreak.inclusiveTaxes.length > 0) {
                        return <div className="plan-tax-hint">{translations.incltaxes}</div>;
                      }
                      return null;
                    })()}

                    <div className="plan-specs-card">
                      <div className="plan-spec-row">
                        <span className="plan-spec-label">
                          <ScheduleIcon className="plan-spec-icon" />
                          <span>{translations.validity}</span>
                        </span>
                        <span className="plan-spec-value">{durationText}</span>
                      </div>
                      <div className="plan-spec-row">
                        <span className="plan-spec-label">
                          <StorefrontIcon className="plan-spec-icon" />
                          <span>{translations.branches}</span>
                        </span>
                        <span className="plan-spec-value">{branchesLabel}</span>
                      </div>
                      <div className="plan-spec-row">
                        <span className="plan-spec-label">
                          <LocalOfferOutlinedIcon className="plan-spec-icon" />
                          <span>{translations.promocouponslabel}</span>
                        </span>
                        <span className={`plan-spec-badge ${allowStacking ? "is-allowed" : "is-restricted"}`}>
                          {allowStacking ? translations.allowed : translations.notallowed}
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
                            ? `${translations.viewfulldetails} (+${hiddenPerksCount} ${translations.more})`
                            : translations.viewfulldetails}
                        </span>
                        <ArrowForwardIcon className="plan-link-arrow-icon" />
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
                          {translations.enrollatcounterfull}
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
        const allPerks = buildPlanPerks(detailPlan, formatAmt, { compact: false, translations }).filter(
          (perk) => !perk.key.startsWith("allowance-")
        );
        const allowances = Array.isArray(detailPlan.itemAllowances) ? detailPlan.itemAllowances : [];
        const orderTypes = Array.isArray(detailPlan.ordertypes) ? detailPlan.ordertypes.filter(Boolean) : [];
        const branchesText = getPlanBranchSummary(detailPlan, { compact: false, translations });
        const allowStacking = Boolean(detailPlan.benefits?.allowCouponStacking);
        const birthdayPerk = String(detailPlan.benefits?.birthdayPerkText || "").trim();
        const durationText =
          Number(detailPlan.durationDays || 0) > 0
            ? `${detailPlan.durationDays} ${translations.daysvalidity}`
            : translations.lifetimevalidity;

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
                      {detailPlan.badgeText || translations.vip}
                    </span>
                    {detailActionState.chipText && (
                      <span className={detailActionState.chipClass}>{detailActionState.chipText}</span>
                    )}
                    <span className="plan-type-chip">{getPlanTypeLabel(detailPlan.planType, translations)}</span>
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
                    <span className="price">{isPaid ? formatAmt(detailPlan.price, detailPlan) : translations.free}</span>
                    {isPaid && <span className="cycle">/ {formatCycleLabel(detailPlan.billingCycle, translations)}</span>}
                    {Number(detailPlan.signupFee || 0) > 0 && (
                      <div className="detail-signup-note">
                        + {formatAmt(detailPlan.signupFee, detailPlan)} {translations.signupfee}
                      </div>
                    )}
                    {isPaid && Array.isArray(detailPlan.taxes) && detailPlan.taxes.length > 0 && (() => {
                      const detailBreak = computePlanCheckoutBreakdown(detailPlan, { hasPriorMembership });
                      if (detailBreak.exclusiveTaxes.length > 0) {
                        return (
                          <div className="detail-signup-note">
                            + {formatAmt(detailBreak.exclusiveTaxAmount, detailPlan)} {translations.tax} · {translations.total} {formatAmt(detailBreak.totalPayable, detailPlan)}
                          </div>
                        );
                      }
                      if (detailBreak.inclusiveTaxes.length > 0) {
                        return <div className="detail-signup-note">{translations.incltaxes}</div>;
                      }
                      return null;
                    })()}
                  </div>
                </div>

                <div className="detail-specs-grid">
                  <div className="detail-spec-cell">
                    <span className="detail-spec-label">{translations.validity}</span>
                    <span className="detail-spec-val">{durationText}</span>
                  </div>
                  <div className="detail-spec-cell">
                    <span className="detail-spec-label">{translations.promocouponslabel}</span>
                    <span className={`plan-spec-badge ${allowStacking ? "is-allowed" : "is-restricted"}`}>
                      {allowStacking ? translations.allowed : translations.notallowed}
                    </span>
                  </div>
                  <div className="detail-spec-cell is-full">
                    <span className="detail-spec-label">{translations.eligiblebranches}</span>
                    <span className="detail-spec-val">{branchesText}</span>
                  </div>
                </div>

                {allPerks.length > 0 && (
                  <div className="detail-modal-section">
                    <span className="plan-section-mini-label">{translations.planbenefitsrules}</span>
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
                    <span className="plan-section-mini-label">{translations.freeitemallowances} ({allowances.length})</span>
                    <div className="detail-allowance-pills">
                      {allowances.map((a, idx) => (
                        <span key={`${a.itemid}_${idx}`} className="detail-allowance-pill">
                          {a.itemname || `${translations.item} #${a.itemid}`} · {a.maxQtyPerPeriod || 1}/{formatAllowancePeriod(a.period, translations)}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {birthdayPerk && (
                  <div className="detail-modal-section">
                    <span className="plan-section-mini-label">{translations.birthdayperk}</span>
                    <div className="detail-birthday-box">
                      <CakeOutlinedIcon className="birthday-icon" />
                      <span>{birthdayPerk}</span>
                    </div>
                  </div>
                )}

                {orderTypes.length > 0 && (
                  <div className="detail-modal-section">
                    <span className="plan-section-mini-label">{translations.validordertypes}</span>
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
                    <span className="plan-section-mini-label">{translations.termsandconditions}</span>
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
                    {translations.close}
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
                      {translations.enrollatcountershort}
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
          ? translations.processingtext
          : checkoutActionState.mode === "queue"
            ? `${translations.pay} ${formattedTotalPayable} ${translations.andschedule}`
            : checkoutActionState.mode === "renew"
              ? `${translations.pay} ${formattedTotalPayable} ${translations.andrenewearly}`
              : `${translations.pay} ${formattedTotalPayable} ${translations.andactivate}`;

        return (
          <div className="membership-checkout-modal-backdrop" onClick={() => !processingPayment && setCheckoutPlan(null)}>
            <div className="membership-checkout-modal" onClick={(e) => e.stopPropagation()}>
              <div className="modal-header-row">
                <h3>
                  {checkoutActionState.mode === "queue"
                    ? translations.schedulenextmembership
                    : checkoutActionState.mode === "renew"
                      ? translations.renewmembershipearly
                      : translations.completemembershippayment}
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
                    {checkoutPlan.planname} ({formatCycleLabel(checkoutPlan.billingCycle, translations)})
                  </span>
                  <span>{formatAmt(breakdown.planPrice, checkoutPlan)}</span>
                </div>
                {breakdown.signupFee > 0 && (
                  <div className="breakdown-row">
                    <span>{translations.onetimesignupfeelabel}</span>
                    <span>+ {formatAmt(breakdown.signupFee, checkoutPlan)}</span>
                  </div>
                )}
                {breakdown.signupFeeWaived && (
                  <div className="breakdown-row is-muted">
                    <span>{translations.onetimesignupfeewaived}</span>
                    <span>{formatAmt(0, checkoutPlan)}</span>
                  </div>
                )}
                {breakdown.exclusiveTaxes.length > 0 && (
                  <>
                    <div className="breakdown-row is-subtotal">
                      <span>{translations.subtotal}</span>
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
                  <span>{translations.totalpayable}</span>
                  <span>{formattedTotalPayable}</span>
                </div>
              </div>

              {checkoutActionState.helperText && (
                <div className="modal-queue-notice">
                  <ScheduleIcon className="modal-queue-schedule-icon" />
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
                        <span className="gateway-subtitle">{translations[subtitleKey]}</span>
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