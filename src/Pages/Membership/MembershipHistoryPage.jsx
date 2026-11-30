import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import CakeOutlinedIcon from "@mui/icons-material/CakeOutlined";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import CheckIcon from "@mui/icons-material/Check";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import HistoryIcon from "@mui/icons-material/History";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import SavingsOutlinedIcon from "@mui/icons-material/SavingsOutlined";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { getActiveBranch } from "../../utils/formatCurrency.js";
import {
  fetchWebsiteMembershipPlans,
  fetchWebsiteMyMembership,
  formatAllowancePeriod,
} from "../../utils/membershipService.js";
import {
  buildPlanPerks,
  createMembershipAmountFormatter,
  downloadMembershipReceiptPdf,
  formatCycleLabel,
  getPlanTypeLabel,
  resolvePlanAccent,
} from "../../utils/membershipDisplay.js";
import "../../Scss/Pages/Membership/membershippage.scss";

const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

const STATUS_TABS = [
  { key: "all", label: "All" },
  { key: "active", label: "Active" },
  { key: "paused", label: "Paused" },
  { key: "expired", label: "Expired" },
  { key: "cancelled", label: "Cancelled" },
];

const formatChannelLabel = (channel) => {
  const map = {
    website: "Website",
    user_app: "Mobile App",
    pos: "POS Counter",
    employee_app: "Staff App",
    owner_panel: "Owner Panel",
    auto_tier: "Auto Tier",
  };
  const key = String(channel || "").trim().toLowerCase();
  return map[key] || (channel ? String(channel) : "-");
};

const formatProviderLabel = (provider) => {
  if (!provider) return "-";
  const val = String(provider).trim().toLowerCase();
  if (val === "pos_terminal") return "POS Terminal";
  if (val === "free") return "Free / Tier";
  return val.charAt(0).toUpperCase() + val.slice(1);
};

const formatDateValue = (value, includeTime = false) => {
  if (!value) return "-";
  const dt = new Date(value);
  if (Number.isNaN(dt.getTime())) return String(value);
  return includeTime ? dt.toLocaleString() : dt.toLocaleDateString();
};

