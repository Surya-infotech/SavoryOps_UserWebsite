import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import RedeemIcon from "@mui/icons-material/Redeem";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import PaymentOutlinedIcon from "@mui/icons-material/PaymentOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import CircularProgress from "@mui/material/CircularProgress";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import LoadingSpinner from "../Custom/LoadingSpinner.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { getActiveBranch, formatPriceFromBranch } from "../../utils/formatCurrency.js";
import { loadRazorpayCheckoutScript } from "../../utils/loadRazorpayScript.js";
import {
  checkWebsiteGiftCardBalance,
  claimWebsiteGiftCard,
  createWebsiteGiftCardPaymentSession,
  fetchMyGiftCardsAndWallet,
  fetchWebsiteGiftCardConfig,
  verifyWebsiteGiftCardPayment,
} from "../../utils/giftCardService.js";
import "../../Scss/Pages/GiftCards/giftcardspage.scss";

const GiftCardsPage = () => {
  const { translations = {}, isRtl } = useLanguage();
  const { showSnackbar } = useSnackbar();
  const { business } = useWebsiteStatus();
  const navigate = useNavigate();
  const location = useLocation();

  const [selectedBranch] = useState(getActiveBranch);
  const subdomain = getWebsiteSubdomain();
  const branchId = selectedBranch?._id || selectedBranch?.branchid || null;
  const businessId = business?.businessid || selectedBranch?.businessid || null;
  const tokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
  const isLoggedIn = typeof localStorage !== "undefined" && Boolean(localStorage.getItem(tokenName));

  const [loading, setLoading] = useState(true);
  const [configData, setConfigData] = useState(null);
  const [myData, setMyData] = useState(null);
  const [activeTab, setActiveTab] = useState("buy"); // "buy" | "claim" | "wallet"

  // Buy Form State
  const [selectedDesignId, setSelectedDesignId] = useState("");
  const [amount, setAmount] = useState("50");
  const [isGiftForSomeoneElse, setIsGiftForSomeoneElse] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [personalMessage, setPersonalMessage] = useState("");
  const [scheduledSendAt, setScheduledSendAt] = useState("");
  const [selectedProvider, setSelectedProvider] = useState("");
  const [submittingBuy, setSubmittingBuy] = useState(false);
  const [purchasedCard, setPurchasedCard] = useState(null);

  // Claim / Check State
  const [claimCode, setClaimCode] = useState("");
  const [claimPin, setClaimPin] = useState("");
  const [checkingBalance, setCheckingBalance] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [checkedCard, setCheckedCard] = useState(null);

  const applyFetchedData = useCallback((cfg, my) => {
    setConfigData(cfg);
    setMyData(my);
    const designs = cfg?.config?.designs || [];
    if (designs.length > 0 && !selectedDesignId) setSelectedDesignId(designs[0].designId);
    const presets = cfg?.config?.presetAmounts || [];
    if (presets.length > 0) setAmount(String(presets[0]));
    const gws = cfg?.paymentGateways || [];
    if (gws.length > 0) setSelectedProvider(gws[0].id);
    if (cfg && !cfg.giftCardsEnabled && cfg.cashbackEnabled) {
      setActiveTab("wallet");
    }
  }, [selectedDesignId]);

  const loadAll = useCallback(async () => {
    try {
      const [cfg, my] = await Promise.all([
        fetchWebsiteGiftCardConfig({ subdomain, businessId, branchId }),
        isLoggedIn ? fetchMyGiftCardsAndWallet({ subdomain, branchId }) : Promise.resolve(null),
      ]);
      applyFetchedData(cfg, my);
    } finally {
      setLoading(false);
    }
  }, [subdomain, businessId, branchId, isLoggedIn, applyFetchedData]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      fetchWebsiteGiftCardConfig({ subdomain, businessId, branchId }),
      isLoggedIn ? fetchMyGiftCardsAndWallet({ subdomain, branchId }) : Promise.resolve(null),
    ])
      .then(([cfg, my]) => {
        if (!cancelled) applyFetchedData(cfg, my);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [subdomain, businessId, branchId, isLoggedIn, applyFetchedData]);

  // Verify redirect return from Stripe/PayPal
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const paymentStatus = params.get("payment_status");
    const txn = params.get("txn");
    const sessionId = params.get("session_id");
    const tokenParam = params.get("token");
    if (!paymentStatus) return;
    if (paymentStatus === "cancel") {
      showSnackbar(translations.paymentcancelled, "warning");
      navigate("/giftcards", { replace: true });
      return;
    }
    if (paymentStatus === "success" && (txn || sessionId || tokenParam)) {
      verifyWebsiteGiftCardPayment({
        subdomain,
        businessId,
        branchId,
        transactionRef: txn || "",
        verificationPayload: { sessionId: sessionId || "", token: tokenParam || "" },
      }).then(({ ok, data }) => {
        if (ok && data?.giftCard) {
          setPurchasedCard({ card: data.giftCard, plainCode: data.plainCode || data.giftCard?.maskedCode });
          showSnackbar(translations.gcissuedsuccess, "success");
          loadAll();
        } else {
          showSnackbar(data?.message || translations.paymentfailed, "error");
        }
        navigate("/giftcards", { replace: true });
      });
    }
  }, [location.search, subdomain, businessId, branchId, navigate, showSnackbar, translations, loadAll]);

  useEffect(() => {
    if (translations.giftcards) {
      document.title = business?.businessname
        ? `${translations.giftcards} | ${business.businessname}`
        : translations.giftcards;
    }
  }, [translations.giftcards, business?.businessname]);

  const fmt = (val) => formatPriceFromBranch(val || 0, selectedBranch || configData?.currencyDetails);

  const handleBuySubmit = async (e) => {
    e.preventDefault();
    if (!isLoggedIn) {
      navigate("/signin", { state: { from: "/giftcards" } });
      return;
    }
    const amt = Number(amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      showSnackbar(translations.gcinvalidamount, "warning");
      return;
    }
    if (!selectedProvider) {
      showSnackbar(translations.selectpaymentprovider, "warning");
      return;
    }

    setSubmittingBuy(true);
    try {
      const returnUrl = `${window.location.origin}/giftcards`;
      const { ok, data } = await createWebsiteGiftCardPaymentSession({
        subdomain,
        businessId,
        branchId,
        amount: amt,
        provider: selectedProvider,
        designId: selectedDesignId || undefined,
        isGiftForSomeoneElse,
        ...(isGiftForSomeoneElse
          ? { recipientName, recipientEmail, recipientPhone, personalMessage, ...(scheduledSendAt ? { scheduledSendAt } : {}) }
          : {}),
        successUrl: returnUrl,
        cancelUrl: returnUrl,
      });
      if (!ok) {
        showSnackbar(data?.message || translations.paymentfailed, "error");
        return;
      }
      const { transactionRef, session } = data;
      if (selectedProvider === "stripe" && session?.checkoutUrl) {
        window.location.href = session.checkoutUrl;
        return;
      }
      if (selectedProvider === "paypal" && session?.approvalUrl) {
        window.location.href = session.approvalUrl;
        return;
      }
      if (selectedProvider === "razorpay" && session?.providerOrderId) {
        const loaded = await loadRazorpayCheckoutScript();
        if (!loaded) {
          showSnackbar(translations.paymentfailed, "error");
          return;
        }
        const rzp = new window.Razorpay({
          key: session.publicKey,
          order_id: session.providerOrderId,
          currency: session.currency,
          name: business?.businessname || "SavoryOps",
          description: translations.giftcards,
          handler: async (rzpRes) => {
            const verify = await verifyWebsiteGiftCardPayment({
              subdomain,
              businessId,
              branchId,
              transactionRef,
              verificationPayload: rzpRes,
            });
            if (verify.ok && verify.data?.giftCard) {
              setPurchasedCard({
                card: verify.data.giftCard,
                plainCode: verify.data.plainCode || verify.data.giftCard?.maskedCode,
              });
              showSnackbar(translations.gcissuedsuccess, "success");
              loadAll();
            } else {
              showSnackbar(verify.data?.message || translations.paymentfailed, "error");
            }
          },
        });
        rzp.open();
      }
    } finally {
      setSubmittingBuy(false);
    }
  };

  const handleCheckBalance = async () => {
    if (!claimCode.trim()) {
      showSnackbar(translations.gcentercoderequired, "warning");
      return;
    }
    setCheckingBalance(true);
    try {
      const { ok, data } = await checkWebsiteGiftCardBalance({
        subdomain,
        businessId,
        branchId,
        code: claimCode.trim(),
        pin: claimPin.trim(),
      });
      if (!ok || !data?.giftCard) {
        showSnackbar(data?.message || translations.servererror, "error");
        setCheckedCard(null);
        return;
      }
      setCheckedCard(data.giftCard);
    } finally {
      setCheckingBalance(false);
    }
  };

  const handleClaim = async () => {
    if (!isLoggedIn) {
      navigate("/signin", { state: { from: "/giftcards" } });
      return;
    }
    if (!claimCode.trim()) {
      showSnackbar(translations.gcentercoderequired, "warning");
      return;
    }
    setClaiming(true);
    try {
      const { ok, data } = await claimWebsiteGiftCard({
        subdomain,
        businessId,
        branchId,
        code: claimCode.trim(),
        pin: claimPin.trim(),
      });
      if (!ok) {
        showSnackbar(data?.message || translations.servererror, "error");
        return;
      }
      showSnackbar(translations.updatedsuccessfully, "success");
      setClaimCode("");
      setClaimPin("");
      setCheckedCard(null);
      loadAll();
    } finally {
      setClaiming(false);
    }
  };

  const giftCardsEnabled = Boolean(configData?.giftCardsEnabled);
  const cashbackEnabled = Boolean(configData?.cashbackEnabled);
  const designs = configData?.config?.designs || [];
  const presets = configData?.config?.presetAmounts || [25, 50, 100, 200];
  const gateways = configData?.paymentGateways || [];
  const walletAccount = myData?.walletAccount || null;
  const walletLedger = myData?.walletLedger || [];
  const myCards = myData?.giftCards || [];
  const activeRules = configData?.activeCashbackRules || [];

  return (
    <div className={`giftcards-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
      <Breadcrumbs
        items={[
          { label: translations.home, path: "/" },
          { label: translations.giftcards },
        ]}
      />

      <div className="giftcards-container">
        {loading ? (
          <LoadingSpinner type="spinner" showBreadcrumb={false} />
        ) : !giftCardsEnabled && !cashbackEnabled ? (
          <div className="giftcards-empty-state">
            <div className="empty-icon-wrap">
              <CardGiftcardIcon className="empty-icon" />
            </div>
            <h2 className="empty-title">{translations.giftcards}</h2>
            <Link to="/menu" className="empty-add-btn">
              <RestaurantMenuIcon fontSize="small" />
              <span>{translations.exploremenu}</span>
            </Link>
          </div>
        ) : (
          <>
            <div className="gc-tabs-bar">
              {giftCardsEnabled && (
                <>
                  <button
                    type="button"
                    className={`gc-tab-btn ${activeTab === "buy" ? "active" : ""}`}
                    onClick={() => setActiveTab("buy")}
                  >
                    <CardGiftcardIcon fontSize="small" />
                    <span>{translations.gcissuecard}</span>
                  </button>
                  <button
                    type="button"
                    className={`gc-tab-btn ${activeTab === "claim" ? "active" : ""}`}
                    onClick={() => setActiveTab("claim")}
                  >
                    <RedeemIcon fontSize="small" />
                    <span>{translations.gccheckbalance}</span>
                  </button>
                </>
              )}
              {cashbackEnabled && (
                <button
                  type="button"
                  className={`gc-tab-btn ${activeTab === "wallet" ? "active" : ""}`}
                  onClick={() => setActiveTab("wallet")}
                >
                  <AccountBalanceWalletOutlinedIcon fontSize="small" />
                  <span>{translations.cashback}</span>
                </button>
              )}
            </div>

      {activeTab === "buy" && giftCardsEnabled && (
        <div className="gc-card-panel">
          {purchasedCard && (
            <div className="gc-issued-banner">
              <strong className="gc-issued-banner-title">{translations.gcissuedsuccess}</strong>
              <div className="gc-issued-banner-row">
                <span className="gc-issued-code">{purchasedCard.plainCode}</span>
                <button
                  type="button"
                  className="gc-copy-btn"
                  onClick={() => navigator.clipboard?.writeText(purchasedCard.plainCode)}
                >
                  <ContentCopyIcon fontSize="small" />
                  <span>{translations.copied}</span>
                </button>
              </div>
              <div className="gc-issued-balance">
                {translations.currentbalance}: <strong>{fmt(purchasedCard.card?.currentBalance)}</strong>
              </div>
            </div>
          )}

          <form onSubmit={handleBuySubmit} className="gc-buy-form">
            {designs.length > 0 && (
              <div className="gc-form-section">
                <h3 className="gc-section-title">
                  <CardGiftcardIcon fontSize="small" className="gc-title-icon" />
                  <span>{translations.gcdesign}</span>
                </h3>
                <div className="gc-design-grid">
                  {designs.map((d) => (
                    <div
                      key={d.designId}
                      className={`gc-art-tile ${selectedDesignId === d.designId ? "selected" : ""}`}
                      style={{ background: d.accentColor || "#028802" }}
                      onClick={() => setSelectedDesignId(d.designId)}
                    >
                      <strong>{d.title}</strong>
                      <small>{d.occasion}</small>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="gc-form-section">
              <h3 className="gc-section-title">
                <PaymentOutlinedIcon fontSize="small" className="gc-title-icon" />
                <span>{translations.amount}</span>
              </h3>
              <div className="gc-preset-row">
                {presets.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`gc-preset-btn ${Number(amount) === Number(p) ? "active" : ""}`}
                    onClick={() => setAmount(String(p))}
                  >
                    {fmt(p)}
                  </button>
                ))}
              </div>
            </div>

            {(configData?.config?.allowCustomAmount !== false || gateways.length > 0) && (
              <div className="gc-form-grid">
                {configData?.config?.allowCustomAmount !== false && (
                  <div className="gc-field">
                    <label>{translations.enteramount}</label>
                    <input
                      type="number"
                      min={configData?.config?.minCustomAmount ?? 1}
                      max={configData?.config?.maxCustomAmount ?? 10000}
                      step="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      required
                    />
                  </div>
                )}
                {gateways.length > 0 && (
                  <div className="gc-field">
                    <label>{translations.paymentmethod}</label>
                    <select value={selectedProvider} onChange={(e) => setSelectedProvider(e.target.value)}>
                      {gateways.map((g) => (
                        <option key={g.id} value={g.id}>{g.name || g.id}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>
            )}

            {gateways.length === 0 && (
              <p className="gc-gateway-warning">{translations.nogatewayconfigured}</p>
            )}

            <div className="gc-recipient-toggle">
              <label className="gc-checkbox-label">
                <input
                  type="checkbox"
                  checked={isGiftForSomeoneElse}
                  onChange={(e) => setIsGiftForSomeoneElse(e.target.checked)}
                />
                <span>{translations.gcgiftforsomeoneelse}</span>
              </label>
            </div>

            {isGiftForSomeoneElse && (
              <div className="gc-form-grid">
                <div className="gc-field">
                  <label>{translations.gcrecipientname}</label>
                  <input type="text" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} required />
                </div>
                <div className="gc-field">
                  <label>{translations.gcrecipientemail}</label>
                  <input type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} />
                </div>
                <div className="gc-field">
                  <label>{translations.gcrecipientphone}</label>
                  <input type="text" value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} />
                </div>
                <div className="gc-field">
                  <label>{translations.validfrom}</label>
                  <input type="date" value={scheduledSendAt} onChange={(e) => setScheduledSendAt(e.target.value)} />
                </div>
                <div className="gc-field gc-field-full">
                  <label>{translations.gcpersonalmessage}</label>
                  <textarea value={personalMessage} onChange={(e) => setPersonalMessage(e.target.value)} rows={2} />
                </div>
              </div>
            )}

            <div className="gc-form-actions">
              <button
                type="submit"
                className="gc-primary-btn"
                disabled={submittingBuy || !gateways.length}
              >
                {submittingBuy ? (
                  <CircularProgress size={18} color="inherit" />
                ) : (
                  <>
                    <CardGiftcardIcon fontSize="small" />
                    <span>{`${translations.gcissuecard} (${fmt(amount)})`}</span>
                  </>
                )}
              </button>
            </div>
          </form>
        </div>
      )}

      {activeTab === "claim" && giftCardsEnabled && (
        <div className="gc-sections-stack">
          <div className="gc-card-panel">
            <h3 className="gc-section-title">
              <RedeemIcon fontSize="small" className="gc-title-icon" />
              <span>{translations.gccheckbalance}</span>
            </h3>
            <div className="gc-form-grid">
              <div className="gc-field">
                <label>{translations.gccardcode}</label>
                <input
                  type="text"
                  value={claimCode}
                  onChange={(e) => setClaimCode(e.target.value)}
                  placeholder="GC-XXXX-XXXX-XXXX"
                />
              </div>
              <div className="gc-field">
                <label>{translations.gcpin}</label>
                <input
                  type="password"
                  maxLength={6}
                  value={claimPin}
                  onChange={(e) => setClaimPin(e.target.value.replace(/\D/g, ""))}
                />
              </div>
            </div>
            <div className="gc-action-row">
              <button
                type="button"
                className="gc-secondary-btn"
                onClick={handleCheckBalance}
                disabled={checkingBalance}
              >
                {checkingBalance ? <CircularProgress size={16} color="inherit" /> : translations.gccheckbalance}
              </button>
              <button
                type="button"
                className="gc-primary-btn"
                onClick={handleClaim}
                disabled={claiming}
              >
                {claiming ? <CircularProgress size={16} color="inherit" /> : translations.apply}
              </button>
            </div>
            {checkedCard && (
              <div className="gc-checked-card-result">
                <strong>{checkedCard.maskedCode}</strong> — {translations.currentbalance}:{" "}
                <strong>{fmt(checkedCard.currentBalance)}</strong> (
                {translations[String(checkedCard.status || "").toLowerCase().replace(/_/g, "")] || checkedCard.status})
              </div>
            )}
          </div>

          {myCards.length > 0 && (
            <div className="gc-card-panel">
              <h3 className="gc-section-title">
                <CardGiftcardIcon fontSize="small" className="gc-title-icon" />
                <span>{translations.gcissuedcards}</span>
              </h3>
              <div className="gc-cards-gallery">
                {myCards.map((c) => (
                  <div key={c._id || c.giftCardId} className="gc-saved-card">
                    <div className="gc-saved-code">{c.maskedCode}</div>
                    <div>{translations.currentbalance}: <strong>{fmt(c.currentBalance)}</strong></div>
                    <small className="gc-saved-status">
                      {translations.status}:{" "}
                      {translations[String(c.status || "").toLowerCase().replace(/_/g, "")] || c.status}
                    </small>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {activeTab === "wallet" && cashbackEnabled && (
        <div className="gc-sections-stack">
          <div className="gc-wallet-hero">
            <div>
              <div className="hero-label">{translations.walletbalance}</div>
              <div className="hero-balance">{fmt(walletAccount?.availableBalance || 0)}</div>
            </div>
            <div className="gc-wallet-stats">
              <div className="hero-stat">
                <span>{translations.cbtotalearned}</span>
                <strong>{fmt(walletAccount?.lifetimeCashbackEarned || 0)}</strong>
              </div>
              <div className="hero-stat">
                <span>{translations.gctotalredeemed}</span>
                <strong>{fmt(walletAccount?.lifetimeRedeemed || 0)}</strong>
              </div>
            </div>
          </div>

          {activeRules.length > 0 && (
            <div className="gc-card-panel">
              <h3 className="gc-section-title">
                <AccountBalanceWalletOutlinedIcon fontSize="small" className="gc-title-icon" />
                <span>{translations.cbrules}</span>
              </h3>
              <div className="gc-cards-gallery">
                {activeRules.map((rule) => (
                  <div key={rule.ruleId} className="gc-saved-card">
                    <strong>{rule.title}</strong>
                    <div className="gc-rule-reward">
                      {rule.rewardType === "percentage" ? `${rule.rewardValue}%` : fmt(rule.rewardValue)}
                    </div>
                    {rule.minOrderAmount > 0 && (
                      <small>{translations.cbminorder}: {fmt(rule.minOrderAmount)}</small>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="gc-card-panel">
            <h3 className="gc-section-title">
              <ReceiptLongOutlinedIcon fontSize="small" className="gc-title-icon" />
              <span>{translations.cbwalletledger}</span>
            </h3>
            {walletLedger.length === 0 ? (
              <p className="gc-empty-ledger-msg">{translations.norecordsfound}</p>
            ) : (
              <div className="gc-ledger-table-wrap">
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
                    {walletLedger.map((row) => (
                      <tr key={row._id || row.ledgerId}>
                        <td>{row.createdAtFormatted || (row.createdAt ? new Date(row.createdAt).toLocaleString() : "-")}</td>
                        <td>
                          <span className="gc-type-pill">{row.transactionType}</span>
                        </td>
                        <td>{fmt(row.amount)}</td>
                        <td>{fmt(row.balanceAfter)}</td>
                        <td>{row.reason || (row.orderid ? `#${row.orderid}` : "-")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
          </>
        )}
      </div>
    </div>
  );
};

export default GiftCardsPage;
