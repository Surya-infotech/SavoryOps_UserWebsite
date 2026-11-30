import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { jsPDF } from "jspdf";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import BoltIcon from "@mui/icons-material/Bolt";
import CakeOutlinedIcon from "@mui/icons-material/CakeOutlined";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import CheckIcon from "@mui/icons-material/Check";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import CreditCardOutlinedIcon from "@mui/icons-material/CreditCardOutlined";
import DiamondIcon from "@mui/icons-material/Diamond";
import DownloadIcon from "@mui/icons-material/Download";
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
import { formatCurrency, getActiveBranch } from "../../utils/formatCurrency.js";
import {
  fetchWebsiteMembershipPlans,
  fetchWebsiteMyMembership,
  fetchWebsitePaymentGateways,
  formatAllowancePeriod,
  saveAppliedWebsiteMembership,
} from "../../utils/membershipService.js";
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

const resolvePlanAccent = (color, fallback = "#028802") => {
  const normalized = String(color || "").trim().toLowerCase();
  if (!normalized || normalized === "#0d9488" || normalized === "#0f766e") {
    return fallback;
  }
  return color;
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

const formatCycleLabel = (cycle) => {
  const value = String(cycle || "monthly").trim();
  return value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : "Monthly";
};

const getPlanTypeLabel = (planType) => {
  switch (planType) {
    case "paid":
      return "Paid Subscription";
    case "tier_spend":
      return "Spend Tier";
    case "tier_visits":
      return "Visit Tier";
    default:
      return "Membership";
  }
};

const buildPlanPerks = (plan, formatAmt, { compact = false } = {}) => {
  const perks = [];
  const benefits = plan.benefits || {};

  if (Number(benefits.discountValue || 0) > 0) {
    perks.push({
      key: "discount",
      text:
        benefits.discountType === "percentage"
          ? `${benefits.discountValue}% discount on orders`
          : `${formatAmt(benefits.discountValue, plan)} off orders`,
    });
  }

  if (benefits.discountType === "percentage" && Number(benefits.maxDiscountAmount || 0) > 0) {
    perks.push({
      key: "max-discount",
      text: `Max discount per order: ${formatAmt(benefits.maxDiscountAmount, plan)}`,
    });
  }

  if (Number(benefits.minOrderAmount || 0) > 0) {
    perks.push({
      key: "min-order",
      text: `Minimum order amount: ${formatAmt(benefits.minOrderAmount, plan)}`,
    });
  }

  if (Number(benefits.monthlyDiscountLimit || 0) > 0) {
    perks.push({
      key: "monthly-cap",
      text: `Monthly discount cap: ${formatAmt(benefits.monthlyDiscountLimit, plan)}`,
    });
  }

  if (benefits.freeDelivery) {
    perks.push({
      key: "free-delivery",
      text: "Free Delivery on eligible orders",
    });
    if (Number(benefits.freeDeliveryMinOrder || 0) > 0) {
      perks.push({
        key: "free-delivery-min",
        text: `Free delivery minimum order: ${formatAmt(benefits.freeDeliveryMinOrder, plan)}`,
      });
    }
  }

  if (benefits.priorityReservation) {
    perks.push({ key: "priority-res", text: "Priority Table Reservation" });
  }

  const allowances = Array.isArray(plan.itemAllowances) ? plan.itemAllowances : [];
  if (compact) {
    if (allowances.length > 0) {
      perks.push({
        key: "allowance-summary",
        text: `${allowances.length} Free Item Allowance${allowances.length > 1 ? "s" : ""} Included`,
      });
    }
  } else {
    allowances.forEach((a, idx) => {
      perks.push({
        key: `allowance-${a.itemid}_${idx}`,
        text: `Free ${a.itemname || `Item #${a.itemid}`} (${a.maxQtyPerPeriod || 1}/${formatAllowancePeriod(a.period)})`,
      });
    });
  }

  if (plan.planType === "tier_spend") {
    const windowText =
      Number(plan.lookbackDays || 0) > 0 ? ` within ${plan.lookbackDays} days` : " (lifetime)";
    perks.push({
      key: "tier-spend",
      text: `Unlocks at ${formatAmt(plan.minSpend || 0, plan)} spend${windowText}`,
    });
  } else if (plan.planType === "tier_visits") {
    const windowText =
      Number(plan.lookbackDays || 0) > 0 ? ` within ${plan.lookbackDays} days` : " (lifetime)";
    perks.push({
      key: "tier-visits",
      text: `Unlocks after ${plan.minOrders || 0} completed visits${windowText}`,
    });
  }

  return perks;
};

const getPlanCtaLabel = ({ isCurrent, isPaid }) => {
  if (isCurrent) return isPaid ? "Renew Now" : "Active Plan";
  return isPaid ? "Join Now" : "Claim Tier / Activate";
};

const getPlanBranchSummary = (plan, { compact = false } = {}) => {
  if (plan?.planLevel === "business") return "All Branches";
  const branchNames = Array.isArray(plan?.eligibleBranches)
    ? plan.eligibleBranches.map((b) => b.branchname).filter(Boolean)
    : [];
  if (branchNames.length === 0) return "All Branches";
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
  const [currencyMeta, setCurrencyMeta] = useState(null);
  const [activeMembership, setActiveMembership] = useState(null);
  const [gatewaysInfo, setGatewaysInfo] = useState({ onlineEnabled: false, gateways: [] });

  const [detailPlan, setDetailPlan] = useState(null);
  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [selectedProvider, setSelectedProvider] = useState("");
  const [autoRenewJoin, setAutoRenewJoin] = useState(true);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [togglingRenew, setTogglingRenew] = useState(false);

  const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : "";
  const subdomain = getWebsiteSubdomain();
  const membershipBranchId = selectedBranch?.branchid ?? selectedBranch?._id ?? null;
  const branchId = membershipBranchId || currencyMeta?.branchId || "";

  const formatAmt = useCallback(
    (amount, currencySource = null) => {
      const ref =
        currencySource?.currencysymbol || currencySource?.currency
          ? currencySource
          : currencyMeta || selectedBranch || {};
      return formatCurrency(
        amount,
        ref.decimal ?? 2,
        ref.thousandseparator || ",",
        ref.decimalseparator || ".",
        ref.currencysymbol || "$",
        ref.currencyposition || "left"
      );
    },
    [currencyMeta, selectedBranch]
  );

  const loadMembershipData = useCallback(async () => {
    if (!subdomain) return;
    setLoading(true);
    try {
      const [plansRes, myRes] = await Promise.all([
        fetchWebsiteMembershipPlans({ subdomain }),
        customerId
          ? fetchWebsiteMyMembership({
            customerId,
            branchId: membershipBranchId,
            subdomain,
          })
          : Promise.resolve({ enabled: true, activeMembership: null, memberships: [] }),
      ]);

      setPlans(Array.isArray(plansRes?.plans) ? plansRes.plans : []);
      if (plansRes?.currencyMeta) setCurrencyMeta(plansRes.currencyMeta);

      const current = myRes?.activeMembership || null;
      setActiveMembership(current);
      if (current?.status === "active") {
        saveAppliedWebsiteMembership(current);
      }

      const resolvedBranchId = selectedBranch?._id || selectedBranch?.branchid || plansRes?.currencyMeta?.branchId;
      if (resolvedBranchId) {
        const gwRes = await fetchWebsitePaymentGateways({ branchId: resolvedBranchId, subdomain });
        setGatewaysInfo(gwRes || { onlineEnabled: false, gateways: [] });
        if (Array.isArray(gwRes?.gateways) && gwRes.gateways.length > 0) {
          const firstProvider = gwRes.gateways[0].provider || gwRes.gateways[0].id || "";
          setSelectedProvider((prev) => prev || firstProvider);
        }
      }
    } catch (err) {
      console.error("Failed loading website membership data:", err);
    } finally {
      setLoading(false);
    }
  }, [subdomain, selectedBranch, membershipBranchId, customerId]);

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
            setActiveMembership(data.membership);
            saveAppliedWebsiteMembership(data.membership);
            showSnackbar("Membership activated! Welcome to VIP perks.", "success");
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
    const upfront = Number(plan.price || 0) + Number(plan.signupFee || 0);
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
          autoRenew: false,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.membership) {
        setActiveMembership(data.membership);
        saveAppliedWebsiteMembership(data.membership);
        showSnackbar(data.message || "Membership activated!", "success");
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
      const isRenewal = Boolean(
        activeMembership &&
        Number(activeMembership.planid) === Number(checkoutPlan.planid) &&
        activeMembership.status !== "cancelled"
      );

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
          isRenewal,
          membershipId: activeMembership?.membershipid ?? null,
          autoRenew: autoRenewJoin,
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
                setActiveMembership(verifyData.membership);
                saveAppliedWebsiteMembership(verifyData.membership);
                setCheckoutPlan(null);
                showSnackbar("Membership activated!", "success");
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

  const handleToggleAutoRenew = async () => {
    if (!activeMembership || !customerId) return;
    setTogglingRenew(true);
    try {
      const res = await fetch(
        `${adminPanelBackendPath}/Website/Membership/ToggleAutoRenew/${activeMembership.membershipid}`,
        {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            "x-user": "admin",
            "x-subdomain": subdomain,
          },
          body: JSON.stringify({
            customerId,
            autoRenew: !activeMembership.autoRenew,
          }),
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.membership) {
        setActiveMembership(data.membership);
        showSnackbar(data.message || "Preferences updated.", "success");
      }
    } finally {
      setTogglingRenew(false);
    }
  };

  const handleDownloadReceipt = (paymentRow) => {
    if (!activeMembership || !paymentRow) return;
    const doc = new jsPDF();
    doc.setFontSize(18);
    doc.text(business?.businessname || "SavoryOps Membership", 18, 22);
    doc.setFontSize(11);
    doc.text("Official Membership Payment Receipt", 18, 30);
    doc.line(18, 34, 192, 34);
    doc.text(`Invoice No: ${paymentRow.invoiceNo || paymentRow.transactionRef || "-"}`, 18, 44);
    doc.text(`Member Name: ${activeMembership.customername || "-"}`, 18, 52);
    doc.text(`Member Code: ${activeMembership.memberCode || "-"}`, 18, 60);
    doc.text(`Plan: ${activeMembership.planSnapshot?.planname || "-"}`, 18, 68);
    doc.text(`Date: ${paymentRow.paidAt ? new Date(paymentRow.paidAt).toLocaleString() : "-"}`, 18, 76);
    doc.text(`Method: ${paymentRow.paymentMethod || paymentRow.provider || "Online"}`, 18, 84);
    doc.text(`Subtotal: ${formatAmt(paymentRow.amount || 0)}`, 18, 94);
    doc.text(`Tax: ${formatAmt(paymentRow.taxAmount || 0)}`, 18, 102);
    doc.setFontSize(13);
    doc.text(`Total Paid: ${formatAmt(paymentRow.totalAmount || 0)}`, 18, 114);
    doc.save(`${paymentRow.invoiceNo || activeMembership.memberCode || "membership-receipt"}.pdf`);
  };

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
      <Breadcrumbs items={[{ label: translations.home || "Home", path: "/" }, { label: translations.membership || "Membership" }]} />
      <div className="membership-container">

        {/* Active Digital Member Card */}
        {activeMembership && (
          <div className="membership-card-grid">
            <div
              className="digital-member-card"
              style={{
                background: `linear-gradient(135deg, ${resolvePlanAccent(activeMembership.planSnapshot?.badgeColor, "#026b02")} 0%, #0f172a 100%)`,
              }}
            >
              <div className="digital-card-top">
                <div>
                  <span className="digital-card-badge">
                    <CardMembershipIcon style={{ fontSize: 14 }} />
                    {activeMembership.planSnapshot?.badgeText || "VIP"} · {String(activeMembership.status || "active").toUpperCase()}
                  </span>
                  <h2 className="digital-card-title">
                    {activeMembership.planSnapshot?.planname || "Membership"}
                  </h2>
                  <p className="digital-card-subtitle">
                    {activeMembership.customername} · Valid{" "}
                    {activeMembership.endDate
                      ? `until ${new Date(activeMembership.endDate).toLocaleDateString()}`
                      : "Lifetime"}
                  </p>
                </div>

                {activeMembership.qrCodeDataUrl && (
                  <div className="digital-card-qr" title={activeMembership.memberCode}>
                    <img src={activeMembership.qrCodeDataUrl} alt={activeMembership.memberCode} />
                  </div>
                )}
              </div>

              <div className="digital-card-code-row">
                <span className="digital-card-code-label">MEMBER CODE</span>
                <span className="digital-card-code">{activeMembership.memberCode}</span>
                <button
                  type="button"
                  className="digital-card-copy-btn"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeMembership.memberCode);
                    showSnackbar("Member code copied!", "success");
                  }}
                >
                  <ContentCopyIcon style={{ fontSize: 14 }} /> Copy
                </button>
              </div>

              <div className="digital-card-stats">
                <div className="stat-box">
                  <span>Total Saved</span>
                  <strong>{formatAmt(activeMembership.totalSavedAmount || 0)}</strong>
                </div>
                <div className="stat-box">
                  <span>Member Orders</span>
                  <strong>{activeMembership.memberOrdersCount || 0}</strong>
                </div>
                <div className="stat-box">
                  <span>Auto-Renew</span>
                  <button
                    type="button"
                    disabled={togglingRenew}
                    onClick={handleToggleAutoRenew}
                    className={`digital-renew-btn ${activeMembership.autoRenew ? "is-on" : ""}`}
                  >
                    {activeMembership.autoRenew ? "Enabled (Pause)" : "Off (Enable)"}
                  </button>
                </div>
              </div>
            </div>

            <div className="member-side-panel">
              <h3 className="side-panel-title">Active Perks & Allowances</h3>

              {Array.isArray(activeMembership.remainingAllowances) && activeMembership.remainingAllowances.length > 0 ? (
                activeMembership.remainingAllowances.map((a) => {
                  const pct = Math.min(100, Math.round((a.remainingQty / Math.max(1, a.maxQtyPerPeriod)) * 100));
                  return (
                    <div key={`${a.itemid}_${a.period}`} className="allowance-item">
                      <div className="allowance-head">
                        <span>{a.itemname || `Item #${a.itemid}`}</span>
                        <span>
                          {a.remainingQty}/{a.maxQtyPerPeriod} left ({formatAllowancePeriod(a.period)})
                        </span>
                      </div>
                      <div className="allowance-bar">
                        <div style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              ) : (
                <p className="side-panel-desc">
                  {Number(activeMembership.planSnapshot?.benefits?.discountValue || 0) > 0
                    ? `Enjoy ${activeMembership.planSnapshot?.benefits?.discountType === "fixed"
                      ? formatAmt(activeMembership.planSnapshot?.benefits?.discountValue || 0)
                      : `${activeMembership.planSnapshot?.benefits?.discountValue}%`
                    } off eligible orders.`
                    : "Enjoy member rewards on every visit."}
                </p>
              )}

              {activeMembership.planSnapshot?.benefits?.freeDelivery && (
                <div className="allowance-item">
                  <strong>Free Delivery Included</strong>
                  <div className="allowance-sub">
                    {Number(activeMembership.planSnapshot.benefits.freeDeliveryMinOrder || 0) > 0
                      ? `On orders above ${formatAmt(activeMembership.planSnapshot.benefits.freeDeliveryMinOrder)}`
                      : "Applies automatically on all eligible delivery orders."}
                  </div>
                </div>
              )}
            </div>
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
              Check back later for new membership plans or browse our latest menu and offers.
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
              const isCurrent = Number(activeMembership?.planid) === Number(plan.planid) && activeMembership?.status === "active";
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

              return (
                <div key={plan.planid} className={`plan-card ${isCurrent ? "is-current" : ""}`}>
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
                        <span className="plan-type-chip">{getPlanTypeLabel(plan.planType)}</span>
                        {isCurrent && <span className="plan-current-chip">Active</span>}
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
                    {Number(plan.signupFee || 0) > 0 && !isCurrent && (
                      <div className="plan-signup-fee">
                        + {formatAmt(plan.signupFee, plan)} one-time signup fee
                      </div>
                    )}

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
                        <button
                          type="button"
                          className="plan-cta-btn"
                          disabled={processingPayment}
                          onClick={() => handleJoinOrRenewClick(plan)}
                        >
                          {getPlanCtaLabel({ isCurrent, isPaid })}
                        </button>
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

        {/* Payment History & Downloadable Receipts */}
        {activeMembership?.paymentHistory?.length > 0 && (
          <div className="membership-receipts-card">
            <h3>Membership Payment Receipts</h3>
            <table className="payment-history-table">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Date</th>
                  <th>Method</th>
                  <th>Total</th>
                  <th>Receipt</th>
                </tr>
              </thead>
              <tbody>
                {activeMembership.paymentHistory.map((row, idx) => (
                  <tr key={row.transactionRef || idx}>
                    <td>{row.invoiceNo || row.transactionRef}</td>
                    <td>{row.paidAt ? new Date(row.paidAt).toLocaleDateString() : "-"}</td>
                    <td>{row.paymentMethod || row.provider || "-"}</td>
                    <td>{formatAmt(row.totalAmount || 0)}</td>
                    <td>
                      <button
                        type="button"
                        className="receipt-download-btn"
                        onClick={() => handleDownloadReceipt(row)}
                      >
                        <DownloadIcon style={{ fontSize: 15 }} /> PDF
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Full Plan Details Modal */}
      {detailPlan && (() => {
        const isCurrent = Number(activeMembership?.planid) === Number(detailPlan.planid) && activeMembership?.status === "active";
        const isPaid = detailPlan.planType === "paid" && Number(detailPlan.price || 0) + Number(detailPlan.signupFee || 0) > 0;
        const canJoinPaid = !isPaid || gatewaysInfo.onlineEnabled;
        const accentColor = resolvePlanAccent(detailPlan.badgeColor);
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
                    <span className="plan-type-chip">{getPlanTypeLabel(detailPlan.planType)}</span>
                    {isCurrent && <span className="plan-current-chip">Active</span>}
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
                    {Number(detailPlan.signupFee || 0) > 0 && !isCurrent && (
                      <div className="detail-signup-note">
                        + {formatAmt(detailPlan.signupFee, detailPlan)} signup fee
                      </div>
                    )}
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
                      className="plan-cta-btn"
                      disabled={processingPayment}
                      onClick={() => {
                        const target = detailPlan;
                        setDetailPlan(null);
                        handleJoinOrRenewClick(target);
                      }}
                    >
                      {getPlanCtaLabel({ isCurrent, isPaid })}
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
      {checkoutPlan && (
        <div className="membership-checkout-modal-backdrop" onClick={() => !processingPayment && setCheckoutPlan(null)}>
          <div className="membership-checkout-modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header-row">
              <h3>Complete Membership Payment</h3>
              <button
                type="button"
                className="modal-close-btn"
                onClick={() => !processingPayment && setCheckoutPlan(null)}
              >
                <CloseIcon fontSize="small" />
              </button>
            </div>
            <p className="modal-plan-summary">
              Plan: <strong>{checkoutPlan.planname}</strong> ({formatAmt(checkoutPlan.price, checkoutPlan)} / {formatCycleLabel(checkoutPlan.billingCycle)})
            </p>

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

            <label className="autorenew-checkbox-row">
              <input
                type="checkbox"
                checked={autoRenewJoin}
                onChange={(e) => setAutoRenewJoin(e.target.checked)}
              />
              <span>Enable auto-renew preference</span>
            </label>

            <button
              type="button"
              className="modal-pay-btn"
              disabled={processingPayment || !selectedProvider}
              onClick={handleOnlineMembershipPay}
            >
              {processingPayment ? "Processing..." : "Pay & Activate"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MembershipPage;