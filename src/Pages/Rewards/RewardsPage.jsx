import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StarsIcon from "@mui/icons-material/Stars";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import PersonAddAltOutlinedIcon from "@mui/icons-material/PersonAddAltOutlined";
import ShoppingBagOutlinedIcon from "@mui/icons-material/ShoppingBagOutlined";
import CakeOutlinedIcon from "@mui/icons-material/CakeOutlined";
import EmojiEventsOutlinedIcon from "@mui/icons-material/EmojiEventsOutlined";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import Skeleton from "@mui/material/Skeleton";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import Dropdown from "../../Components/Dropdown/Dropdown.jsx";
import LoadingSpinner from "../Custom/LoadingSpinner.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { getActiveBranch, formatPriceFromBranch } from "../../utils/formatCurrency.js";
import {
  formatMembershipDateValue,
  getStoredCustomerDateTimeSettings,
  subscribeCustomerDateTimeSettings,
} from "../../utils/membershipService.js";
import {
  clearRewardSessionState,
  fetchWebsiteRewardProgramAndBalance,
  fetchWebsiteRewardHistory,
} from "../../utils/rewardService.js";
import { getSwrCache, setSwrCache } from "../../utils/swrCache.js";
import "../../Scss/Pages/Rewards/rewardspage.scss";

const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

const LEDGER_FILTER_TYPES = ["all", "earn", "bonus", "redeem", "release", "expire"];
const ROW_LIMIT_OPTIONS = [10, 15, 25, 50].map((n) => ({ value: n, label: String(n) }));

const buildPageNumbers = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);
  if (left > 2) pages.push("ellipsis-left");
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < totalPages - 1) pages.push("ellipsis-right");
  pages.push(totalPages);
  return pages;
};

