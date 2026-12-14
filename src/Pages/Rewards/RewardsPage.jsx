import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import StarsIcon from "@mui/icons-material/Stars";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import ScheduleOutlinedIcon from "@mui/icons-material/ScheduleOutlined";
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
  fetchWebsiteRewardProgramAndBalance,
  fetchWebsiteRewardHistory,
} from "../../utils/rewardService.js";
import "../../Scss/Pages/Rewards/rewardspage.scss";

const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

const LEDGER_FILTER_TYPES = ["all", "earn", "bonus", "redeem", "release", "expire", "clawback", "manual_adjust"];
const ROW_LIMIT_OPTIONS = [10, 15, 25, 50].map((n) => ({ value: n, label: String(n) }));

const EARN_ROUNDING_KEYS = {
  floor: "loyaltyroundingfloor",
  round: "loyaltyroundingnearest",
  ceil: "loyaltyroundingceil",
};

const EARN_BASIS_KEYS = {
  subtotal_after_discount: "loyaltybasissubtotalafter",
  subtotal: "loyaltybasissubtotal",
  grand_total: "loyaltybasisgrandtotal",
};

const EXPIRY_MODE_KEYS = {
  per_earn_batch: "loyaltyexpiryperearn",
  inactivity: "loyaltyexpiryinactivity",
};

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
  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);

  const subdomain = getWebsiteSubdomain();
  const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : null;
  const branchId = selectedBranch?._id || selectedBranch?.branchid || null;

  const [loading, setLoading] = useState(true);
  const [ledgerLoading, setLedgerLoading] = useState(Boolean(customerId));
  const [programData, setProgramData] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [pagination, setPagination] = useState({ totalRecords: 0, currentPage: 1, totalPages: 1 });
  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(15);

  useEffect(() => {
    const syncBranch = (nextBranch) => {
      const resolved = nextBranch || getActiveBranch();
      if (!resolved) return;
      setLoading(true);
      setLedgerLoading(Boolean(customerId));
      setPage(1);
      setSelectedBranch(resolved);
    };
    const handleBranchChange = (e) => syncBranch(e?.detail);
    const handleBranchesLoaded = (e) => syncBranch(e?.detail?.branch);

    window.addEventListener("branchChange", handleBranchChange);
    window.addEventListener("branchesLoaded", handleBranchesLoaded);
    return () => {
      window.removeEventListener("branchChange", handleBranchChange);
      window.removeEventListener("branchesLoaded", handleBranchesLoaded);
    };
  }, [customerId]);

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
    fetchWebsiteRewardProgramAndBalance({ subdomain, branchId, customerId })
      .then((progRes) => {
        if (!cancelled) setProgramData(progRes);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subdomain, branchId, customerId]);

  useEffect(() => {
    let cancelled = false;
    if (!customerId) {
      return () => {
        cancelled = true;
      };
    }
    fetchWebsiteRewardHistory({
      subdomain,
      branchId,
      customerId,
      type: typeFilter,
      page,
      limit: rowsPerPage,
    })
      .then((histRes) => {
        if (cancelled) return;
        setLedger(histRes?.ledger || []);
        setPagination(histRes?.pagination || { totalRecords: 0, currentPage: 1, totalPages: 1 });
      })
      .finally(() => {
        if (!cancelled) setLedgerLoading(false);
      });
    return () => {
      cancelled = true;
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
                <h1 className="hero-balance-val">
                  {availablePoints} {translations.loyaltypointsabbr}
                </h1>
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

            <div className="rewards-grid-2">
              {/* 1. Earn Rules */}
              <div className="rewards-card">
                <h3>
                  <InfoOutlinedIcon fontSize="small" className="rule-icon-emerald" />
                  <span>{translations.loyaltyearnrules}</span>
                </h3>
                <div className="rule-row">
                  <span>{translations.loyaltypointsperunit}</span>
                  <strong>
                    {program.pointsPerCurrencyUnit} {translations.loyaltypointsabbr} /{" "}
                    {formatPriceFromBranch(program.currencyUnitAmount || 1, selectedBranch)}
                  </strong>
                </div>
                {program.earnRounding && EARN_ROUNDING_KEYS[program.earnRounding] && (
                  <div className="rule-row">
                    <span>{translations.loyaltyearnrounding}</span>
                    <strong>{translations[EARN_ROUNDING_KEYS[program.earnRounding]]}</strong>
                  </div>
                )}
                {program.earnBasis && EARN_BASIS_KEYS[program.earnBasis] && (
                  <div className="rule-row">
                    <span>{translations.loyaltyearnbasis}</span>
                    <strong>{translations[EARN_BASIS_KEYS[program.earnBasis]]}</strong>
                  </div>
                )}
                <div className="rule-row">
                  <span>{translations.loyaltyminspendtoearn}</span>
                  <strong>
                    {Number(program.minOrderAmountToEarn || 0) > 0
                      ? formatPriceFromBranch(program.minOrderAmountToEarn, selectedBranch)
                      : translations.none}
                  </strong>
                </div>
              </div>

              {/* 2. Milestone & Bonus Points */}
              {(Number(program.signupBonusPoints || 0) > 0 ||
                Number(program.firstOrderBonusPoints || 0) > 0 ||
                Number(program.birthdayBonusPoints || 0) > 0 ||
                (Number(program.visitMilestoneEveryNOrders || 0) > 0 &&
                  Number(program.visitMilestoneBonusPoints || 0) > 0)) && (
                <div className="rewards-card">
                  <h3>
                    <AutoAwesomeOutlinedIcon fontSize="small" className="rule-icon-purple" />
                    <span>{translations.loyaltybonusrules}</span>
                  </h3>
                  {Number(program.signupBonusPoints || 0) > 0 && (
                    <div className="rule-row">
                      <span>{translations.loyaltysignupbonus}</span>
                      <strong>+{program.signupBonusPoints} {translations.loyaltypointsabbr}</strong>
                    </div>
                  )}
                  {Number(program.firstOrderBonusPoints || 0) > 0 && (
                    <div className="rule-row">
                      <span>{translations.loyaltyfirstorderbonus}</span>
                      <strong>+{program.firstOrderBonusPoints} {translations.loyaltypointsabbr}</strong>
                    </div>
                  )}
                  {Number(program.birthdayBonusPoints || 0) > 0 && (
                    <div className="rule-row">
                      <span>{translations.loyaltybirthdaybonus}</span>
                      <strong>+{program.birthdayBonusPoints} {translations.loyaltypointsabbr}</strong>
                    </div>
                  )}
                  {Number(program.visitMilestoneEveryNOrders || 0) > 0 &&
                    Number(program.visitMilestoneBonusPoints || 0) > 0 && (
                      <div className="rule-row">
                        <span>{translations.loyaltymilestonebonuspoints}</span>
                        <strong>
                          +{program.visitMilestoneBonusPoints} {translations.loyaltypointsabbr} (
                          {(translations.loyaltyeveryorders || "").replace(
                            "{{count}}",
                            String(program.visitMilestoneEveryNOrders)
                          )}
                          )
                        </strong>
                      </div>
                    )}
                </div>
              )}

              {/* 3. Redemption & Stacking Rules */}
              <div className="rewards-card">
                <h3>
                  <CardGiftcardIcon fontSize="small" className="rule-icon-amber" />
                  <span>{translations.loyaltyredemptionrules}</span>
                </h3>
                <div className="rule-row">
                  <span>{translations.loyaltypointsperdiscountunit}</span>
                  <strong>
                    {program.pointsPerDiscountUnit} {translations.loyaltypointsabbr} ={" "}
                    {formatPriceFromBranch(program.discountValuePerUnit || 0, selectedBranch)}
                  </strong>
                </div>
                <div className="rule-row">
                  <span>{translations.loyaltyminpointstoredeem}</span>
                  <strong>
                    {Number(program.minPointsToRedeem || 0) > 0
                      ? `${program.minPointsToRedeem} ${translations.loyaltypointsabbr}`
                      : translations.none}
                  </strong>
                </div>
                <div className="rule-row">
                  <span>{translations.loyaltymaxpointsperorder}</span>
                  <strong>
                    {Number(program.maxPointsPerOrder || 0) > 0
                      ? `${program.maxPointsPerOrder} ${translations.loyaltypointsabbr}`
                      : translations.unlimited}
                  </strong>
                </div>
                {Number(program.maxDiscountPercentOfSubtotal ?? 50) > 0 && (
                  <div className="rule-row">
                    <span>{translations.loyaltymaxdiscountpercent}</span>
                    <strong>{Number(program.maxDiscountPercentOfSubtotal ?? 50)}%</strong>
                  </div>
                )}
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

              {/* 4. Points Expiry */}
              <div className="rewards-card">
                <h3>
                  <ScheduleOutlinedIcon fontSize="small" className="rule-icon-blue" />
                  <span>{translations.loyaltypointsexpiry}</span>
                </h3>
                {program.expiryEnabled ? (
                  <>
                    {program.expiryMode && EXPIRY_MODE_KEYS[program.expiryMode] && (
                      <div className="rule-row">
                        <span>{translations.loyaltyexpirymode}</span>
                        <strong>{translations[EXPIRY_MODE_KEYS[program.expiryMode]]}</strong>
                      </div>
                    )}
                    <div className="rule-row">
                      <span>{translations.loyaltyexpirydays}</span>
                      <strong>{program.expiryDaysFromEarnOrActivity} {translations.days}</strong>
                    </div>
                  </>
                ) : (
                  <div className="rule-row">
                    <span>{translations.loyaltypointsexpiry}</span>
                    <strong>{translations.loyaltynoexpiry}</strong>
                  </div>
                )}
              </div>
            </div>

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
                          return (
                            <tr key={row._id || row.ledgerId}>
                              <td>{row.createdAtFormatted || row.createdAt}</td>
                              <td>
                                <span className="type-pill">{getTypeLabel(row.type)}</span>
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
                      return (
                        <div key={row._id || row.ledgerId} className="ledger-mobile-item">
                          <div className="ledger-mobile-top">
                            <span className="type-pill">{getTypeLabel(row.type)}</span>
                            <span className={d >= 0 ? "delta-pos" : "delta-neg"}>
                              {d > 0 ? `+${d}` : d} {translations.loyaltypointsabbr}
                            </span>
                          </div>
                          <div className="ledger-mobile-reason">
                            {row.rewardTitle || row.reason || "-"}
                          </div>
                          <div className="ledger-mobile-meta">
                            <span>{row.createdAtFormatted || row.createdAt}</span>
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
          </>
        )}
      </div>
    </div>
  );
};

export default RewardsPage;
