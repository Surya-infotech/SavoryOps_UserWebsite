import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import ArrowForwardIcon from "@mui/icons-material/ArrowForward";
import CakeOutlinedIcon from "@mui/icons-material/CakeOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import CheckIcon from "@mui/icons-material/Check";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import SearchIcon from "@mui/icons-material/Search";
import SearchOffIcon from "@mui/icons-material/SearchOff";
import WorkspacePremiumIcon from "@mui/icons-material/WorkspacePremium";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { getActiveBranch } from "../../utils/formatCurrency.js";
import {
  fetchWebsiteMembershipPlans,
  fetchWebsiteMembershipHistory,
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

const DETAIL_TABS = [
  { key: "overview", label: "Overview & Pass" },
  { key: "billing", label: "Billing & Receipts" },
  { key: "redemptions", label: "Order Savings Log" },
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

const getMembershipTotalPaid = (m) =>
  (Array.isArray(m?.paymentHistory) ? m.paymentHistory : []).reduce((sum, row) => {
    if (String(row.paymentStatus || "").toLowerCase() === "refunded") return sum;
    return sum + Number(row.totalAmount || 0);
  }, 0);

const MembershipHistoryPage = () => {
  const { translations = {}, isRtl } = useLanguage();
  const { showSnackbar } = useSnackbar();
  const { business } = useWebsiteStatus();
  const navigate = useNavigate();

  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);
  const [loading, setLoading] = useState(true);
  const [memberships, setMemberships] = useState([]);
  const [branchMap, setBranchMap] = useState({});
  const [currencyMeta, setCurrencyMeta] = useState(null);

  const [statusFilter, setStatusFilter] = useState("all");
  const [branchFilter, setBranchFilter] = useState("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedMembership, setSelectedMembership] = useState(null);
  const [detailTab, setDetailTab] = useState("overview");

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
        fetchWebsiteMembershipHistory({ customerId, branchId, subdomain }),
      ]);
      if (plansRes?.currencyMeta) {
        setCurrencyMeta(plansRes.currencyMeta);
      }
      const nextBranchMap = {};
      (Array.isArray(plansRes?.plans) ? plansRes.plans : []).forEach((p) => {
        (Array.isArray(p.eligibleBranches) ? p.eligibleBranches : []).forEach((b) => {
          if (b?.branchid != null && b?.branchname) {
            nextBranchMap[Number(b.branchid)] = b.branchname;
          }
        });
      });
      const list = Array.isArray(myRes?.memberships) ? myRes.memberships : [];
      list.forEach((m) => {
        if (m?.branchid != null && m?.branchname) {
          nextBranchMap[Number(m.branchid)] = m.branchname;
        }
      });
      setBranchMap(nextBranchMap);
      setMemberships(list);
    } catch (err) {
      console.error("Failed loading membership history:", err);
      showSnackbar("Unable to load membership history.", "error");
    } finally {
      setLoading(false);
    }
  }, [subdomain, customerId, branchId, showSnackbar]);

  useEffect(() => {
    document.title = `My Memberships | ${business?.businessname || "SavoryOps"}`;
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

  const branchOptions = useMemo(() => {
    const map = new Map();
    memberships.forEach((m) => {
      if (m.branchid != null) {
        const label = m.branchname || branchMap[Number(m.branchid)] || `Branch #${m.branchid}`;
        map.set(String(m.branchid), label);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [memberships, branchMap]);

  const filteredMemberships = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return memberships.filter((m) => {
      if (statusFilter !== "all" && String(m.status || "").toLowerCase() !== statusFilter) {
        return false;
      }
      if (branchFilter !== "all" && String(m.branchid ?? "") !== branchFilter) {
        return false;
      }
      if (!q) return true;
      const planName = String(m.planSnapshot?.planname || "").toLowerCase();
      const code = String(m.memberCode || "").toLowerCase();
      const bName = String(m.branchname || branchMap[Number(m.branchid)] || "").toLowerCase();
      const hasInvoiceMatch = (Array.isArray(m.paymentHistory) ? m.paymentHistory : []).some(
        (p) =>
          String(p.invoiceNo || "").toLowerCase().includes(q) ||
          String(p.transactionRef || "").toLowerCase().includes(q)
      );
      return planName.includes(q) || code.includes(q) || bName.includes(q) || hasInvoiceMatch;
    });
  }, [memberships, statusFilter, branchFilter, searchTerm, branchMap]);

  const openDetails = (membership) => {
    setDetailTab("overview");
    setSelectedMembership(membership);
  };

  return (
    <div className={`membership-page-wrapper membership-history-page ${isRtl ? "is-rtl" : ""}`}>
      <Breadcrumbs
        items={[
          { label: translations.home || "Home", path: "/" },
          { label: "My Memberships" },
        ]}
      />

      <div className="membership-container">
        {/* Status, Branch & Search Controls */}
        {memberships.length > 0 && (
          <div className="history-toolbar">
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

            <div className="history-toolbar-right">
              {branchOptions.length > 1 && (
                <select
                  className="history-branch-select"
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  aria-label="Filter by branch"
                >
                  <option value="all">All Branches</option>
                  {branchOptions.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              )}

              <div className="history-search-box">
                <SearchIcon className="search-icon" />
                <input
                  type="text"
                  placeholder="Search code, plan, invoice..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => setSearchTerm("")}
                    aria-label="Clear search"
                  >
                    <CloseIcon fontSize="small" />
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {loading ? (
          <div className="memberships-history-grid">
            {[1, 2, 3].map((k) => (
              <div key={k} className="membership-card-tile membership-shimmer-card">
                <div className="shimmer-box top-accent" />
                <div className="membership-card-main">
                  <div className="shimmer-header">
                    <div className="shimmer-box badge" />
                    <div className="shimmer-box pill" />
                  </div>
                  <div className="shimmer-brand-row">
                    <div className="shimmer-box avatar" />
                    <div className="shimmer-col">
                      <div className="shimmer-box line title-line" />
                      <div className="shimmer-box line sub-line" />
                    </div>
                  </div>
                  <div className="shimmer-box preview-line" />
                  <div className="shimmer-divider" />
                  <div className="shimmer-footer">
                    <div className="shimmer-box price" />
                    <div className="shimmer-box circle-btn" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : memberships.length === 0 ? (
          <div className="membership-empty-state">
            <div className="empty-icon-wrap">
              <CardMembershipIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">No memberships found</h2>
            <p className="empty-subtitle">
              You have not enrolled in or purchased a membership plan at this restaurant yet.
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
        ) : filteredMemberships.length === 0 ? (
          <div className="membership-empty-state">
            <div className="empty-icon-wrap">
              <SearchOffIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">No matching memberships</h2>
            <p className="empty-subtitle">
              Try adjusting your search or filter criteria.
            </p>
            <button
              type="button"
              className="empty-add-btn"
              onClick={() => {
                setSearchTerm("");
                setStatusFilter("all");
                setBranchFilter("all");
              }}
            >
              <CloseIcon fontSize="small" />
              <span>Clear Filters</span>
            </button>
          </div>
        ) : (
          <div className="memberships-history-grid">
            {filteredMemberships.map((m) => {
              const snap = m.planSnapshot || {};
              const accent = resolvePlanAccent(snap.badgeColor);
              const isPaidPlan =
                snap.planType === "paid" && Number(snap.price || 0) + Number(snap.signupFee || 0) > 0;
              const paymentRows = Array.isArray(m.paymentHistory) ? m.paymentHistory : [];
              const latestPayment = paymentRows.length > 0 ? paymentRows[paymentRows.length - 1] : null;
              const totalPaid = getMembershipTotalPaid(m);
              const branchLabel =
                m.branchname || (m.branchid != null ? branchMap[Number(m.branchid)] : "") || "All Branches";

              return (
                <div
                  key={m._id || m.membershipid}
                  className="membership-card-tile"
                  onClick={() => openDetails(m)}
                >
                  <div className="card-accent-bar" style={{ background: accent }} />

                  <div className="membership-card-main">
                    {/* 1. Header: Member Code, Plan Type, Status Pill */}
                    <div className="membership-tile-header">
                      <div className="header-tags-left">
                        <div className="member-no-badge">
                          <CardMembershipIcon className="member-no-icon" />
                          <span>{m.memberCode}</span>
                          <button
                            type="button"
                            className="code-copy-icon-btn"
                            title="Copy member code"
                            onClick={(e) => {
                              e.stopPropagation();
                              navigator.clipboard?.writeText(m.memberCode);
                              showSnackbar("Member code copied!", "success");
                            }}
                          >
                            <ContentCopyIcon style={{ fontSize: 13 }} />
                          </button>
                        </div>

                        <span className="membership-type-chip">{getPlanTypeLabel(snap.planType)}</span>
                      </div>

                      <span className={`history-status-pill status-${String(m.status || "").toLowerCase()}`}>
                        {String(m.status || "active").replace(/_/g, " ").toUpperCase()}
                      </span>
                    </div>

                    {/* 2. Plan & Branch Identity */}
                    <div className="membership-brand-row">
                      <div className="membership-avatar-box">
                        <WorkspacePremiumIcon />
                      </div>
                      <div className="membership-meta-col">
                        <h4 className="membership-plan-title" title={snap.planname || "Membership Plan"}>
                          {snap.planname || "Membership Plan"}
                        </h4>
                        <div className="membership-branch-subline" title={`${branchLabel} · ${formatChannelLabel(m.enrollmentChannel)}`}>
                          <LocationOnOutlinedIcon className="branch-pin-icon" />
                          <span>
                            {branchLabel} · {formatChannelLabel(m.enrollmentChannel)}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* 3. Usage & Savings Summary Preview */}
                    <div className="membership-summary-preview">
                      <span className="summary-count-badge">
                        {m.memberOrdersCount || 0} {Number(m.memberOrdersCount || 0) === 1 ? "order" : "orders"}
                      </span>
                      <span className="summary-preview-text">
                        Saved {formatAmt(m.totalSavedAmount || 0, m)} · {paymentRows.length}{" "}
                        {paymentRows.length === 1 ? "payment" : "payments"}
                      </span>
                    </div>

                    {/* 4. Payment & Validity Row */}
                    <div className="membership-tile-meta-row">
                      <span className="payment-badge-pill">
                        <PaymentsOutlinedIcon fontSize="inherit" />
                        <span>Paid: {formatAmt(totalPaid, m)}</span>
                      </span>

                      <div className="membership-date-pill">
                        <CalendarMonthOutlinedIcon fontSize="inherit" />
                        <span>
                          {formatDateValue(m.startDate)} → {m.endDate ? formatDateValue(m.endDate) : "Lifetime"}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* 5. Footer: Plan Price, Receipt PDF & Circular Arrow */}
                  <div className="membership-tile-footer">
                    <div className="membership-amount-display">
                      <span className="total-val">
                        {isPaidPlan ? formatAmt(snap.price || 0, m) : "Free"}
                      </span>
                      {isPaidPlan && (
                        <span className="total-cycle">/ {formatCycleLabel(snap.billingCycle)}</span>
                      )}
                    </div>

                    <div className="footer-actions-group">
                      {latestPayment && (
                        <button
                          type="button"
                          className="receipt-download-btn"
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadMembershipReceiptPdf({
                              membership: m,
                              paymentRow: latestPayment,
                              businessName: business?.businessname,
                              formatAmt,
                            });
                          }}
                        >
                          <DownloadIcon style={{ fontSize: 15 }} />
                          <span>PDF</span>
                        </button>
                      )}
                      <div className="membership-action-circle" title="View Full Details">
                        <ArrowForwardIcon className="arrow-icon" fontSize="small" />
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Level 2: Full Purchased Details Modal */}
      {selectedMembership && (() => {
        const m = selectedMembership;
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
        const branchLabel =
          m.branchname || (m.branchid != null ? branchMap[Number(m.branchid)] : "") || "All Branches";
        const totalPaid = getMembershipTotalPaid(m);

        return (
          <div className="membership-checkout-modal-backdrop" onClick={() => setSelectedMembership(null)}>
            <div className="membership-detail-modal history-detail-modal" onClick={(e) => e.stopPropagation()}>
              <div className="detail-modal-accent-bar" style={{ background: accent }} />
              <div className="detail-modal-inner">
                <div className="modal-header-row">
                  <div className="detail-modal-badges">
                    <span className="plan-badge" style={{ background: accent }}>
                      {snap.badgeText || "VIP"}
                    </span>
                    <span className="plan-type-chip">{getPlanTypeLabel(snap.planType)}</span>
                    <span className={`history-status-pill status-${String(m.status || "").toLowerCase()}`}>
                      {String(m.status || "active").replace(/_/g, " ").toUpperCase()}
                    </span>
                  </div>
                  <button
                    type="button"
                    className="modal-close-btn"
                    onClick={() => setSelectedMembership(null)}
                  >
                    <CloseIcon fontSize="small" />
                  </button>
                </div>

                <div className="detail-modal-title-row">
                  <div>
                    <h3>{snap.planname || "Membership Plan"}</h3>
                    <div className="history-code-inline" style={{ marginTop: 6 }}>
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
                    </div>
                  </div>
                  <div className="detail-modal-price-box">
                    <span className="price">{isPaidPlan ? formatAmt(snap.price || 0, m) : "Free"}</span>
                    {isPaidPlan && <span className="cycle">/ {formatCycleLabel(snap.billingCycle)}</span>}
                    {Number(snap.signupFee || 0) > 0 && (
                      <div className="detail-signup-note">
                        + {formatAmt(snap.signupFee, m)} signup fee
                      </div>
                    )}
                  </div>
                </div>

                {/* Modal Tabs */}
                <div className="history-modal-tabs">
                  {DETAIL_TABS.map((t) => {
                    const countSuffix =
                      t.key === "billing"
                        ? ` (${paymentRows.length})`
                        : t.key === "redemptions"
                          ? ` (${redemptionRows.length})`
                          : "";
                    return (
                      <button
                        key={t.key}
                        type="button"
                        className={`history-modal-tab ${detailTab === t.key ? "is-active" : ""}`}
                        onClick={() => setDetailTab(t.key)}
                      >
                        {t.label}
                        {countSuffix}
                      </button>
                    );
                  })}
                </div>

                {detailTab === "overview" && (
                  <>
                    {m.qrCodeDataUrl && (
                      <div className="history-qr-drawer">
                        <img src={m.qrCodeDataUrl} alt={m.memberCode} />
                        <div>
                          <strong>Member Pass QR ({m.memberCode})</strong>
                          <p>Present this code at {m.businessname || "the restaurant"} counter to verify perks.</p>
                        </div>
                      </div>
                    )}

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
                        <span className="detail-k">Business & Branch</span>
                        <span className="detail-v">
                          {[m.businessname, branchLabel].filter(Boolean).join(" · ")}
                        </span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Enrolled / Start Date</span>
                        <span className="detail-v">{formatDateValue(m.startDate, true)}</span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Valid Until</span>
                        <span className="detail-v">
                          {m.endDate ? formatDateValue(m.endDate, true) : "Lifetime Validity"}
                        </span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Channel & Gateway</span>
                        <span className="detail-v">
                          {formatChannelLabel(m.enrollmentChannel)} · {formatProviderLabel(m.gatewayProvider)}
                        </span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Total Paid</span>
                        <span className="detail-v">{formatAmt(totalPaid, m)}</span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Total Saved</span>
                        <span className="detail-v highlight-green">
                          {formatAmt(m.totalSavedAmount || 0, m)}
                        </span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">Orders / Coupons</span>
                        <span className="detail-v">
                          {m.memberOrdersCount || 0} orders · {allowStacking ? "Stackable" : "Not Stackable"}
                        </span>
                      </div>
                      {m.pausedAt && (
                        <div className="history-detail-cell">
                          <span className="detail-k">Paused At</span>
                          <span className="detail-v">{formatDateValue(m.pausedAt, true)}</span>
                        </div>
                      )}
                      {m.cancelledAt && (
                        <div className="history-detail-cell">
                          <span className="detail-k">Cancelled At</span>
                          <span className="detail-v">
                            {formatDateValue(m.cancelledAt, true)}
                            {m.cancelReason ? ` (${m.cancelReason})` : ""}
                          </span>
                        </div>
                      )}
                    </div>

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
                  </>
                )}

                {detailTab === "billing" && (
                  <div className="history-sub-section" style={{ borderTop: "none", paddingTop: 0 }}>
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
                                  {row.transactionRef && <div className="cell-sub">{row.transactionRef}</div>}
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
                )}

                {detailTab === "redemptions" && (
                  <div className="history-sub-section" style={{ borderTop: "none", paddingTop: 0 }}>
                    {redemptionRows.length === 0 ? (
                      <p className="history-empty-note">No order redemptions recorded yet.</p>
                    ) : (
                      <div className="history-table-scroll">
                        <table className="payment-history-table">
                          <thead>
                            <tr>
                              <th>Order No</th>
                              <th>Branch</th>
                              <th>Date</th>
                              <th>Channel</th>
                              <th>Order Total</th>
                              <th>Saved</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {redemptionRows.map((log, idx) => {
                              const savedTotal =
                                Number(log.discountamount || 0) +
                                Number(log.freeDeliverySaved || 0) +
                                Number(log.allowanceSavings || 0);
                              const logBranch =
                                log.branchid != null
                                  ? branchMap[Number(log.branchid)] || `Branch #${log.branchid}`
                                  : "-";
                              return (
                                <tr key={`${log.orderId || log.redeemedAt || idx}`}>
                                  <td className="cell-strong">
                                    {log.orderno != null ? `#${log.orderno}` : log.orderId || "-"}
                                  </td>
                                  <td>{logBranch}</td>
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
                    )}
                  </div>
                )}

                <div className="detail-modal-footer">
                  <button
                    type="button"
                    className="detail-modal-secondary-btn"
                    onClick={() => setSelectedMembership(null)}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default MembershipHistoryPage;
