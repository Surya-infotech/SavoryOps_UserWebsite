import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import Skeleton from "@mui/material/Skeleton";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import LedgerPagination from "../../Components/Common/LedgerPagination.jsx";
import LoadingSpinner from "../Custom/LoadingSpinner.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/websiteStatusContext.js";
import { getActiveBranch, formatPriceFromBranch } from "../../utils/formatCurrency.js";
import {
  fetchMyCashbackWallet,
  fetchWebsiteCashbackConfig,
} from "../../utils/cashbackService.js";
import { getSwrCache, setSwrCache } from "../../utils/swrCache.js";
import "../../Scss/Pages/Cashback/cashbackwalletpage.scss";

const getTypeToneClass = (t) => {
  const key = String(t || "").toLowerCase().trim();
  if (key === "earn" || key === "cashback_earn" || key.includes("earn")) return "is-earn";
  if (key.includes("bonus")) return "is-bonus";
  if (key === "redeem") return "is-redeem";
  if (key === "release" || key === "refund_credit" || key.includes("refund")) return "is-release";
  if (key === "expire" || key === "clawback") return "is-danger";
  return "is-neutral";
};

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

  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(15);

  const configCacheKey = `cashbackConfig:${subdomain || ""}:${businessId || ""}:${branchId || ""}`;
  const walletCacheKey = `cashbackWallet:${subdomain || ""}:${businessId || ""}:${branchId || ""}:${isLoggedIn ? "1" : "0"}:${page}:${rowsPerPage}`;
  const initialConfigCached = getSwrCache(configCacheKey);
  const initialWalletCached = getSwrCache(walletCacheKey);

  const [loading, setLoading] = useState(!initialConfigCached);
  const [ledgerLoading, setLedgerLoading] = useState(Boolean(isLoggedIn && !initialWalletCached));
  const [configData, setConfigData] = useState(initialConfigCached || null);
  const [myData, setMyData] = useState(initialWalletCached || null);
  const prevWalletBranchIdRef = useRef(branchId);

  const syncBranch = useCallback((nextBranch) => {
    const resolved = nextBranch || getActiveBranch();
    if (!resolved) return;
    const nextId = resolved?._id || resolved?.branchid;
    setSelectedBranch((prev) => {
      const prevId = prev?._id || prev?.branchid;
      if (String(nextId || "") !== String(prevId || "")) {
        setPage(1);
      }
      return resolved;
    });
  }, []);

  useEffect(() => {
    const handleBranchChange = (e) => syncBranch(e?.detail);
    const handleBranchesLoaded = (e) => syncBranch(e?.detail?.branch);

    window.addEventListener("branchChange", handleBranchChange);
    window.addEventListener("branchesLoaded", handleBranchesLoaded);
    const syncAuth = () => {
      const nextLoggedIn = typeof localStorage !== "undefined" && Boolean(localStorage.getItem(tokenName));
      setIsLoggedIn(nextLoggedIn);
      setPage(1);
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
    const loadConfig = async () => {
      const cached = getSwrCache(configCacheKey);
      if (cached) {
        if (!cancelled) {
          setConfigData(cached);
          setLoading(false);
        }
      } else if (!cancelled) {
        setLoading(true);
      }
      try {
        const cfg = await fetchWebsiteCashbackConfig({ subdomain, businessId, branchId });
        if (!cancelled && cfg) {
          setSwrCache(configCacheKey, cfg);
          setConfigData(cfg);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const timer = setTimeout(loadConfig, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [configCacheKey, subdomain, businessId, branchId]);

  useEffect(() => {
    let cancelled = false;
    if (!isLoggedIn) {
      const clearTimer = setTimeout(() => {
        if (!cancelled) {
          setMyData(null);
          setLedgerLoading(false);
        }
      }, 0);
      return () => {
        cancelled = true;
        clearTimeout(clearTimer);
      };
    }

    const loadWallet = async () => {
      const branchChanged = String(prevWalletBranchIdRef.current || "") !== String(branchId || "");
      prevWalletBranchIdRef.current = branchId;
      const cached = getSwrCache(walletCacheKey);
      if (cached) {
        if (!cancelled) {
          setMyData(cached);
          setLedgerLoading(false);
        }
      } else if (!cancelled) {
        if (branchChanged) {
          setMyData(null);
        }
        setLedgerLoading(true);
      }
      try {
        const my = await fetchMyCashbackWallet({ subdomain, branchId, page, limit: rowsPerPage });
        if (!cancelled) {
          if (my) {
            setSwrCache(walletCacheKey, my);
            setMyData(my);
          } else if (branchChanged) {
            setMyData(null);
          }
        }
      } finally {
        if (!cancelled) setLedgerLoading(false);
      }
    };
    const timer = setTimeout(loadWallet, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [walletCacheKey, subdomain, branchId, isLoggedIn, page, rowsPerPage]);

  useEffect(() => {
    if (translations.cashback) {
      document.title = business?.businessname
        ? `${translations.cashback} | ${business.businessname}`
        : translations.cashback;
    }
  }, [translations.cashback, business?.businessname]);

  const fmt = (val) => formatPriceFromBranch(val || 0, selectedBranch || configData?.currencyDetails);

  const cashbackEnabled = Boolean(configData?.cashbackEnabled);
  const activeCurrencyCode = String(
    selectedBranch?.currency || configData?.currencyDetails?.currency || ""
  )
    .trim()
    .toUpperCase();

  const matchesActiveCurrency = (currencyValue) => {
    const code = String(currencyValue || "").trim().toUpperCase();
    if (!activeCurrencyCode || !code) return true;
    return code === activeCurrencyCode;
  };

  const walletAccount = myData?.walletAccount || null;
  const walletAccounts = Array.isArray(myData?.walletAccounts) ? myData.walletAccounts : [];
  const activeWalletAccount =
    (walletAccount && matchesActiveCurrency(walletAccount.currency) ? walletAccount : null) ||
    (activeCurrencyCode
      ? walletAccounts.find(
        (a) => String(a?.currency || "").trim().toUpperCase() === activeCurrencyCode
      ) || null
      : walletAccounts[0] || null);

  const rawWalletLedger = Array.isArray(activeWalletAccount?.recentLedger)
    ? activeWalletAccount.recentLedger
    : (Array.isArray(myData?.walletLedger) ? myData.walletLedger : []);

  const walletLedger = activeCurrencyCode
    ? rawWalletLedger.filter((row) => {
      const rowCurr = String(row?.currency || "").trim().toUpperCase();
      if (rowCurr) return rowCurr === activeCurrencyCode;
      return Boolean(activeWalletAccount);
    })
    : rawWalletLedger;

  const pagination = activeWalletAccount || walletLedger.length > 0 ? (myData?.pagination || null) : null;
  const totalRecords = Number(pagination?.totalRecords ?? walletLedger.length ?? 0);
  const totalPages = Math.max(
    1,
    Number(pagination?.totalPages ?? Math.ceil(totalRecords / rowsPerPage)) || 1
  );

  const handlePageChange = (nextPage) => {
    if (nextPage === page || nextPage < 1 || nextPage > totalPages) return;
    if (isLoggedIn) setLedgerLoading(true);
    setPage(nextPage);
  };

  const handleRowsPerPageChange = (val) => {
    const nextLimit = Number(val) || 15;
    if (nextLimit === rowsPerPage && page === 1) return;
    if (isLoggedIn) setLedgerLoading(true);
    setRowsPerPage(nextLimit);
    setPage(1);
  };

  const pageLoading = loading || (isLoggedIn && !myData && ledgerLoading);

  const formattedLedgerRows = walletLedger.map((row) => {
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
      activeWalletAccount?.currencyDetails ||
      selectedBranch ||
      configData?.currencyDetails;
    const rowFmt = (v) => formatPriceFromBranch(v || 0, rowCurrencyObj);
    const rawDelta = Number(row.amountDelta ?? row.amount ?? 0);
    const isCredit = rawDelta >= 0;
    const showBatchExpiry =
      isCredit &&
      Number(row.remainingBatchAmount || 0) > 0 &&
      Boolean(row.expiresAtFormatted);
    return {
      key: row._id || row.ledgerId,
      dateText: row.createdAtFormatted || (row.createdAt ? new Date(row.createdAt).toLocaleString() : "-"),
      typeLabel,
      typeToneClass: getTypeToneClass(rawType),
      isCredit,
      amountText: `${isCredit ? "+" : "-"}${rowFmt(Math.abs(rawDelta))}`,
      balanceAfterText: rowFmt(row.balanceAfter),
      noteText: row.reason || (row.orderno ? `#${row.orderno}` : (row.orderid ? `#${row.orderid}` : "-")),
      expiryText: showBatchExpiry ? row.expiresAtFormatted : "",
    };
  });

  return (
    <div className={`cashback-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
      <Breadcrumbs
        items={[
          { label: translations.home, path: "/" },
          { label: translations.cashback },
        ]}
      />

      <div className="cashback-container">
        {pageLoading ? (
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
                </div>
                <div className="hero-balance">{fmt(activeWalletAccount?.availableBalance || 0)}</div>
              </div>
              <div className="cb-wallet-stats">
                <div className="hero-stat">
                  <span>{translations.cbtotalearned}</span>
                  <strong>{fmt(activeWalletAccount?.lifetimeCashbackEarned || 0)}</strong>
                </div>
                <div className="hero-stat">
                  <span>{translations.gctotalredeemed}</span>
                  <strong>{fmt(activeWalletAccount?.lifetimeRedeemed || 0)}</strong>
                </div>
                {Number(activeWalletAccount?.lifetimeExpired || 0) > 0 && (
                  <div className="hero-stat">
                    <span>{translations.expired}</span>
                    <strong>{fmt(activeWalletAccount?.lifetimeExpired || 0)}</strong>
                  </div>
                )}
              </div>
            </div>

            <div className="cb-card-panel">
              <h3 className="cb-section-title">
                <ReceiptLongOutlinedIcon fontSize="small" className="cb-title-icon" />
                <span>{translations.cbwalletledger}</span>
              </h3>
              {ledgerLoading ? (
                <>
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
                        {Array.from({ length: Math.min(rowsPerPage, 6) }).map((_, idx) => (
                          <tr key={idx}>
                            <td><Skeleton animation="wave" variant="text" width={125} height={20} /></td>
                            <td><Skeleton animation="wave" variant="rounded" width={88} height={24} sx={{ borderRadius: "999px" }} /></td>
                            <td><Skeleton animation="wave" variant="text" width={58} height={20} /></td>
                            <td><Skeleton animation="wave" variant="text" width={58} height={20} /></td>
                            <td><Skeleton animation="wave" variant="text" width="80%" height={20} /></td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  <div className="cb-ledger-mobile-list">
                    {Array.from({ length: 4 }).map((_, idx) => (
                      <div key={idx} className="cb-ledger-mobile-item">
                        <div className="cb-ledger-mobile-top">
                          <Skeleton animation="wave" variant="rounded" width={88} height={24} sx={{ borderRadius: "999px" }} />
                          <Skeleton animation="wave" variant="text" width={64} height={20} />
                        </div>
                        <Skeleton animation="wave" variant="text" width="75%" height={18} />
                        <div className="cb-ledger-mobile-meta">
                          <Skeleton animation="wave" variant="text" width={110} height={16} />
                          <Skeleton animation="wave" variant="text" width={72} height={16} />
                        </div>
                      </div>
                    ))}
                  </div>
                </>
              ) : walletLedger.length === 0 ? (
                <div className="cb-ledger-empty-state">
                  <div className="empty-icon-wrap">
                    <ReceiptLongOutlinedIcon className="empty-icon" />
                  </div>
                  <h4 className="empty-title">{translations.norecordsfound}</h4>
                  <p className="empty-subtitle">{translations.cbwalletledgeremptyhint}</p>
                </div>
              ) : (
                <>
                  <div className={`cb-ledger-table-wrap ${rowsPerPage > 15 ? "is-scrollable" : ""}`}>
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
                        {formattedLedgerRows.map((entry) => (
                          <tr key={entry.key}>
                            <td>{entry.dateText}</td>
                            <td>
                              <span className={`cb-type-pill ${entry.typeToneClass}`}>{entry.typeLabel}</span>
                            </td>
                            <td className={entry.isCredit ? "cb-amount-credit" : "cb-amount-debit"}>
                              {entry.amountText}
                            </td>
                            <td>{entry.balanceAfterText}</td>
                            <td>
                              <div>{entry.noteText}</div>
                              {entry.expiryText && (
                                <small className="cb-expiry-hint">
                                  {translations.expirydate}: {entry.expiryText}
                                </small>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="cb-ledger-mobile-list">
                    {formattedLedgerRows.map((entry) => (
                      <div key={entry.key} className="cb-ledger-mobile-item">
                        <div className="cb-ledger-mobile-top">
                          <span className={`cb-type-pill ${entry.typeToneClass}`}>{entry.typeLabel}</span>
                          <span className={entry.isCredit ? "cb-amount-credit" : "cb-amount-debit"}>
                            {entry.amountText}
                          </span>
                        </div>
                        <div className="cb-ledger-mobile-note">
                          <div>{entry.noteText}</div>
                          {entry.expiryText && (
                            <small className="cb-expiry-hint">
                              {translations.expirydate}: {entry.expiryText}
                            </small>
                          )}
                        </div>
                        <div className="cb-ledger-mobile-meta">
                          <span>{entry.dateText}</span>
                          <span>
                            {translations.balanceafter}: <strong>{entry.balanceAfterText}</strong>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>

                  <LedgerPagination
                    page={page}
                    rowsPerPage={rowsPerPage}
                    totalRecords={totalRecords}
                    totalPages={totalPages}
                    loading={ledgerLoading}
                    onPageChange={handlePageChange}
                    onRowsPerPageChange={handleRowsPerPageChange}
                  />
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default CashbackWalletPage;
