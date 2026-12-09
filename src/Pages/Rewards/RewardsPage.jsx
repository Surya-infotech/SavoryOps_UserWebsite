import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import StarsIcon from "@mui/icons-material/Stars";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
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

const RewardsPage = () => {
  const { translations = {}, isRtl } = useLanguage();
  const { business } = useWebsiteStatus();
  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);

  const [loading, setLoading] = useState(true);
  const [programData, setProgramData] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [pagination, setPagination] = useState({ totalRecords: 0, currentPage: 1, totalPages: 1 });
  const [typeFilter, setTypeFilter] = useState("all");
  const [page, setPage] = useState(1);

  const subdomain = getWebsiteSubdomain();
  const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : null;
  const branchId = selectedBranch?._id || selectedBranch?.branchid || null;

  useEffect(() => {
    const syncBranch = (nextBranch) => {
      const resolved = nextBranch || getActiveBranch();
      if (!resolved) return;
      setLoading(true);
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
  }, []);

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
    Promise.all([
      fetchWebsiteRewardProgramAndBalance({ subdomain, branchId, customerId }),
      customerId
        ? fetchWebsiteRewardHistory({ subdomain, branchId, customerId, type: typeFilter, page, limit: 15 })
        : Promise.resolve({ ledger: [], pagination: { totalRecords: 0, currentPage: 1, totalPages: 1 } }),
    ])
      .then(([progRes, histRes]) => {
        if (cancelled) return;
        setProgramData(progRes);
        setLedger(histRes?.ledger || []);
        setPagination(histRes?.pagination || { totalRecords: 0, currentPage: 1, totalPages: 1 });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subdomain, branchId, customerId, typeFilter, page]);

  const availablePoints = Number(programData?.availablePoints || 0);
  const account = programData?.account || null;
  const program = programData?.program || null;
  const catalog = useMemo(() => programData?.catalog || [], [programData]);

  const nextReward = useMemo(() => {
    if (!catalog.length) return null;
    const sorted = [...catalog].sort((a, b) => Number(a.pointsCost || 0) - Number(b.pointsCost || 0));
    return sorted.find((r) => Number(r.pointsCost || 0) > availablePoints) || sorted[0];
  }, [catalog, availablePoints]);

  const progressPct = useMemo(() => {
    if (!nextReward || !Number(nextReward.pointsCost)) return 100;
    return Math.min(100, Math.round((availablePoints / Number(nextReward.pointsCost)) * 100));
  }, [nextReward, availablePoints]);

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
          <LoadingSpinner type="spinner" showBreadcrumb={false} />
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
              <div>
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
                {programData?.hasMultipleCurrencies && translations.switchbranchhint ? (
                  <p className="hero-branch-switch-hint">{translations.switchbranchhint}</p>
                ) : null}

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

              {nextReward && (
                <div className="hero-progress-box">
                  <div className="progress-head">
                    <span>{nextReward.title}</span>
                    <span>
                      {availablePoints} / {nextReward.pointsCost} {translations.loyaltypointsabbr}
                    </span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${progressPct}%` }} />
                  </div>
                  <p className="progress-caption">
                    {availablePoints >= Number(nextReward.pointsCost || 0)
                      ? translations.loyaltyrewardunlocked
                      : `${Math.max(0, Number(nextReward.pointsCost || 0) - availablePoints)} ${translations.loyaltypointsabbr} ${translations.loyaltyneededtounlock}`}
                  </p>
                </div>
              )}
            </div>

            <div className="rewards-grid-2">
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
                {Number(program.minOrderAmountToEarn || 0) > 0 && (
                  <div className="rule-row">
                    <span>{translations.loyaltyminspendtoearn}</span>
                    <strong>{formatPriceFromBranch(program.minOrderAmountToEarn, selectedBranch)}</strong>
                  </div>
                )}
                {Number(program.firstOrderBonusPoints || 0) > 0 && (
                  <div className="rule-row">
                    <span>{translations.loyaltyfirstorderbonus}</span>
                    <strong>+{program.firstOrderBonusPoints} {translations.loyaltypointsabbr}</strong>
                  </div>
                )}
                {Number(program.signupBonusPoints || 0) > 0 && (
                  <div className="rule-row">
                    <span>{translations.loyaltysignupbonus}</span>
                    <strong>+{program.signupBonusPoints} {translations.loyaltypointsabbr}</strong>
                  </div>
                )}
              </div>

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
                {Number(program.minPointsToRedeem || 0) > 0 && (
                  <div className="rule-row">
                    <span>{translations.loyaltyminpointstoredeem}</span>
                    <strong>{program.minPointsToRedeem} {translations.loyaltypointsabbr}</strong>
                  </div>
                )}
                {program.expiryEnabled && (
                  <div className="rule-row">
                    <span>{translations.loyaltyexpirydays}</span>
                    <strong>{program.expiryDaysFromEarnOrActivity} {translations.days}</strong>
                  </div>
                )}
              </div>
            </div>

            {catalog.length > 0 && (
              <div className="rewards-card rewards-catalog-card">
                <h3>
                  <CardGiftcardIcon fontSize="small" className="rule-icon-amber" />
                  <span>{translations.loyaltyrewardcatalog}</span>
                </h3>
                <div className="catalog-grid is-flush">
                  {catalog.map((r) => (
                    <div
                      key={r.rewardId}
                      className={`catalog-item-card ${r.canRedeem ? "unlocked" : ""}`}
                    >
                      <div className="catalog-item-title">{r.title}</div>
                      {r.description ? <div className="catalog-item-desc">{r.description}</div> : null}
                      <div className="catalog-item-pts">
                        {r.pointsCost} {translations.loyaltypointsabbr}
                      </div>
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
                      onClick={() => {
                        setTypeFilter(tp);
                        setPage(1);
                      }}
                    >
                      {tp === "all" ? translations.all : getTypeLabel(tp)}
                    </button>
                  ))}
                </div>
              </div>

              {!customerId ? (
                <p className="rewards-muted-msg">{translations.loyaltysignintoredeem}</p>
              ) : ledger.length === 0 ? (
                <p className="rewards-empty-ledger-msg">
                  {translations.norecordsfound}
                </p>
              ) : (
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

                  {pagination.totalPages > 1 && (
                    <div className="ledger-pagination">
                      <span>
                        {page} / {pagination.totalPages}
                      </span>
                      <div className="pg-btns">
                        <button
                          type="button"
                          disabled={page <= 1}
                          onClick={() => setPage((p) => Math.max(1, p - 1))}
                        >
                          {translations.previous}
                        </button>
                        <button
                          type="button"
                          disabled={page >= pagination.totalPages}
                          onClick={() => setPage((p) => Math.min(pagination.totalPages, p + 1))}
                        >
                          {translations.next}
                        </button>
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