const MembershipHistoryPage = () => {
  const { translations = {}, isRtl } = useLanguage();
  const { showSnackbar } = useSnackbar();
  const { business } = useWebsiteStatus();
  const navigate = useNavigate();

  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);
  const [loading, setLoading] = useState(true);
  const [memberships, setMemberships] = useState([]);
  const [currencyMeta, setCurrencyMeta] = useState(null);
  const [statusFilter, setStatusFilter] = useState("all");
  const [openQrIds, setOpenQrIds] = useState({});

  const subdomain = getWebsiteSubdomain();
  const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : null;
  const branchId = selectedBranch?._id || selectedBranch?.branchid || currencyMeta?.branchId || null;

  const formatAmt = useMemo(
    () => createMembershipAmountFormatter(currencyMeta, selectedBranch),
    [currencyMeta, selectedBranch]
  );

  const loadHistory = useCallback(async () => {
    if (!subdomain || !customerId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [plansRes, myRes] = await Promise.all([
        fetchWebsiteMembershipPlans({ subdomain }),
        fetchWebsiteMyMembership({ customerId, branchId, subdomain }),
      ]);
      if (plansRes?.currencyMeta) {
        setCurrencyMeta(plansRes.currencyMeta);
      }
      setMemberships(Array.isArray(myRes?.memberships) ? myRes.memberships : []);
    } catch (err) {
      console.error("Failed loading membership purchase history:", err);
      showSnackbar("Unable to load membership purchase history.", "error");
    } finally {
      setLoading(false);
    }
  }, [subdomain, customerId, branchId, showSnackbar]);

  useEffect(() => {
    document.title = `Membership Purchase History | ${business?.businessname || "SavoryOps"}`;
  }, [business]);

  useEffect(() => {
    const handleBranch = (e) => {
      if (e?.detail) setSelectedBranch(e.detail);
    };
    window.addEventListener("branchChange", handleBranch);
    return () => window.removeEventListener("branchChange", handleBranch);
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const summaryStats = useMemo(() => {
    let totalSpent = 0;
    let totalSaved = 0;
    let totalOrders = 0;
    let totalReceipts = 0;

    memberships.forEach((m) => {
      totalSaved += Number(m.totalSavedAmount || 0);
      totalOrders += Number(m.memberOrdersCount || 0);
      const history = Array.isArray(m.paymentHistory) ? m.paymentHistory : [];
      totalReceipts += history.length;
      history.forEach((p) => {
        if (String(p.paymentStatus || "").toLowerCase() !== "refunded") {
          totalSpent += Number(p.totalAmount || 0);
        }
      });
    });

    return {
      totalPurchases: memberships.length,
      totalSpent,
      totalSaved,
      totalOrders,
      totalReceipts,
    };
  }, [memberships]);

  const filteredMemberships = useMemo(() => {
    if (statusFilter === "all") return memberships;
    return memberships.filter((m) => String(m.status || "").toLowerCase() === statusFilter);
  }, [memberships, statusFilter]);

  const toggleQrPreview = (membershipId) => {
    setOpenQrIds((prev) => ({ ...prev, [membershipId]: !prev[membershipId] }));
  };

  return (
    <div className={`membership-page-wrapper membership-history-page ${isRtl ? "is-rtl" : ""}`}>
      <Breadcrumbs
        items={[
          { label: translations.home || "Home", path: "/" },
          { label: translations.membership || "Membership", path: "/membership" },
          { label: "Purchase History" },
        ]}
      />

      <div className="membership-container">
        <div className="history-page-header">
          <div>
            <h1 className="history-page-title">Membership Purchase History</h1>
            <p className="history-page-subtitle">
              View all enrolled memberships, plan benefits, billing receipts, and member order usage details.
            </p>
          </div>
          <button
            type="button"
            className="membership-history-back-btn"
            onClick={() => navigate("/membership")}
          >
            <ArrowBackIcon style={{ fontSize: 17 }} />
            <span>Back to Membership Plans</span>
          </button>
        </div>

        {/* Overview KPI Strip */}
        <div className="history-summary-grid">
          <div className="history-kpi-card">
            <div className="kpi-icon-box">
              <CardMembershipIcon fontSize="small" />
            </div>
            <div>
              <span className="kpi-label">Enrolled Plans</span>
              <strong className="kpi-value">{summaryStats.totalPurchases}</strong>
            </div>
          </div>

          <div className="history-kpi-card">
            <div className="kpi-icon-box">
              <ReceiptLongOutlinedIcon fontSize="small" />
            </div>
            <div>
              <span className="kpi-label">Total Purchased ({summaryStats.totalReceipts} payments)</span>
              <strong className="kpi-value">{formatAmt(summaryStats.totalSpent)}</strong>
            </div>
          </div>

          <div className="history-kpi-card">
            <div className="kpi-icon-box">
              <SavingsOutlinedIcon fontSize="small" />
            </div>
            <div>
              <span className="kpi-label">Total Saved</span>
              <strong className="kpi-value">{formatAmt(summaryStats.totalSaved)}</strong>
            </div>
          </div>

          <div className="history-kpi-card">
            <div className="kpi-icon-box">
              <ShoppingBagOutlinedIcon fontSize="small" />
            </div>
            <div>
              <span className="kpi-label">Member Orders</span>
              <strong className="kpi-value">{summaryStats.totalOrders}</strong>
            </div>
          </div>
        </div>

        {/* Status Filter Tabs */}
        {memberships.length > 0 && (
          <div className="history-filter-tabs">
            {STATUS_TABS.map((tab) => {
              const count =
                tab.key === "all"
                  ? memberships.length
                  : memberships.filter((m) => String(m.status || "").toLowerCase() === tab.key).length;
              if (tab.key !== "all" && count === 0) return null;
              return (
                <button
                  key={tab.key}
                  type="button"
                  className={`history-filter-tab ${statusFilter === tab.key ? "is-active" : ""}`}
                  onClick={() => setStatusFilter(tab.key)}
                >
                  <span>{tab.label}</span>
                  <span className="tab-count">{count}</span>
                </button>
              );
            })}
          </div>
        )}

        {loading ? (
          <div className="plans-grid">
            {[1, 2].map((k) => (
              <div key={k} className="plan-card shimmer-tile">
                <div className="shimmer-bar" />
                <div className="plan-card-body">
                  <div className="shimmer-line line-pill" />
                  <div className="shimmer-line line-title" />
                  <div className="shimmer-line line-meta" />
                  <div className="shimmer-line line-meta short" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredMemberships.length === 0 ? (
          <div className="membership-empty-state">
            <div className="empty-icon-wrap">
              <HistoryIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">No membership purchases found</h2>
            <p className="empty-subtitle">
              {statusFilter === "all"
                ? "You have not enrolled in or purchased a membership plan at this restaurant yet."
                : `No ${statusFilter} membership records found.`}
            </p>
            <button
              type="button"
              className="empty-add-btn"
              onClick={() => navigate("/membership")}
            >
              <CardMembershipIcon fontSize="small" />
              <span>Browse Membership Plans</span>
            </button>
          </div>
        ) : (
          <div className="history-cards-stack">
            {filteredMemberships.map((m) => {
              const snap = m.planSnapshot || {};
              const accent = resolvePlanAccent(snap.badgeColor);
              const isPaidPlan =
                snap.planType === "paid" && Number(snap.price || 0) + Number(snap.signupFee || 0) > 0;
              const perks = buildPlanPerks(snap, (v) => formatAmt(v, m), { compact: false });
              const paymentRows = Array.isArray(m.paymentHistory) ? [...m.paymentHistory].reverse() : [];
              const redemptionRows = Array.isArray(m.redemptionLogs) ? [...m.redemptionLogs].reverse() : [];
              const allowances = Array.isArray(m.remainingAllowances) ? m.remainingAllowances : [];
              const birthdayPerk = String(snap.benefits?.birthdayPerkText || "").trim();
              const allowStacking = Boolean(snap.benefits?.allowCouponStacking);
              const showQr = Boolean(openQrIds[m.membershipid]);

              return (
                <div key={m._id || m.membershipid} className="history-purchase-card">
                  <div className="history-card-accent" style={{ background: accent }} />
                  <div className="history-card-body">
                    {/* Top Header */}
                    <div className="history-card-top">
                      <div className="history-card-identity">
                        <div className="history-badge-row">
                          <span className="plan-badge" style={{ background: accent }}>
                            {snap.badgeText || "VIP"}
                          </span>
                          <span className="plan-type-chip">{getPlanTypeLabel(snap.planType)}</span>
                          <span className={`history-status-pill status-${String(m.status || "").toLowerCase()}`}>
                            {String(m.status || "active").replace(/_/g, " ").toUpperCase()}
                          </span>
                        </div>
                        <h2 className="history-plan-title">{snap.planname || "Membership Plan"}</h2>
                        <div className="history-code-inline">
                          <span className="member-code-chip">{m.memberCode}</span>
                          <button
                            type="button"
                            className="inline-icon-btn"
                            onClick={() => {
                              navigator.clipboard?.writeText(m.memberCode);
                              showSnackbar("Member code copied!", "success");
                            }}
                          >
                            <ContentCopyIcon style={{ fontSize: 13 }} />
                            <span>Copy Code</span>
                          </button>
                          {m.qrCodeDataUrl && (
                            <button
                              type="button"
                              className="inline-icon-btn"
                              onClick={() => toggleQrPreview(m.membershipid)}
                            >
                              <QrCode2Icon style={{ fontSize: 14 }} />
                              <span>{showQr ? "Hide Pass QR" : "Show Pass QR"}</span>
                            </button>
                          )}
                        </div>
                      </div>

                      <div className="history-price-box">
                        <div className="history-price-main">
                          {isPaidPlan ? formatAmt(snap.price || 0, m) : "Free"}
                          {isPaidPlan && <span className="price-cycle"> / {formatCycleLabel(snap.billingCycle)}</span>}
                        </div>
                        {Number(snap.signupFee || 0) > 0 && (
                          <div className="price-signup-sub">
                            + {formatAmt(snap.signupFee, m)} signup fee
                          </div>
                        )}
                      </div>
                    </div>

                    {showQr && m.qrCodeDataUrl && (
                      <div className="history-qr-drawer">
                        <img src={m.qrCodeDataUrl} alt={m.memberCode} />
                        <div>
                          <strong>Member Pass QR ({m.memberCode})</strong>
                          <p>Present this code at any eligible branch counter to verify your membership.</p>
                        </div>
                      </div>
                    )}

                    {/* All Purchased Details Grid */}
                    <div className="history-details-grid">
                      <div className="history-detail-cell">
                        <span className="detail-k">Member Name</span>
                        <span className="detail-v">{m.customername || "-"}</span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Phone</span>
                        <span className="detail-v">{m.customerphone || "-"}</span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Restaurant & Branch</span>
                        <span className="detail-v">
                          {[m.businessname, m.branchname].filter(Boolean).join(" · ") || "-"}
                        </span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Start / Enrolled Date</span>
                        <span className="detail-v">{formatDateValue(m.startDate, true)}</span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Valid Until</span>
                        <span className="detail-v">
                          {m.endDate ? formatDateValue(m.endDate, true) : "Lifetime Validity"}
                        </span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Enrollment Channel</span>
                        <span className="detail-v">{formatChannelLabel(m.enrollmentChannel)}</span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Gateway / Method</span>
                        <span className="detail-v">{formatProviderLabel(m.gatewayProvider)}</span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Total Saved</span>
                        <span className="detail-v highlight-green">
                          {formatAmt(m.totalSavedAmount || 0, m)}
                        </span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Orders Used</span>
                        <span className="detail-v">{m.memberOrdersCount || 0}</span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Promo Coupons</span>
                        <span className="detail-v">{allowStacking ? "Stackable" : "Not Stackable"}</span>
                      </div>
                      {m.customeremail ? (
                        <div className="history-detail-cell">
                          <span className="detail-k">Email</span>
                          <span className="detail-v">{m.customeremail}</span>
                        </div>
                      ) : null}
                      {m.pausedAt ? (
                        <div className="history-detail-cell">
                          <span className="detail-k">Paused At</span>
                          <span className="detail-v">{formatDateValue(m.pausedAt, true)}</span>
                        </div>
                      ) : null}
                      {m.cancelledAt ? (
                        <div className="history-detail-cell">
                          <span className="detail-k">Cancelled At</span>
                          <span className="detail-v">
                            {formatDateValue(m.cancelledAt, true)}
                            {m.cancelReason ? ` (${m.cancelReason})` : ""}
                          </span>
                        </div>
                      ) : null}
                    </div>

                    {/* Purchased Plan Benefits & Allowances */}
                    {(perks.length > 0 || allowances.length > 0 || birthdayPerk) && (
                      <div className="history-sub-section">
                        <h4>Included Plan Benefits & Allowances</h4>
                        {perks.length > 0 && (
                          <ul className="history-perks-list">
                            {perks.map((perk) => (
                              <li key={perk.key}>
                                <span className="perk-check-icon">
                                  <CheckIcon fontSize="inherit" />
                                </span>
                                <span>{perk.text}</span>
                              </li>
                            ))}
                          </ul>
                        )}
                        {allowances.length > 0 && (
                          <div className="detail-allowance-pills">
                            {allowances.map((a, idx) => (
                              <span key={`${a.itemid}_${idx}`} className="detail-allowance-pill">
                                {a.itemname || `Item #${a.itemid}`} · {a.remainingQty}/{a.maxQtyPerPeriod} left (
                                {formatAllowancePeriod(a.period)})
                              </span>
                            ))}
                          </div>
                        )}
                        {birthdayPerk && (
                          <div className="detail-birthday-box">
                            <CakeOutlinedIcon className="birthday-icon" />
                            <span>{birthdayPerk}</span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Payment Transactions & Receipts */}
                    <div className="history-sub-section">
                      <h4>Payment History & Receipts ({paymentRows.length})</h4>
                      {paymentRows.length === 0 ? (
                        <p className="history-empty-note">No payment transactions recorded for this plan.</p>
                      ) : (
                        <div className="history-table-scroll">
                          <table className="payment-history-table">
                            <thead>
                              <tr>
                                <th>Invoice / Ref</th>
                                <th>Date</th>
                                <th>Method</th>
                                <th>Subtotal</th>
                                <th>Tax</th>
                                <th>Total</th>
                                <th>Status</th>
                                <th>Receipt</th>
                              </tr>
                            </thead>
                            <tbody>
                              {paymentRows.map((row, idx) => (
                                <tr key={`${row.transactionRef || "pay"}-${idx}`}>
                                  <td>
                                    <div className="cell-strong">{row.invoiceNo || "-"}</div>
                                    {row.transactionRef && (
                                      <div className="cell-sub">{row.transactionRef}</div>
                                    )}
                                  </td>
                                  <td>{formatDateValue(row.paidAt, true)}</td>
                                  <td>
                                    {row.paymentMethod || "-"}
                                    {row.provider ? ` (${row.provider})` : ""}
                                  </td>
                                  <td>{formatAmt(row.amount || 0, m)}</td>
                                  <td>{formatAmt(row.taxAmount || 0, m)}</td>
                                  <td className="cell-strong">{formatAmt(row.totalAmount || 0, m)}</td>
                                  <td>
                                    <span className={`pay-status-badge status-${String(row.paymentStatus || "paid").toLowerCase()}`}>
                                      {row.paymentStatus || "Paid"}
                                    </span>
                                  </td>
                                  <td>
                                    <button
                                      type="button"
                                      className="receipt-download-btn"
                                      onClick={() =>
                                        downloadMembershipReceiptPdf({
                                          membership: m,
                                          paymentRow: row,
                                          businessName: business?.businessname,
                                          formatAmt,
                                        })
                                      }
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

                    {/* Member Order Savings / Redemption Log */}
                    {redemptionRows.length > 0 && (
                      <div className="history-sub-section">
                        <h4>Order Redemption Log ({redemptionRows.length})</h4>
                        <div className="history-table-scroll">
                          <table className="payment-history-table">
                            <thead>
                              <tr>
                                <th>Order No</th>
                                <th>Date</th>
                                <th>Channel</th>
                                <th>Order Total</th>
                                <th>Total Saved</th>
                                <th>Status</th>
                              </tr>
                            </thead>
                            <tbody>
                              {redemptionRows.map((log, idx) => {
                                const savedTotal =
                                  Number(log.discountamount || 0) +
                                  Number(log.freeDeliverySaved || 0) +
                                  Number(log.allowanceSavings || 0);
                                return (
                                  <tr key={`${log.orderId || log.redeemedAt || idx}`}>
                                    <td className="cell-strong">
                                      {log.orderno != null ? `#${log.orderno}` : log.orderId || "-"}
                                    </td>
                                    <td>{formatDateValue(log.redeemedAt, true)}</td>
                                    <td>{formatChannelLabel(log.channel)}</td>
                                    <td>{formatAmt(log.ordertotal || 0, m)}</td>
                                    <td className="cell-strong">{formatAmt(savedTotal, m)}</td>
                                    <td>
                                      <span className={`pay-status-badge status-${String(log.status || "redeemed").toLowerCase()}`}>
                                        {log.status || "redeemed"}
                                      </span>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default MembershipHistoryPage;
