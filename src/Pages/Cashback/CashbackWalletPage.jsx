import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import LoadingSpinner from "../Custom/LoadingSpinner.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { getActiveBranch, formatPriceFromBranch } from "../../utils/formatCurrency.js";
import {
  fetchMyCashbackWallet,
  fetchWebsiteCashbackConfig,
} from "../../utils/cashbackService.js";
import { getSwrCache, setSwrCache } from "../../utils/swrCache.js";
import "../../Scss/Pages/Cashback/cashbackwalletpage.scss";

const CashbackWalletPage = () => {
  const { translations = {}, isRtl } = useLanguage();
  const { business } = useWebsiteStatus();

  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);

  const subdomain = getWebsiteSubdomain();
  const branchId = selectedBranch?._id || selectedBranch?.branchid || null;
  const businessId = business?.businessid || selectedBranch?.businessid || null;
  const tokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
  const [isLoggedIn, setIsLoggedIn] = useState(
    () => typeof localStorage !== "undefined" && Boolean(localStorage.getItem(tokenName))
  );

  const cacheKey = `cashback:${subdomain || ""}:${businessId || ""}:${branchId || ""}:${isLoggedIn ? "1" : "0"}`;
  const initialCached = getSwrCache(cacheKey);
  const [loading, setLoading] = useState(!initialCached);
  const [configData, setConfigData] = useState(initialCached?.configData || null);
  const [myData, setMyData] = useState(initialCached?.myData || null);
  const [selectedWalletAccountId, setSelectedWalletAccountId] = useState(null);

  const syncBranch = useCallback((nextBranch) => {
    const resolved = nextBranch || getActiveBranch();
    if (!resolved) return;
    setSelectedBranch(resolved);
  }, []);

  useEffect(() => {
    const handleBranchChange = (e) => syncBranch(e?.detail);
    const handleBranchesLoaded = (e) => syncBranch(e?.detail?.branch);

    window.addEventListener("branchChange", handleBranchChange);
    window.addEventListener("branchesLoaded", handleBranchesLoaded);
    const syncAuth = () => {
      setIsLoggedIn(typeof localStorage !== "undefined" && Boolean(localStorage.getItem(tokenName)));
    };
    window.addEventListener("customerAuthChange", syncAuth);
    window.addEventListener("storage", syncAuth);
    return () => {
      window.removeEventListener("branchChange", handleBranchChange);
      window.removeEventListener("branchesLoaded", handleBranchesLoaded);
      window.removeEventListener("customerAuthChange", syncAuth);
      window.removeEventListener("storage", syncAuth);
    };
  }, [syncBranch, tokenName]);

  useEffect(() => {
    let cancelled = false;
    const loadAll = async () => {
      const cached = getSwrCache(cacheKey);
      if (cached) {
        if (!cancelled) {
          setConfigData(cached.configData);
          setMyData(cached.myData);
          setLoading(false);
        }
      } else if (!cancelled) {
        setLoading(true);
      }
      try {
        const [cfg, my] = await Promise.all([
          fetchWebsiteCashbackConfig({ subdomain, businessId, branchId }),
          isLoggedIn ? fetchMyCashbackWallet({ subdomain, branchId }) : Promise.resolve(null),
        ]);
        if (!cancelled) {
          setSwrCache(cacheKey, { configData: cfg, myData: my });
          setConfigData(cfg);
          setMyData(my);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const timer = setTimeout(loadAll, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cacheKey, subdomain, businessId, branchId, isLoggedIn]);

  useEffect(() => {
    if (translations.cashback) {
      document.title = business?.businessname
        ? `${translations.cashback} | ${business.businessname}`
        : translations.cashback;
    }
  }, [translations.cashback, business?.businessname]);

  const fmt = (val) => formatPriceFromBranch(val || 0, selectedBranch || configData?.currencyDetails);

  const cashbackEnabled = Boolean(configData?.cashbackEnabled);
  const walletAccount = myData?.walletAccount || null;
  const walletAccounts = Array.isArray(myData?.walletAccounts) ? myData.walletAccounts : [];
  const selectedLedgerAccount =
    (selectedWalletAccountId != null
      ? walletAccounts.find((a) => Number(a.accountId) === Number(selectedWalletAccountId))
      : null) ||
    walletAccount ||
    walletAccounts[0] ||
    null;
  const walletLedger = Array.isArray(selectedLedgerAccount?.recentLedger)
    ? selectedLedgerAccount.recentLedger
    : (Array.isArray(myData?.walletLedger) ? myData.walletLedger : []);
  const activeRules = Array.isArray(configData?.activeCashbackRules) ? configData.activeCashbackRules : [];

  return (
    <div className={`cashback-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
      <Breadcrumbs
        items={[
          { label: translations.home, path: "/" },
          { label: translations.cashback },
        ]}
      />

      <div className="cashback-container">
        {loading ? (
          <LoadingSpinner type="cashback" showBreadcrumb={false} />
        ) : !cashbackEnabled ? (
          <div className="cashback-empty-state">
            <div className="empty-icon-wrap">
              <AccountBalanceWalletOutlinedIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">{translations.cashback}</h2>
            <Link to="/menu" className="empty-add-btn">
              <RestaurantMenuIcon fontSize="small" />
              <span>{translations.exploremenu}</span>
            </Link>
          </div>
        ) : (
          <div className="cb-sections-stack">
            <div className="cb-wallet-hero">
              <div>
                <div className="hero-label">
                  {translations.walletbalance}
                  {selectedBranch?.currency ? ` (${selectedBranch.currency})` : ""}
                </div>
                <div className="hero-balance">{fmt(walletAccount?.availableBalance || 0)}</div>
              </div>
              <div className="cb-wallet-stats">
                <div className="hero-stat">
                  <span>{translations.cbtotalearned}</span>
                  <strong>{fmt(walletAccount?.lifetimeCashbackEarned || 0)}</strong>
                </div>
                <div className="hero-stat">
                  <span>{translations.gctotalredeemed}</span>
                  <strong>{fmt(walletAccount?.lifetimeRedeemed || 0)}</strong>
                </div>
                {Number(walletAccount?.lifetimeExpired || 0) > 0 && (
                  <div className="hero-stat">
                    <span>{translations.expired}</span>
                    <strong>{fmt(walletAccount?.lifetimeExpired || 0)}</strong>
                  </div>
                )}
              </div>
            </div>

            {walletAccounts.length > 0 && (
              <div className="cb-card-panel">
                <h3 className="cb-section-title">
                  <AccountBalanceWalletOutlinedIcon fontSize="small" className="cb-title-icon" />
                  <span>{translations.cashback}</span>
                </h3>
                <div className="cb-cards-gallery">
                  {walletAccounts.map((acc) => {
                    const rowFmt = (v) => formatPriceFromBranch(v || 0, acc.currencyDetails || acc || selectedBranch);
                    const isSelected = Number(selectedLedgerAccount?.accountId) === Number(acc.accountId);
                    return (
                      <button
                        type="button"
                        key={acc._id || acc.accountId}
                        onClick={() => setSelectedWalletAccountId(acc.accountId)}
                        className={`cb-saved-card is-clickable ${isSelected ? "is-selected" : ""}`.trim()}
                      >
                        <strong>{acc.currency || acc.currencyDetails?.currency}</strong>
                        <div className="cb-rule-reward">{rowFmt(acc.availableBalance || 0)}</div>
                        <div className="cb-wallet-meta-row">
                          <small>{translations.cbtotalearned}: {rowFmt(acc.lifetimeCashbackEarned || 0)}</small>
                          <small>{translations.gctotalredeemed}: {rowFmt(acc.lifetimeRedeemed || 0)}</small>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeRules.length > 0 && (
              <div className="cb-card-panel">
                <h3 className="cb-section-title">
                  <AccountBalanceWalletOutlinedIcon fontSize="small" className="cb-title-icon" />
                  <span>{translations.cbrules}</span>
                </h3>
                <div className="cb-cards-gallery">
                  {activeRules.map((rule) => (
                    <div key={rule.ruleId} className="cb-saved-card">
                      <strong>{rule.title}</strong>
                      <div className="cb-rule-reward">
                        {rule.rewardType === "percentage" ? `${rule.rewardValue}%` : fmt(rule.rewardValue)}
                      </div>
                      <div className="cb-rule-meta">
                        {rule.minOrderAmount > 0 && (
                          <small>{translations.cbminorder}: {fmt(rule.minOrderAmount)}</small>
                        )}
                        {rule.maxCashbackPerOrder > 0 && (
                          <small>{translations.cbmaxcap}: {fmt(rule.maxCashbackPerOrder)}</small>
                        )}
                        {rule.happyHours?.enabled && (
                          <small className="is-happy-hours">
                            {translations.cbhappyhours}: {rule.happyHours.startTime} - {rule.happyHours.endTime}
                          </small>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="cb-card-panel">
              <h3 className="cb-section-title">
                <ReceiptLongOutlinedIcon fontSize="small" className="cb-title-icon" />
                <span>{translations.cbwalletledger}</span>
                {selectedLedgerAccount?.currency && (
                  <span className="cb-ledger-curr-badge">{selectedLedgerAccount.currency}</span>
                )}
              </h3>
              {walletLedger.length === 0 ? (
                <div className="cb-ledger-empty-state">
                  <div className="empty-icon-wrap">
                    <ReceiptLongOutlinedIcon className="empty-icon" />
                  </div>
                  <h4 className="empty-title">{translations.norecordsfound}</h4>
                  <p className="empty-subtitle">{translations.cbwalletledgeremptyhint}</p>
                </div>
              ) : (
                <div className="cb-ledger-table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>{translations.date}</th>
                        <th>{translations.type}</th>
                        <th>{translations.amount}</th>
                        <th>{translations.balanceafter}</th>
                        <th>{translations.note}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {walletLedger.map((row) => {
                        const rawType = String(row.type || row.transactionType || "").toLowerCase().trim();
                        const typeLabel =
                          translations[`loyaltytype_${rawType}`] ||
                          (rawType === "clawback" ? translations.cbclawback : "") ||
                          rawType;
                        const rowCurr = String(row.currency || "").toUpperCase();
                        const matchedAccount = rowCurr
                          ? walletAccounts.find((a) => String(a.currency || "").toUpperCase() === rowCurr)
                          : null;
                        const rowCurrencyObj =
                          row.currencyDetails ||
                          matchedAccount?.currencyDetails ||
                          selectedLedgerAccount?.currencyDetails ||
                          walletAccount?.currencyDetails ||
                          selectedBranch ||
                          configData?.currencyDetails;
                        const rowFmt = (v) => formatPriceFromBranch(v || 0, rowCurrencyObj);
                        const rawDelta = Number(row.amountDelta ?? row.amount ?? 0);
                        const isCredit = rawDelta >= 0;
                        const showBatchExpiry =
                          isCredit &&
                          Number(row.remainingBatchAmount || 0) > 0 &&
                          Boolean(row.expiresAtFormatted);
                        return (
                          <tr key={row._id || row.ledgerId}>
                            <td>{row.createdAtFormatted || (row.createdAt ? new Date(row.createdAt).toLocaleString() : "-")}</td>
                            <td>
                              <span className="cb-type-pill">{typeLabel}</span>
                            </td>
                            <td className={isCredit ? "cb-amount-credit" : "cb-amount-debit"}>
                              {`${isCredit ? "+" : "-"}${rowFmt(Math.abs(rawDelta))}`}
                            </td>
                            <td>{rowFmt(row.balanceAfter)}</td>
                            <td>
                              <div>{row.reason || (row.orderno ? `#${row.orderno}` : (row.orderid ? `#${row.orderid}` : "-"))}</div>
                              {showBatchExpiry && (
                                <small className="cb-expiry-hint">
                                  {translations.expirydate}: {row.expiresAtFormatted}
                                </small>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CashbackWalletPage;
