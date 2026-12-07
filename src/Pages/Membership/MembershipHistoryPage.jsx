import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import CakeOutlinedIcon from "@mui/icons-material/CakeOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import CloseIcon from "@mui/icons-material/Close";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import DownloadIcon from "@mui/icons-material/Download";
import PaymentsOutlinedIcon from "@mui/icons-material/PaymentsOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import SearchIcon from "@mui/icons-material/Search";
import SearchOffIcon from "@mui/icons-material/SearchOff";
import StorefrontOutlinedIcon from "@mui/icons-material/StorefrontOutlined";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { getActiveBranch } from "../../utils/formatCurrency.js";
import {
  fetchWebsiteMembershipPlans,
  fetchWebsiteMembershipHistory,
  formatAllowancePeriod,
  formatMembershipDateValue,
} from "../../utils/membershipService.js";
import {
  createMembershipAmountFormatter,
  downloadMembershipReceiptPdf,
  formatCycleLabel,
  getPlanTypeLabel,
  resolvePlanAccent,
} from "../../utils/membershipDisplay.js";
import MembershipPlanIcon from "./MembershipPlanIcon.jsx";
import "../../Scss/Pages/Membership/membershippage.scss";

const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

const DETAIL_TABS = [
  { key: "overview", labelKey: "overviewandpass" },
  { key: "redemptions", labelKey: "ordersavingslog" },
];

const formatChannelLabel = (channel, translations = {}) => {
  const map = {
    website: translations.website,
    user_app: translations.mobileapp,
    pos: translations.poscounter,
    employee_app: translations.staffapp,
    owner_panel: translations.ownerpanel,
    auto_tier: translations.autotier,
  };
  const key = String(channel || "").trim().toLowerCase();
  return map[key] || (channel ? String(channel) : "-");
};

