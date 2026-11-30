import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { jsPDF } from "jspdf";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import StorefrontIcon from "@mui/icons-material/Storefront";
import CloseIcon from "@mui/icons-material/Close";
import CircularProgress from "@mui/material/CircularProgress";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { formatCurrency, getActiveBranch } from "../../utils/formatCurrency.js";
import {
  fetchWebsiteMembershipPlans,
  fetchWebsiteMyMembership,
  fetchWebsitePaymentGateways,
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

const MembershipPage = () => {
  const { translations = {} } = useLanguage();
  const { showSnackbar } = useSnackbar();
  const { business, membershipEnabled } = useWebsiteStatus();
  const location = useLocation();
  const navigate = useNavigate();

  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);
  const [loading, setLoading] = useState(true);
  const [plans, setPlans] = useState([]);
  const [currencyMeta, setCurrencyMeta] = useState(null);
  const [activeMembership, setActiveMembership] = useState(null);
  const [cycleFilter, setCycleFilter] = useState("all");
  const [gatewaysInfo, setGatewaysInfo] = useState({ onlineEnabled: false, gateways: [] });

  const [checkoutPlan, setCheckoutPlan] = useState(null);
  const [selectedProvider, setSelectedProvider] = useState("");
  const [autoRenewJoin, setAutoRenewJoin] = useState(true);
  const [processingPayment, setProcessingPayment] = useState(false);
  const [togglingRenew, setTogglingRenew] = useState(false);

  const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : "";
  const subdomain = getWebsiteSubdomain();
  const branchId = selectedBranch?._id || selectedBranch?.branchid || currencyMeta?.branchId || "";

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
        fetchWebsiteMembershipPlans({ branchId: selectedBranch?._id || selectedBranch?.branchid || null, subdomain }),
        customerId
          ? fetchWebsiteMyMembership({
            customerId,
            branchId: selectedBranch?._id || selectedBranch?.branchid || null,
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

  const filteredPlans = useMemo(() => {
    if (cycleFilter === "all") return plans;
    if (cycleFilter === "tier") {
      return plans.filter((p) => p.planType !== "paid" || p.billingCycle === "lifetime");
    }
    return plans.filter((p) => String(p.billingCycle || "").toLowerCase() === cycleFilter);
  }, [plans, cycleFilter]);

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
          theme: { color: checkoutPlan.badgeColor || "#0d9488" },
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
      <div className="membership-page">
        <div className="membership-container">
          <Breadcrumbs items={[{ label: translations.home, path: "/" }, { label: "Membership" }]} />
          <div className="membership-faq-section" style={{ textAlign: "center", padding: 48 }}>
            <CardMembershipIcon style={{ fontSize: 42, color: "#0d9488", marginBottom: 10 }} />
            <h3>{translations.membershipunavailable || "Membership program is currently unavailable"}</h3>
            <p>Check back later or explore our current menu and offers.</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="membership-page">
      <div className="membership-container">
        <Breadcrumbs items={[{ label: translations.home || "Home", path: "/" }, { label: translations.membership || "Membership" }]} />

        <div className="membership-hero">
          <div>
            <span className="membership-hero-badge">
              <CardMembershipIcon style={{ fontSize: 15 }} /> VIP CLUB
            </span>
            <h1 className="membership-hero-title">
              {business?.businessname ? `${business.businessname} Membership` : "VIP Membership"}
            </h1>
            <p className="membership-hero-sub">
              Unlock member-only discounts, free delivery waivers, complimentary item allowances, and priority table reservations.
            </p>
          </div>
        </div>

        {/* Active Digital Member Card */}
        {activeMembership && (
          <div className="membership-card-grid">
            <div
              className="digital-member-card"
              style={{
                background: `linear-gradient(135deg, ${activeMembership.planSnapshot?.badgeColor || "#0f766e"} 0%, #0f172a 100%)`,
              }}
            >
              <div className="digital-card-top">
                <div>
                  <span className="digital-card-badge">
                    <CardMembershipIcon style={{ fontSize: 14 }} />
                    {activeMembership.planSnapshot?.badgeText || "VIP"} · {String(activeMembership.status || "active").toUpperCase()}
                  </span>
                  <h2 style={{ margin: "12px 0 4px", fontSize: 24, fontWeight: 800 }}>
                    {activeMembership.planSnapshot?.planname || "Membership"}
                  </h2>
                  <p style={{ margin: 0, opacity: 0.85, fontSize: 13.5 }}>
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
                <span style={{ fontSize: 12, opacity: 0.85 }}>MEMBER CODE</span>
                <span className="digital-card-code">{activeMembership.memberCode}</span>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(activeMembership.memberCode);
                    showSnackbar("Member code copied!", "success");
                  }}
                  style={{
                    marginLeft: "auto",
                    border: "none",
                    background: "rgba(255,255,255,0.2)",
                    color: "#fff",
                    padding: "5px 10px",
                    borderRadius: 8,
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 4,
                    fontSize: 12,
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
                    style={{
                      marginTop: 4,
                      border: "none",
                      borderRadius: 8,
                      padding: "3px 10px",
                      fontSize: 12,
                      fontWeight: 700,
                      cursor: "pointer",
                      background: activeMembership.autoRenew ? "#22c55e" : "rgba(255,255,255,0.25)",
                      color: "#fff",
                    }}
                  >
                    {activeMembership.autoRenew ? "Enabled (Pause)" : "Off (Enable)"}
                  </button>
                </div>
              </div>
            </div>

            <div className="member-side-panel">
              <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Active Perks & Allowances</h3>

              {Array.isArray(activeMembership.remainingAllowances) && activeMembership.remainingAllowances.length > 0 ? (
                activeMembership.remainingAllowances.map((a) => {
                  const pct = Math.min(100, Math.round((a.remainingQty / Math.max(1, a.maxQtyPerPeriod)) * 100));
                  return (
                    <div key={`${a.itemid}_${a.period}`} className="allowance-item">
                      <div className="allowance-head">
                        <span>{a.itemname || `Item #${a.itemid}`}</span>
                        <span>
                          {a.remainingQty}/{a.maxQtyPerPeriod} left ({a.period})
                        </span>
                      </div>
                      <div className="allowance-bar">
                        <div style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })
              ) : (
                <p style={{ margin: 0, color: "#64748b", fontSize: 13.5 }}>
                  {activeMembership.planSnapshot?.benefits?.discountType !== "none"
                    ? `Enjoy ${activeMembership.planSnapshot?.benefits?.discountType === "percentage"
                      ? `${activeMembership.planSnapshot?.benefits?.discountValue}%`
                      : formatAmt(activeMembership.planSnapshot?.benefits?.discountValue || 0)
                    } off eligible orders.`
                    : "Enjoy member rewards on every visit."}
                </p>
              )}

              {activeMembership.planSnapshot?.benefits?.freeDelivery && (
                <div className="allowance-item">
                  <strong>Free Delivery Included</strong>
                  <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 2 }}>
                    {Number(activeMembership.planSnapshot.benefits.freeDeliveryMinOrder || 0) > 0
                      ? `On orders above ${formatAmt(activeMembership.planSnapshot.benefits.freeDeliveryMinOrder)}`
                      : "Applies automatically on all eligible delivery orders."}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Plan Comparison Section */}
        <div className="cycle-filter-bar">
          <div>
            <h2 style={{ margin: 0, fontSize: 22, fontWeight: 800 }}>
              {activeMembership ? "Compare / Renew / Upgrade Plans" : "Choose Your Membership Plan"}
            </h2>
          </div>
          <div className="cycle-pills">
            {[
              { id: "all", label: "All Plans" },
              { id: "monthly", label: "Monthly" },
              { id: "yearly", label: "Yearly" },
              { id: "tier", label: "Tiers / Lifetime" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={cycleFilter === tab.id ? "active" : ""}
                onClick={() => setCycleFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="membership-faq-section" style={{ textAlign: "center", padding: 40, display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
            <CircularProgress size={28} style={{ color: "#0d9488" }} />
            <span style={{ color: "#64748b", fontSize: 14 }}>Loading membership plans...</span>
          </div>
        ) : filteredPlans.length === 0 ? (
          <div className="membership-faq-section" style={{ textAlign: "center", padding: 40 }}>
            <CardMembershipIcon style={{ fontSize: 38, color: "#0d9488", marginBottom: 8 }} />
            <h3 style={{ marginBottom: 6 }}>No membership plans found</h3>
            <p style={{ margin: 0, color: "#64748b", fontSize: 14 }}>
              Try switching the filter tabs above or check back later for new plans.
            </p>
          </div>
        ) : (
          <div className="plans-grid">
            {filteredPlans.map((plan) => {
              const isCurrent = Number(activeMembership?.planid) === Number(plan.planid) && activeMembership?.status === "active";
              const benefits = plan.benefits || {};
              const isPaid = plan.planType === "paid" && Number(plan.price || 0) + Number(plan.signupFee || 0) > 0;
              const canJoinPaid = !isPaid || gatewaysInfo.onlineEnabled;

              return (
                <div key={plan.planid} className={`plan-card ${isCurrent ? "is-current" : ""}`}>
                  <div>
                    <span className="plan-badge" style={{ background: plan.badgeColor || "#0d9488" }}>
                      {plan.badgeText || "VIP"}
                    </span>
                    <h3 className="plan-name">{plan.planname}</h3>
                    {plan.tagline && <p style={{ margin: 0, fontSize: 13.5, color: "#64748b" }}>{plan.tagline}</p>}

                    <div className="plan-price-row">
                      <span className="price">{isPaid ? formatAmt(plan.price, plan) : "Free"}</span>
                      {isPaid && <span className="cycle">/ {plan.billingCycle || "monthly"}</span>}
                    </div>
                    {Number(plan.signupFee || 0) > 0 && !isCurrent && (
                      <div style={{ fontSize: 12, color: "#64748b", marginBottom: 8 }}>
                        + {formatAmt(plan.signupFee, plan)} one-time signup fee
                      </div>
                    )}

                    <ul className="plan-perks">
                      {benefits.discountType !== "none" && Number(benefits.discountValue || 0) > 0 && (
                        <li>
                          <CheckIcon fontSize="small" style={{ color: "#0d9488" }} />
                          <span>
                            {benefits.discountType === "percentage"
                              ? `${benefits.discountValue}% discount on orders`
                              : `${formatAmt(benefits.discountValue, plan)} off orders`}
                            {Number(benefits.minOrderAmount || 0) > 0
                              ? ` (min ${formatAmt(benefits.minOrderAmount, plan)})`
                              : ""}
                          </span>
                        </li>
                      )}
                      {benefits.freeDelivery && (
                        <li>
                          <CheckIcon fontSize="small" style={{ color: "#0d9488" }} />
                          <span>Free Delivery</span>
                        </li>
                      )}
                      {benefits.priorityReservation && (
                        <li>
                          <CheckIcon fontSize="small" style={{ color: "#0d9488" }} />
                          <span>Priority Table Reservation</span>
                        </li>
                      )}
                      {Array.isArray(plan.itemAllowances) &&
                        plan.itemAllowances.map((a) => (
                          <li key={a.itemid}>
                            <CheckIcon fontSize="small" style={{ color: "#0d9488" }} />
                            <span>
                              Free {a.itemname || `Item #${a.itemid}`} ({a.maxQtyPerPeriod}/{a.period})
                            </span>
                          </li>
                        ))}
                      {plan.planType === "tier_spend" && (
                        <li>
                          <CheckIcon fontSize="small" style={{ color: "#0d9488" }} />
                          <span>Unlocks at {formatAmt(plan.minSpend || 0, plan)} total spend</span>
                        </li>
                      )}
                      {plan.planType === "tier_visits" && (
                        <li>
                          <CheckIcon fontSize="small" style={{ color: "#0d9488" }} />
                          <span>Unlocks after {plan.minOrders || 0} completed visits</span>
                        </li>
                      )}
                    </ul>

                    {Array.isArray(plan.eligibleBranches) && plan.eligibleBranches.length > 0 && (
                      <div style={{ marginTop: 12, fontSize: 12, color: "#64748b", display: "flex", gap: 6, alignItems: "center" }}>
                        <StorefrontIcon style={{ fontSize: 15 }} />
                        <span>
                          {plan.planLevel === "business"
                            ? "Valid across all branches"
                            : `Valid at: ${plan.eligibleBranches.map((b) => b.branchname).filter(Boolean).join(", ")}`}
                        </span>
                      </div>
                    )}
                  </div>

                  {canJoinPaid ? (
                    <button
                      type="button"
                      className="plan-cta-btn"
                      disabled={processingPayment}
                      onClick={() => handleJoinOrRenewClick(plan)}
                    >
                      {isCurrent
                        ? isPaid
                          ? "Renew Now"
                          : "Active Plan"
                        : isPaid
                          ? "Join Now"
                          : "Claim Tier / Activate"}
                    </button>
                  ) : (
                    <div
                      style={{
                        padding: "10px 12px",
                        borderRadius: 10,
                        background: "#f1f5f9",
                        color: "#334155",
                        fontSize: 12.5,
                        fontWeight: 600,
                        textAlign: "center",
                      }}
                    >
                      Enroll at Counter — Visit any branch to join this plan.
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Payment History & Downloadable Receipts */}
        {activeMembership?.paymentHistory?.length > 0 && (
          <div className="membership-faq-section">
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
                        onClick={() => handleDownloadReceipt(row)}
                        style={{
                          border: "1px solid #0d9488",
                          background: "transparent",
                          color: "#0d9488",
                          borderRadius: 8,
                          padding: "4px 10px",
                          cursor: "pointer",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 4,
                          fontSize: 12.5,
                          fontWeight: 600,
                        }}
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

        {/* FAQ */}
        <div className="membership-faq-section">
          <h3>Frequently Asked Questions</h3>
          <div className="faq-item">
            <strong>How do my membership perks apply at checkout?</strong>
            <p>When signed in, your active membership discount, free delivery, and daily/monthly allowances apply automatically on eligible orders.</p>
          </div>
          <div className="faq-item">
            <strong>Can I scan my digital card inside the restaurant?</strong>
            <p>Yes. Show the QR code or share your Member Code at POS, Waiter table ordering, or Cashier checkout to apply your perks.</p>
          </div>
          <div className="faq-item">
            <strong>Can memberships stack with promo coupons?</strong>
            <p>Depending on the plan policy configured by the restaurant, coupons may either stack with your membership or apply separately.</p>
          </div>
        </div>
      </div>

      {/* Payment Gateway Checkout Modal */}
      {checkoutPlan && (
        <div className="membership-checkout-modal-backdrop" onClick={() => !processingPayment && setCheckoutPlan(null)}>
          <div className="membership-checkout-modal" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <h3 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>Complete Membership Payment</h3>
              <button
                type="button"
                onClick={() => !processingPayment && setCheckoutPlan(null)}
                style={{ border: "none", background: "transparent", cursor: "pointer" }}
              >
                <CloseIcon />
              </button>
            </div>
            <p style={{ margin: "0 0 14px", color: "#475569", fontSize: 14 }}>
              Plan: <strong>{checkoutPlan.planname}</strong> ({formatAmt(checkoutPlan.price, checkoutPlan)} / {checkoutPlan.billingCycle})
            </p>

            <div style={{ marginBottom: 14 }}>
              {gatewaysInfo.gateways.map((gw) => {
                const gwId = gw.provider || gw.id;
                const gwLabel = gw.displayName || gw.name || gwId;
                return (
                  <button
                    key={gwId}
                    type="button"
                    className={`gateway-option ${selectedProvider === gwId ? "selected" : ""}`}
                    onClick={() => setSelectedProvider(gwId)}
                  >
                    <span style={{ textTransform: "capitalize" }}>{gwLabel}</span>
                    <span>{selectedProvider === gwId ? "Selected" : "Select"}</span>
                  </button>
                );
              })}
            </div>

            <label style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16, fontSize: 13.5, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={autoRenewJoin}
                onChange={(e) => setAutoRenewJoin(e.target.checked)}
              />
              <span>Enable auto-renew preference</span>
            </label>

            <button
              type="button"
              disabled={processingPayment || !selectedProvider}
              onClick={handleOnlineMembershipPay}
              style={{
                width: "100%",
                border: "none",
                borderRadius: 12,
                padding: "12px 16px",
                background: "#0d9488",
                color: "#fff",
                fontWeight: 700,
                fontSize: 15,
                cursor: "pointer",
              }}
            >
              {processingPayment ? "Processing..." : `Pay & Activate`}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default MembershipPage;