const RewardsPage = () => {
  const { translations = {}, isRtl } = useLanguage();
  const { business } = useWebsiteStatus();
  const navigate = useNavigate();
  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);
  const [dateTimeSettings, setDateTimeSettings] = useState(getStoredCustomerDateTimeSettings);

  const subdomain = getWebsiteSubdomain();
  const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : null;
  const branchId = selectedBranch?._id || selectedBranch?.branchid || null;

  const programCacheKey = `rewardsProgram:${subdomain || ""}:${branchId || ""}:${customerId || ""}`;
  const cachedProgram = getSwrCache(programCacheKey);

  const [loading, setLoading] = useState(!cachedProgram);
  const [ledgerLoading, setLedgerLoading] = useState(false);
  const [programData, setProgramData] = useState(cachedProgram || null);
  const [ledger, setLedger] = useState([]);
  const [pagination, setPagination] = useState({ totalRecords: 0, currentPage: 1, totalPages: 1 });
  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(15);

  useEffect(() => {
    const syncBranch = (nextBranch) => {
      const resolved = nextBranch || getActiveBranch();
      if (!resolved) return;
      const nextId = resolved?._id || resolved?.branchid;
      if (String(nextId || "") !== String(branchId || "")) {
        setPage(1);
      }
      setSelectedBranch(resolved);
    };
    const handleBranchChange = (e) => syncBranch(e?.detail);
    const handleBranchesLoaded = (e) => syncBranch(e?.detail?.branch);

    window.addEventListener("branchChange", handleBranchChange);
    window.addEventListener("branchesLoaded", handleBranchesLoaded);
    const unsubscribeDateTime = subscribeCustomerDateTimeSettings(setDateTimeSettings);
    return () => {
      window.removeEventListener("branchChange", handleBranchChange);
      window.removeEventListener("branchesLoaded", handleBranchesLoaded);
      unsubscribeDateTime();
    };
  }, [branchId]);

  useEffect(() => {
    const titleBase = translations.loyaltyrewards;
    if (titleBase) {
      document.title = business?.businessname
        ? `${titleBase} | ${business.businessname}`
        : titleBase;
    }
  }, [translations.loyaltyrewards, business?.businessname]);

  useEffect(() => {
    let cancelled = false;
    const loadProgram = async () => {
      const cached = getSwrCache(programCacheKey);
      if (cached) {
        if (!cancelled) {
          setProgramData(cached);
          setLoading(false);
        }
      } else if (!cancelled) {
        setLoading(true);
      }
      try {
        const progRes = await fetchWebsiteRewardProgramAndBalance({ subdomain, branchId, customerId });
        if (cancelled) return;
        setSwrCache(programCacheKey, progRes);
        setProgramData(progRes);
        const isProgramActive = Boolean(
          progRes?.enabled && progRes?.eligible && progRes?.program
        );
        if (typeof window !== "undefined") {
          window.dispatchEvent(
            new CustomEvent("rewardsProgramStatusChange", {
              detail: { enabled: isProgramActive },
            })
          );
        }
        if (!isProgramActive) {
          clearRewardSessionState();
          navigate("/", { replace: true });
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const timer = setTimeout(loadProgram, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [programCacheKey, subdomain, branchId, customerId, navigate]);

  useEffect(() => {
    let cancelled = false;
    if (!customerId) {
      return () => {
        cancelled = true;
      };
    }
    const ledgerKey = `rewardsLedger:${subdomain || ""}:${branchId || ""}:${customerId}:${typeFilter}:${page}:${rowsPerPage}`;
    const loadLedger = async () => {
      const cachedLedger = getSwrCache(ledgerKey);
      if (cachedLedger) {
        if (!cancelled) {
          setLedger(cachedLedger.ledger || []);
          setPagination(cachedLedger.pagination || { totalRecords: 0, currentPage: 1, totalPages: 1 });
          setLedgerLoading(false);
        }
      } else if (!cancelled) {
        setLedgerLoading(true);
      }
      try {
        const histRes = await fetchWebsiteRewardHistory({
          subdomain,
          branchId,
          customerId,
          type: typeFilter,
          page,
          limit: rowsPerPage,
        });
        if (cancelled) return;
        const nextLedger = histRes?.ledger || [];
        const nextPagination = histRes?.pagination || { totalRecords: 0, currentPage: 1, totalPages: 1 };
        setSwrCache(ledgerKey, { ledger: nextLedger, pagination: nextPagination });
        setLedger(nextLedger);
        setPagination(nextPagination);
      } finally {
        if (!cancelled) setLedgerLoading(false);
      }
    };
    const timer = setTimeout(loadLedger, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [subdomain, branchId, customerId, typeFilter, page, rowsPerPage]);

  const handleTypeChange = (tp) => {
    if (tp === typeFilter && page === 1) return;
    if (customerId) setLedgerLoading(true);
    setTypeFilter(tp);
    setPage(1);
  };

  const handlePageChange = (nextPage) => {
    if (nextPage === page || nextPage < 1 || nextPage > totalPages) return;
    if (customerId) setLedgerLoading(true);
    setPage(nextPage);
  };

  const handleRowsPerPageChange = (val) => {
    const nextLimit = Number(val) || 15;
    if (nextLimit === rowsPerPage && page === 1) return;
    if (customerId) setLedgerLoading(true);
    setRowsPerPage(nextLimit);
    setPage(1);
  };

  const availablePoints = Number(programData?.availablePoints || 0);
  const account = programData?.account || null;
  const program = programData?.program || null;

  const totalRecords = Number(pagination?.totalRecords ?? ledger.length ?? 0);
  const totalPages = Math.max(
    1,
    Number(pagination?.totalPages ?? Math.ceil(totalRecords / rowsPerPage)) || 1
  );
  const startEntry = totalRecords === 0 ? 0 : (page - 1) * rowsPerPage + 1;
  const endEntry = totalRecords === 0 ? 0 : Math.min(page * rowsPerPage, totalRecords);
  const rangeSummary = (translations.showingentries || "")
    .replace("{{start}}", String(startEntry))
    .replace("{{end}}", String(endEntry))
    .replace("{{total}}", String(totalRecords));
  const pageItems = buildPageNumbers(page, totalPages);

  const getTypeLabel = (t) => translations[`loyaltytype_${t}`] || t;
  const getTypeToneClass = (t) => {
    const key = String(t || "").toLowerCase();
    if (key === "earn") return "is-earn";
    if (key.includes("bonus")) return "is-bonus";
    if (key === "redeem") return "is-redeem";
    if (key === "release") return "is-release";
    if (key === "expire") return "is-danger";
    return "is-neutral";
  };

  const pointsWorthValue =
    program && Number(program.pointsPerDiscountUnit || 0) > 0 && Number(program.discountValuePerUnit || 0) > 0
      ? (availablePoints / Number(program.pointsPerDiscountUnit)) * Number(program.discountValuePerUnit)
      : 0;

  const bonusPerks = program
    ? [
      Number(program.signupBonusPoints || 0) > 0 && {
        key: "signup",
        label: translations.loyaltysignupbonus,
        value: `+${program.signupBonusPoints} ${translations.loyaltypointsabbr}`,
        sub: null,
        tone: "emerald",
        Icon: PersonAddAltOutlinedIcon,
      },
      Number(program.firstOrderBonusPoints || 0) > 0 && {
        key: "firstOrder",
        label: translations.loyaltyfirstorderbonus,
        value: `+${program.firstOrderBonusPoints} ${translations.loyaltypointsabbr}`,
        sub: null,
        tone: "amber",
        Icon: ShoppingBagOutlinedIcon,
      },
      Number(program.birthdayBonusPoints || 0) > 0 && {
        key: "birthday",
        label: translations.loyaltybirthdaybonus,
        value: `+${program.birthdayBonusPoints} ${translations.loyaltypointsabbr}`,
        sub: null,
        tone: "purple",
        Icon: CakeOutlinedIcon,
      },
      Number(program.visitMilestoneEveryNOrders || 0) > 0 &&
      Number(program.visitMilestoneBonusPoints || 0) > 0 && {
        key: "milestone",
        label: translations.loyaltymilestonebonuspoints,
        value: `+${program.visitMilestoneBonusPoints} ${translations.loyaltypointsabbr}`,
        sub: (translations.loyaltyeveryorders || "").replace(
          "{{count}}",
          String(program.visitMilestoneEveryNOrders)
        ),
        tone: "blue",
        Icon: EmojiEventsOutlinedIcon,
      },
    ].filter(Boolean)
    : [];

  return (
    <div className={`rewards-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
      <Breadcrumbs
        items={[
          { label: translations.home, path: "/" },
          { label: translations.loyaltyrewards },
        ]}
      />

      <div className="rewards-container">
        {loading ? (
          <LoadingSpinner type="rewards" showBreadcrumb={false} />
        ) : !programData?.enabled || !program ? (
          <div className="rewards-empty-state">
            <div className="empty-icon-wrap">
              <StarsIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">{translations.loyaltyrewards}</h2>
            <p className="empty-subtitle">{translations.loyaltynotactive}</p>
            <Link to="/menu" className="empty-add-btn">
              <RestaurantMenuIcon fontSize="small" />
              <span>{translations.exploremenu}</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="rewards-hero-card">
              <div className="hero-primary-col">
                <div className="hero-badge-row">
                  <div className="hero-badge-pill">
                    <StarsIcon className="hero-badge-stars-icon" />
                    <span>{business?.businessname || translations.loyaltyrewards}</span>
                  </div>
                  {selectedBranch?.branchname ? (
                    <span className="hero-branch-pill">
                      {selectedBranch.branchname}
                      {programData?.hasMultipleCurrencies && selectedBranch?.currency
                        ? ` (${selectedBranch.currency})`
                        : ""}
                    </span>
                  ) : null}
                </div>
                <div className="hero-balance-row">
                  <h1 className="hero-balance-val">
                    {availablePoints} {translations.loyaltypointsabbr}
                  </h1>
                  {pointsWorthValue > 0 && (
                    <span className="hero-worth-pill">
                      {(translations.loyaltyapproxvalue || "").replace(
                        "{{value}}",
                        formatPriceFromBranch(pointsWorthValue, selectedBranch)
                      )}
                    </span>
                  )}
                </div>
                <p className="hero-balance-sub">{translations.loyaltyavailablebalance}</p>
              </div>

              <div className="hero-stats-row">
                <div className="hero-stat">
                  <span>{translations.loyaltylifetimeearned}</span>
                  <strong>{account?.lifetimeEarned || 0} {translations.loyaltypointsabbr}</strong>
                </div>
                <div className="hero-stat">
                  <span>{translations.loyaltylifetimeredeemed}</span>
                  <strong>{account?.lifetimeRedeemed || 0} {translations.loyaltypointsabbr}</strong>
                </div>
              </div>
            </div>

            <div className="rewards-dashboard-grid">
              <div className="rewards-main-col">
                {bonusPerks.length > 0 && (
                  <div className="rewards-card rewards-bonus-card">
                    <h3>
                      <AutoAwesomeOutlinedIcon fontSize="small" className="rule-icon-purple" />
                      <span>{translations.loyaltybonusrules}</span>
                    </h3>
                    <div className="bonus-perks-grid">
                      {bonusPerks.map(({ key, label, value, sub, tone, Icon }) => (
                        <div key={key} className={`bonus-perk-tile tone-${tone}`}>
                          <div className="bonus-perk-top">
                            <span className="bonus-perk-icon">
                              <Icon fontSize="small" />
                            </span>
                            <strong className="bonus-perk-pts">{value}</strong>
                          </div>
                          <div className="bonus-perk-label">{label}</div>
                          {sub && <div className="bonus-perk-sub">{sub}</div>}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rewards-card">
                  <div className="ledger-toolbar">
                    <h3 className="ledger-toolbar-title">
                      <ReceiptLongOutlinedIcon fontSize="small" className="rule-icon-emerald" />
                      <span>{translations.loyaltyledgerhistory}</span>
                    </h3>
                    <div className="filter-pills">
                      {LEDGER_FILTER_TYPES.map((tp) => (
                        <button
                          key={tp}
                          type="button"
                          className={typeFilter === tp ? "active" : ""}
                          disabled={ledgerLoading}
                          onClick={() => handleTypeChange(tp)}
                        >
                          {tp === "all" ? translations.all : getTypeLabel(tp)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {!customerId ? (
                    <p className="rewards-muted-msg">{translations.loyaltysignintoredeem}</p>
                  ) : ledgerLoading ? (
                    <>
                      <div className="ledger-table-wrap">
                        <table>
                          <thead>
                            <tr>
                              <th>{translations.datetime}</th>
                              <th>{translations.type}</th>
                              <th>{translations.loyaltypointsdelta}</th>
                              <th>{translations.loyaltybalanceafter}</th>
                              <th>{translations.loyaltyauditreason}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {Array.from({ length: Math.min(rowsPerPage, 6) }).map((_, idx) => (
                              <tr key={idx}>
                                <td><Skeleton animation="wave" variant="text" width={125} height={20} /></td>
                                <td><Skeleton animation="wave" variant="rounded" width={88} height={24} sx={{ borderRadius: "999px" }} /></td>
                                <td><Skeleton animation="wave" variant="text" width={48} height={20} /></td>
                                <td><Skeleton animation="wave" variant="text" width={48} height={20} /></td>
                                <td><Skeleton animation="wave" variant="text" width="80%" height={20} /></td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <div className="ledger-mobile-list">
                        {Array.from({ length: 4 }).map((_, idx) => (
                          <div key={idx} className="ledger-mobile-item">
                            <div className="ledger-mobile-top">
                              <Skeleton animation="wave" variant="rounded" width={88} height={24} sx={{ borderRadius: "999px" }} />
                              <Skeleton animation="wave" variant="text" width={64} height={20} />
                            </div>
                            <Skeleton animation="wave" variant="text" width="75%" height={18} />
                            <div className="ledger-mobile-meta">
                              <Skeleton animation="wave" variant="text" width={110} height={16} />
                              <Skeleton animation="wave" variant="text" width={72} height={16} />
                            </div>
                          </div>
                        ))}
                      </div>
                    </>
                  ) : ledger.length === 0 ? (
                    <p className="rewards-empty-ledger-msg">
                      {translations.norecordsfound}
                    </p>
                  ) : (
                    <>
                      <div className={`ledger-table-wrap ${rowsPerPage > 15 ? "is-scrollable" : ""}`}>
                        <table>
                          <thead>
                            <tr>
                              <th>{translations.datetime}</th>
                              <th>{translations.type}</th>
                              <th>{translations.loyaltypointsdelta}</th>
                              <th>{translations.loyaltybalanceafter}</th>
                              <th>{translations.loyaltyauditreason}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {ledger.map((row) => {
                              const d = Number(row.pointsDelta || 0);
                              const formattedDate = row.createdAt
                                ? (formatMembershipDateValue(row.createdAt, dateTimeSettings, true) || row.createdAtFormatted || "-")
                                : (row.createdAtFormatted || "-");
                              return (
                                <tr key={row._id || row.ledgerId}>
                                  <td>{formattedDate}</td>
                                  <td>
                                    <span className={`type-pill ${getTypeToneClass(row.type)}`}>
                                      {getTypeLabel(row.type)}
                                    </span>
                                  </td>
                                  <td className={d >= 0 ? "delta-pos" : "delta-neg"}>
                                    {d > 0 ? `+${d}` : d}
                                  </td>
                                  <td>{row.balanceAfter ?? 0}</td>
                                  <td>{row.rewardTitle || row.reason || "-"}</td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div className="ledger-mobile-list">
                        {ledger.map((row) => {
                          const d = Number(row.pointsDelta || 0);
                          const formattedDate = row.createdAt
                            ? (formatMembershipDateValue(row.createdAt, dateTimeSettings, true) || row.createdAtFormatted || "-")
                            : (row.createdAtFormatted || "-");
                          return (
                            <div key={row._id || row.ledgerId} className="ledger-mobile-item">
                              <div className="ledger-mobile-top">
                                <span className={`type-pill ${getTypeToneClass(row.type)}`}>
                                  {getTypeLabel(row.type)}
                                </span>
                                <span className={d >= 0 ? "delta-pos" : "delta-neg"}>
                                  {d > 0 ? `+${d}` : d} {translations.loyaltypointsabbr}
                                </span>
                              </div>
                              <div className="ledger-mobile-reason">
                                {row.rewardTitle || row.reason || "-"}
                              </div>
                              <div className="ledger-mobile-meta">
                                <span>{formattedDate}</span>
                                <span>
                                  {translations.loyaltybalanceafter}: <strong>{row.balanceAfter ?? 0}</strong>
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {totalRecords > 0 && (
                        <div className="ledger-pagination">
                          <span className="ledger-range-text">{rangeSummary}</span>

                          <div className="ledger-pagination-controls">
                            <div className="ledger-rows-control">
                              <span className="ledger-rows-label">{translations.rowsperpage}</span>
                              <Dropdown
                                className="ledger-rows-dropdown"
                                options={ROW_LIMIT_OPTIONS}
                                selectedValue={rowsPerPage}
                                onValueChange={handleRowsPerPageChange}
                                showSearch={false}
                                direction="up"
                              />
                            </div>

                            {totalPages > 1 && (
                              <div className="pg-btns">
                                <button
                                  type="button"
                                  className="pg-nav-btn"
                                  disabled={page <= 1 || ledgerLoading}
                                  onClick={() => handlePageChange(page - 1)}
                                >
                                  <ChevronLeftIcon fontSize="small" className="pg-nav-icon" />
                                  <span>{translations.previous}</span>
                                </button>

                                <div className="pg-numbers">
                                  {pageItems.map((item) =>
                                    typeof item === "string" ? (
                                      <span key={item} className="pg-ellipsis">
                                        ...
                                      </span>
                                    ) : (
                                      <button
                                        key={item}
                                        type="button"
                                        className={`pg-num-btn ${item === page ? "active" : ""}`}
                                        disabled={ledgerLoading}
                                        onClick={() => handlePageChange(item)}
                                      >
                                        {item}
                                      </button>
                                    )
                                  )}
                                </div>

                                <button
                                  type="button"
                                  className="pg-nav-btn"
                                  disabled={page >= totalPages || ledgerLoading}
                                  onClick={() => handlePageChange(page + 1)}
                                >
                                  <span>{translations.next}</span>
                                  <ChevronRightIcon fontSize="small" className="pg-nav-icon" />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>

              <aside className="rewards-sidebar-col">
                <div className="rewards-card rewards-rules-sidebar">
                  <h3>
                    <CardGiftcardIcon fontSize="small" className="rule-icon-amber" />
                    <span>{translations.loyaltyprogramrules}</span>
                  </h3>

                  <div className="rules-section">
                    <div className="rules-subhead">
                      <InfoOutlinedIcon fontSize="inherit" className="rule-icon-emerald" />
                      <span>{translations.loyaltyearnrules}</span>
                    </div>
                    <div className="rule-row">
                      <span>{translations.loyaltypointsperunit}</span>
                      <strong>
                        {program.pointsPerCurrencyUnit} {translations.loyaltypointsabbr} /{" "}
                        {formatPriceFromBranch(program.currencyUnitAmount || 1, selectedBranch)}
                      </strong>
                    </div>
                    {Number(program.minOrderAmountToEarn || 0) > 0 && (
                      <div className="rule-row">
                        <span>{translations.loyaltyminspendtoearn}</span>
                        <strong>{formatPriceFromBranch(program.minOrderAmountToEarn, selectedBranch)}</strong>
                      </div>
                    )}
                  </div>

                  <div className="rules-section">
                    <div className="rules-subhead">
                      <CardGiftcardIcon fontSize="inherit" className="rule-icon-amber" />
                      <span>{translations.loyaltyredemptionrules}</span>
                    </div>
                    <div className="rule-row">
                      <span>{translations.loyaltypointsperdiscountunit}</span>
                      <strong>
                        {program.pointsPerDiscountUnit} {translations.loyaltypointsabbr} ={" "}
                        {formatPriceFromBranch(program.discountValuePerUnit || 0, selectedBranch)}
                      </strong>
                    </div>
                    {Number(program.minPointsToRedeem || 0) > 0 && (
                      <div className="rule-row">
                        <span>{translations.loyaltyminpointstoredeem}</span>
                        <strong>{program.minPointsToRedeem} {translations.loyaltypointsabbr}</strong>
                      </div>
                    )}
                    {Number(program.maxPointsPerOrder || 0) > 0 && (
                      <div className="rule-row">
                        <span>{translations.loyaltymaxpointsperorder}</span>
                        <strong>{program.maxPointsPerOrder} {translations.loyaltypointsabbr}</strong>
                      </div>
                    )}
                    {Number(program.maxDiscountPercentOfSubtotal || 0) > 0 &&
                      Number(program.maxDiscountPercentOfSubtotal || 0) < 100 && (
                        <div className="rule-row">
                          <span>{translations.loyaltymaxdiscountpercent}</span>
                          <strong>{program.maxDiscountPercentOfSubtotal}%</strong>
                        </div>
                      )}
                    {program.expiryEnabled && (
                      <div className="rule-row">
                        <span>{translations.loyaltyexpirydays}</span>
                        <strong>{program.expiryDaysFromEarnOrActivity} {translations.days}</strong>
                      </div>
                    )}
                  </div>

                  <div className="rules-stacking-footer">
                    <div className="rule-row">
                      <span>{translations.loyaltyallowstackcoupon}</span>
                      <span
                        className={`rule-badge ${program.allowStackWithCoupon ? "is-allowed" : "is-blocked"}`}
                      >
                        {program.allowStackWithCoupon ? translations.allowed : translations.notallowed}
                      </span>
                    </div>
                    <div className="rule-row">
                      <span>{translations.loyaltyallowstackmembership}</span>
                      <span
                        className={`rule-badge ${program.allowStackWithMembership !== false ? "is-allowed" : "is-blocked"}`}
                      >
                        {program.allowStackWithMembership !== false
                          ? translations.allowed
                          : translations.notallowed}
                      </span>
                    </div>
                  </div>
                </div>
              </aside>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

export default RewardsPage;