const formatDateValue = (value, includeTime = false, settings = null) =>
  formatMembershipDateValue(value, settings, includeTime) || "-";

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
        fetchWebsiteMembershipPlans({ subdomain, branchId, allCurrencies: true }),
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
      showSnackbar(translations.unabletoloadmembershiphistory, "error");
    } finally {
      setLoading(false);
    }
  }, [subdomain, customerId, branchId, showSnackbar, translations]);

  useEffect(() => {
    document.title = `${translations.mymemberships} | ${business?.businessname || translations.businessname}`;
  }, [business, translations]);

  useEffect(() => {
    const handleBranch = (e) => {
      if (e?.detail) setSelectedBranch(e.detail);
    };
    window.addEventListener("branchChange", handleBranch);
    return () => window.removeEventListener("branchChange", handleBranch);
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      loadHistory();
    }, 0);
    return () => clearTimeout(t);
  }, [loadHistory]);

  const branchOptions = useMemo(() => {
    const map = new Map();
    memberships.forEach((m) => {
      if (m.branchid != null) {
        const label = m.branchname || branchMap[Number(m.branchid)] || `${translations.branch} #${m.branchid}`;
        map.set(String(m.branchid), label);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [memberships, branchMap, translations]);

  const filteredMemberships = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return memberships
      .filter((m) => {
        if (branchFilter !== "all" && String(m.branchid ?? "") !== branchFilter) {
          return false;
        }
        if (!q) return true;
        const planName = String(m.planname || m.planSnapshot?.planname || "").toLowerCase();
        const code = String(m.memberCode || "").toLowerCase();
        const bName = String(m.branchname || branchMap[Number(m.branchid)] || "").toLowerCase();
        const hasInvoiceMatch = (Array.isArray(m.paymentHistory) ? m.paymentHistory : []).some(
          (p) =>
            String(p.invoiceNo || "").toLowerCase().includes(q) ||
            String(p.transactionRef || "").toLowerCase().includes(q)
        );
        return planName.includes(q) || code.includes(q) || bName.includes(q) || hasInvoiceMatch;
      })
      .sort((a, b) => {
        const timeA = new Date(a.createdAt || a.startedAt || a.updatedAt || 0).getTime();
        const timeB = new Date(b.createdAt || b.startedAt || b.updatedAt || 0).getTime();
        if (timeB !== timeA) return timeB - timeA;
        return Number(b.membershipid || 0) - Number(a.membershipid || 0);
      });
  }, [memberships, branchFilter, searchTerm, branchMap]);

  const openDetails = (membership) => {
    setDetailTab("overview");
    setSelectedMembership(membership);
  };

  const renderMemberCodeBadge = (code) => (
    <div className="member-no-badge">
      <CardMembershipIcon className="member-no-icon" />
      <span>{code}</span>
      <button
        type="button"
        className="code-copy-icon-btn"
        title={translations.copymembercode}
        onClick={(e) => {
          e.stopPropagation();
          navigator.clipboard?.writeText(code);
          showSnackbar(translations.membercodecopied, "success");
        }}
      >
        <ContentCopyIcon style={{ fontSize: 13 }} />
      </button>
    </div>
  );

  return (
    <div className={`membership-page-wrapper membership-history-page ${isRtl ? "is-rtl" : ""}`}>
      <Breadcrumbs
        items={[
          { label: translations.home, path: "/" },
          { label: translations.mymemberships },
        ]}
      />

      <div className="membership-container">
        {/* Branch & Search Controls */}
        {memberships.length > 0 && (
          <div className="history-toolbar">
            <div className="history-toolbar-right">
              {branchOptions.length > 1 && (
                <select
                  className="history-branch-select"
                  value={branchFilter}
                  onChange={(e) => setBranchFilter(e.target.value)}
                  aria-label={translations.branch}
                >
                  <option value="all">{translations.allbranches}</option>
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
                  placeholder={translations.searchmembershipplaceholder}
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
                {searchTerm && (
                  <button
                    type="button"
                    className="search-clear-btn"
                    onClick={() => setSearchTerm("")}
                    aria-label={translations.clearsearch}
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
            <h2 className="empty-title">{translations.nomembershipsfound}</h2>
            <p className="empty-subtitle">
              {translations.nomembershipsyetdesc}
            </p>
            <button
              type="button"
              className="empty-add-btn"
              onClick={() => navigate("/membership")}
            >
              <CardMembershipIcon fontSize="small" />
              <span>{translations.browsemembershipplans}</span>
            </button>
          </div>
        ) : filteredMemberships.length === 0 ? (
          <div className="membership-empty-state">
            <div className="empty-icon-wrap">
              <SearchOffIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">{translations.nomatchingmemberships}</h2>
            <p className="empty-subtitle">
              {translations.tryadjustingmembershipfilters}
            </p>
            <button
              type="button"
              className="empty-add-btn"
              onClick={() => {
                setSearchTerm("");
                setBranchFilter("all");
              }}
            >
              <CloseIcon fontSize="small" />
              <span>{translations.clearfilters}</span>
            </button>
          </div>
        ) : (
          <div className="memberships-history-grid">
            {filteredMemberships.map((m) => {
              const snap = m.planname ? m : (m.planSnapshot || m);
              const accent = resolvePlanAccent(snap.badgeColor);
              const isPaidPlan =
                snap.planType === "paid" && Number(snap.price || 0) + Number(snap.signupFee || 0) > 0;
              const paymentRows = Array.isArray(m.paymentHistory) ? m.paymentHistory : [];
              const latestPayment = paymentRows.length > 0 ? paymentRows[paymentRows.length - 1] : null;
              const totalPaid = getMembershipTotalPaid(m);
              const businessLabel = m.businessname || business?.businessname || "-";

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
                        {renderMemberCodeBadge(m.memberCode)}
                      </div>

                      <span className={`history-status-pill status-${String(m.status || "").toLowerCase()}`}>
                        {translations[String(m.status || "active").toLowerCase().replace(/_/g, "")] ||
                          String(m.status || "").replace(/_/g, " ").toUpperCase()}
                      </span>
                    </div>

                    {/* 2. Plan & Business Identity */}
                    <div className="membership-brand-row">
                      <div className="membership-avatar-box">
                        <MembershipPlanIcon icon={snap.icon || m.icon || "crown"} />
                      </div>
                      <div className="membership-meta-col">
                        <h4 className="membership-plan-title" title={snap.planname || translations.membership}>
                          {snap.planname || translations.membership}
                        </h4>
                        <div className="membership-branch-subline" title={businessLabel}>
                          <StorefrontOutlinedIcon className="branch-pin-icon" />
                          <span>{businessLabel}</span>
                        </div>
                      </div>
                    </div>

                    {/* 3. Payment & Validity Row */}
                    <div className="membership-tile-meta-row">
                      <span className="payment-badge-pill">
                        <PaymentsOutlinedIcon fontSize="inherit" />
                        <span>{formatAmt(totalPaid, m)}</span>
                      </span>

                      <div className="membership-date-pill">
                        <CalendarMonthOutlinedIcon fontSize="inherit" />
                        <span>
                          {m.startDateFormatted || formatDateValue(m.startDate, false, m.dateTimeSettings)} →{" "}
                          {m.endDate
                            ? m.endDateFormatted || formatDateValue(m.endDate, false, m.dateTimeSettings)
                            : translations.lifetime}
                        </span>
                      </div>
                    </div>

                    {m.isCurrencyCompatible === false && m.currency && (
                      <div
                        style={{
                          marginTop: 8,
                          padding: "4px 10px",
                          borderRadius: 8,
                          backgroundColor: "rgba(245, 158, 11, 0.12)",
                          color: "#b45309",
                          fontSize: 11.5,
                          fontWeight: 600,
                        }}
                      >
                        {translations.validatbranchesonlyprefix} {String(m.currency).toUpperCase()} {translations.branchesonly}
                      </div>
                    )}
                  </div>

                  {/* 5. Footer: Plan Price, Receipt PDF & Circular Arrow */}
                  <div className="membership-tile-footer">
                    <div className="membership-amount-display">
                      <span className="total-val">
                        {isPaidPlan ? formatAmt(snap.price || 0, m) : translations.free}
                      </span>
                    </div>

                    <div className="footer-actions-group">
                      {latestPayment && (
                        <button
                          type="button"
                          className="receipt-download-btn"
                          title={translations.generatepdfinvoice}
                          aria-label={translations.generatepdfinvoice}
                          onClick={async (e) => {
                            e.stopPropagation();
                            try {
                              await downloadMembershipReceiptPdf({
                                membership: m,
                                paymentRow: latestPayment,
                                businessName: business?.businessname,
                                businessLogoUrl: business?.imageUrl || m.businessImageUrl || "",
                                formatAmt,
                                translations,
                              });
                            } catch {
                              showSnackbar(translations.unabletogenerateinvoicepdf, "error");
                            }
                          }}
                        >
                          <DownloadIcon style={{ fontSize: 18 }} />
                        </button>
                      )}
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
        const snap = m.planname ? m : (m.planSnapshot || m);
        const accent = resolvePlanAccent(snap.badgeColor);
        const isPaidPlan =
          snap.planType === "paid" && Number(snap.price || 0) + Number(snap.signupFee || 0) > 0;
        const totalPaid = getMembershipTotalPaid(m);
        const benefits = snap.benefits || {};
        const paymentRows = Array.isArray(m.paymentHistory) ? [...m.paymentHistory].reverse() : [];
        const redemptionRows = Array.isArray(m.redemptionLogs) ? [...m.redemptionLogs].reverse() : [];
        const allowances =
          Array.isArray(m.remainingAllowances) && m.remainingAllowances.length > 0
            ? m.remainingAllowances
            : Array.isArray(snap.itemAllowances)
              ? snap.itemAllowances
              : [];
        const birthdayPerk = String(benefits.birthdayPerkText || "").trim();
        const allowStacking = Boolean(benefits.allowCouponStacking);
        const orderTypes = Array.isArray(snap.ordertypes) ? snap.ordertypes.filter(Boolean) : [];
        const eligibleBranchesList =
          snap.planLevel === "branch"
            ? (Array.isArray(snap.eligibleBranches) && snap.eligibleBranches.length > 0
              ? snap.eligibleBranches
                .map((b) => b.branchname || branchMap[Number(b.branchid)] || `#${b.branchid}`)
                .filter(Boolean)
              : Array.isArray(snap.branchids) && snap.branchids.length > 0
                ? snap.branchids.map((id) => branchMap[Number(id)] || `#${id}`).filter(Boolean)
                : ["-"])
            : [translations.allbranches];
        const discountDisplay =
          Number(benefits.discountValue || 0) > 0
            ? benefits.discountType === "fixed"
              ? formatAmt(benefits.discountValue || 0, m)
              : `${Number(benefits.discountValue || 0)}%`
            : benefits.discountType === "fixed"
              ? formatAmt(0, m)
              : "0%";

        return (
          <div className="membership-checkout-modal-backdrop" onClick={() => setSelectedMembership(null)}>
            <div className="membership-detail-modal history-detail-modal" onClick={(e) => e.stopPropagation()}>
              <div className="detail-modal-accent-bar" style={{ background: accent }} />
              <div className="detail-modal-inner">
                <div className="modal-header-row">
                  <div className="detail-modal-badges">
                    <span className="plan-badge" style={{ background: accent }}>
                      <MembershipPlanIcon icon={snap.icon || m.icon || "crown"} style={{ fontSize: 14 }} />
                      {snap.badgeText || "VIP"}
                    </span>
                    <span className="plan-type-chip">{getPlanTypeLabel(snap.planType, translations)}</span>
                    <span className={`history-status-pill status-${String(m.status || "").toLowerCase()}`}>
                      {translations[String(m.status || "active").toLowerCase().replace(/_/g, "")] ||
                        String(m.status || "").replace(/_/g, " ").toUpperCase()}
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
                    <h3>{snap.planname || translations.membership}</h3>
                    {snap.tagline && <p className="detail-modal-tagline">{snap.tagline}</p>}
                  </div>
                  <div className="detail-modal-price-box">
                    <span className="price">{isPaidPlan ? formatAmt(snap.price || 0, m) : translations.free}</span>
                    {isPaidPlan && <span className="cycle">/ {formatCycleLabel(snap.billingCycle, translations)}</span>}
                    {Number(snap.signupFee || 0) > 0 && (
                      <div className="detail-signup-note">
                        + {formatAmt(snap.signupFee, m)} {translations.signupfee}
                      </div>
                    )}
                  </div>
                </div>

                {/* Modal Tabs */}
                <div className="history-modal-tabs">
                  {DETAIL_TABS.map((t) => {
                    const countSuffix =
                      t.key === "redemptions" ? ` (${redemptionRows.length})` : "";
                    return (
                      <button
                        key={t.key}
                        type="button"
                        className={`history-modal-tab ${detailTab === t.key ? "is-active" : ""}`}
                        onClick={() => setDetailTab(t.key)}
                      >
                        {translations[t.labelKey]}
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
                          <div className="qr-title-row">
                            <strong>{translations.memberpassqr}</strong>
                            {renderMemberCodeBadge(m.memberCode)}
                          </div>
                          <p>{translations.presentcodeat} {m.businessname || translations.therestaurant} {translations.countertoverifyperks}</p>
                        </div>
                      </div>
                    )}

                    <div className="history-details-grid">
                      <div className="history-detail-cell">
                        <span className="detail-k">{translations.businessname}</span>
                        <span className="detail-v">{m.businessname || "-"}</span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">{translations.startdate}</span>
                        <span className="detail-v">
                          {m.startDateTimeFormatted || formatDateValue(m.startDate, true, m.dateTimeSettings)}
                        </span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">{translations.validuntil}</span>
                        <span className="detail-v">
                          {m.endDate
                            ? m.endDateTimeFormatted || formatDateValue(m.endDate, true, m.dateTimeSettings)
                            : translations.lifetimevalidity}
                        </span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">{translations.totalsaved}</span>
                        <span className="detail-v highlight-green">
                          {formatAmt(m.totalSavedAmount || 0, m)}
                        </span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">{translations.ordersplaced}</span>
                        <span className="detail-v">{m.memberOrdersCount || 0}</span>
                      </div>
                      <div className="history-detail-cell">
                        <span className="detail-k">{translations.totalpaid}</span>
                        <span className="detail-v highlight-green">
                          {formatAmt(totalPaid, m)}
                        </span>
                      </div>
                      {m.pausedAt && (
                        <div className="history-detail-cell">
                          <span className="detail-k">{translations.pausedat}</span>
                          <span className="detail-v">
                            {m.pausedAtDateTimeFormatted || formatDateValue(m.pausedAt, true, m.dateTimeSettings)}
                          </span>
                        </div>
                      )}
                      {m.cancelledAt && (
                        <div className="history-detail-cell">
                          <span className="detail-k">{translations.cancelledat}</span>
                          <span className="detail-v">
                            {m.cancelledAtDateTimeFormatted || formatDateValue(m.cancelledAt, true, m.dateTimeSettings)}
                            {m.cancelReason ? ` (${m.cancelReason})` : ""}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="history-sub-section">
                      <h4>{translations.membershipplandetails}</h4>
                      <div className="history-details-grid">
                        <div className="history-detail-cell">
                          <span className="detail-k">{translations.duration}</span>
                          <span className="detail-v">
                            {Number(snap.durationDays || 0) > 0 ? `${snap.durationDays} ${translations.days}` : translations.unlimitedlifetime}
                          </span>
                        </div>
                        {isPaidPlan ? (
                          <div className="history-detail-cell">
                            <span className="detail-k">{translations.onetimesignupfee}</span>
                            <span className="detail-v">
                              {Number(snap.signupFee || 0) > 0 ? formatAmt(snap.signupFee, m) : "-"}
                            </span>
                          </div>
                        ) : (
                          <div className="history-detail-cell">
                            <span className="detail-k">{translations.lookbackwindow}</span>
                            <span className="detail-v">
                              {Number(snap.lookbackDays || 0) > 0 ? `${snap.lookbackDays} ${translations.days}` : translations.lifetime}
                            </span>
                          </div>
                        )}
                        <div className="history-detail-cell">
                          <span className="detail-k">{translations.orderdiscount}</span>
                          <span className="detail-v highlight-green">{discountDisplay}</span>
                        </div>
                        {benefits.discountType !== "fixed" && (
                          <div className="history-detail-cell">
                            <span className="detail-k">{translations.maxdiscount}</span>
                            <span className="detail-v">
                              {Number(benefits.maxDiscountAmount || 0) > 0
                                ? formatAmt(benefits.maxDiscountAmount, m)
                                : translations.unlimited}
                            </span>
                          </div>
                        )}
                        <div className="history-detail-cell">
                          <span className="detail-k">{translations.minorderamountlabel}</span>
                          <span className="detail-v">
                            {Number(benefits.minOrderAmount || 0) > 0
                              ? formatAmt(benefits.minOrderAmount, m)
                              : "-"}
                          </span>
                        </div>
                        <div className="history-detail-cell">
                          <span className="detail-k">{translations.monthlydiscountlimit}</span>
                          <span className="detail-v">
                            {Number(benefits.monthlyDiscountLimit || 0) > 0
                              ? formatAmt(benefits.monthlyDiscountLimit, m)
                              : translations.unlimited}
                          </span>
                        </div>
                        <div className="history-detail-cell">
                          <span className="detail-k">{translations.freedeliverybenefit}</span>
                          <span className="detail-v">
                            {benefits.freeDelivery
                              ? Number(benefits.freeDeliveryMinOrder || 0) > 0
                                ? `${translations.yes} (${translations.minprefix} ${formatAmt(benefits.freeDeliveryMinOrder, m)})`
                                : translations.yes
                              : translations.no}
                          </span>
                        </div>
                        <div className="history-detail-cell">
                          <span className="detail-k">{translations.priorityreservation}</span>
                          <span className="detail-v">{benefits.priorityReservation ? translations.yes : translations.no}</span>
                        </div>
                        <div className="history-detail-cell">
                          <span className="detail-k">{translations.promocouponslabel}</span>
                          <span className="detail-v">{allowStacking ? translations.allowed : translations.notallowed}</span>
                        </div>
                      </div>
                    </div>

                    <div className="history-sub-section">
                      <h4>
                        {translations.eligiblebranches}
                        {snap.planLevel === "branch" && eligibleBranchesList.length > 0 && eligibleBranchesList[0] !== "-"
                          ? ` (${eligibleBranchesList.length})`
                          : ""}
                      </h4>
                      <div className="plan-ordertype-chips">
                        {eligibleBranchesList.map((branchLabel, idx) => (
                          <span key={`${branchLabel}_${idx}`} className="plan-ordertype-chip">
                            {branchLabel}
                          </span>
                        ))}
                      </div>
                    </div>

                    {orderTypes.length > 0 && (
                      <div className="history-sub-section">
                        <h4>{translations.validordertypes}</h4>
                        <div className="plan-ordertype-chips">
                          {orderTypes.map((ot) => (
                            <span key={ot} className="plan-ordertype-chip">
                              {ot}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {allowances.length > 0 && (
                      <div className="history-sub-section">
                        <h4>{translations.freeitemallowances} ({allowances.length})</h4>
                        <div className="detail-allowance-pills">
                          {allowances.map((a, idx) => (
                            <span key={`${a.itemid}_${idx}`} className="detail-allowance-pill">
                              {a.itemname || `${translations.item} #${a.itemid}`} ·{" "}
                              {`${Number(a.usedQty ?? 0)}/${Number(a.maxQtyPerPeriod || 1)} (${formatAllowancePeriod(a.period, translations)})`}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {birthdayPerk && (
                      <div className="history-sub-section">
                        <h4>{translations.birthdayperk}</h4>
                        <div className="detail-birthday-box">
                          <CakeOutlinedIcon className="birthday-icon" />
                          <span>{birthdayPerk}</span>
                        </div>
                      </div>
                    )}

                    {snap.termsAndConditions && (
                      <div className="history-sub-section">
                        <h4>{translations.termsandconditions}</h4>
                        <div className="plan-terms-box">
                          <p>{snap.termsAndConditions}</p>
                        </div>
                      </div>
                    )}
                  </>
                )}

                {detailTab === "redemptions" && (
                  <div className="history-sub-section" style={{ borderTop: "none", paddingTop: 0 }}>
                    {redemptionRows.length === 0 ? (
                      <div className="history-modal-empty-state">
                        <div className="empty-icon-wrap">
                          <ReceiptLongOutlinedIcon className="empty-icon" />
                        </div>
                        <h4 className="empty-title">{translations.noorderredemptionsyet}</h4>
                        <p className="empty-subtitle">
                          {translations.savingsappearhere}
                        </p>
                      </div>
                    ) : (
                      <div className="history-table-scroll">
                        <table className="payment-history-table">
                          <thead>
                            <tr>
                              <th>{translations.orderno}</th>
                              <th>{translations.branch}</th>
                              <th>{translations.date}</th>
                              <th>{translations.channel}</th>
                              <th>{translations.ordertotal}</th>
                              <th>{translations.saved}</th>
                              <th>{translations.status}</th>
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
                                  ? branchMap[Number(log.branchid)] || `${translations.branch} #${log.branchid}`
                                  : "-";
                              return (
                                <tr key={`${log.orderId || log.redeemedAt || idx}`}>
                                  <td className="cell-strong">
                                    {log.orderno != null ? `#${log.orderno}` : log.orderId || "-"}
                                  </td>
                                  <td>{logBranch}</td>
                                  <td>
                                    {log.redeemedAtDateTimeFormatted ||
                                      formatDateValue(log.redeemedAt, true, m.dateTimeSettings)}
                                  </td>
                                  <td>{formatChannelLabel(log.channel, translations)}</td>
                                  <td>{formatAmt(log.ordertotal || 0, m)}</td>
                                  <td className="cell-strong">{formatAmt(savedTotal, m)}</td>
                                  <td>
                                    <span className={`pay-status-badge status-${String(log.status || "redeemed").toLowerCase()}`}>
                                      {translations[String(log.status || "redeemed").toLowerCase()] || log.status || translations.redeemed}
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
                    {translations.close}
                  </button>
                  {paymentRows.length > 0 && (
                    <button
                      type="button"
                      className="detail-invoice-btn"
                      onClick={async () => {
                        try {
                          await downloadMembershipReceiptPdf({
                            membership: m,
                            paymentRow: paymentRows[0],
                            businessName: business?.businessname,
                            businessLogoUrl: business?.imageUrl || m.businessImageUrl || "",
                            formatAmt,
                            translations,
                          });
                        } catch {
                          showSnackbar(translations.unabletogenerateinvoicepdf, "error");
                        }
                      }}
                    >
                      <DownloadIcon style={{ fontSize: 18 }} />
                      <span>{translations.generatepdfinvoice}</span>
                    </button>
                  )}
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
