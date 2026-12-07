import { useCallback, useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import RedeemIcon from "@mui/icons-material/Redeem";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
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

  if (loading) return <LoadingSpinner type="offers" />;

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
            <div style={{ padding: 16, borderRadius: 12, background: "#f0fdf4", border: "1px dashed #16a34a", marginBottom: 18 }}>
              <strong style={{ color: "#15803d" }}>{translations.gcissuedsuccess}</strong>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8 }}>
                <span style={{ fontFamily: "monospace", fontSize: 18, fontWeight: 800 }}>
                  {purchasedCard.plainCode}
                </span>
                <button
                  type="button"
                  onClick={() => navigator.clipboard?.writeText(purchasedCard.plainCode)}
                  style={{ border: "1px solid #16a34a", background: "#fff", borderRadius: 6, padding: "4px 10px", cursor: "pointer" }}
                >
                  <ContentCopyIcon fontSize="small" /> {translations.copied}
                </button>
              </div>
              <div style={{ marginTop: 6, fontSize: 13 }}>
                {translations.currentbalance}: <strong>{fmt(purchasedCard.card?.currentBalance)}</strong>
              </div>
            </div>
          )}

          <form onSubmit={handleBuySubmit}>
            {designs.length > 0 && (
              <>
                <h5 style={{ marginBottom: 10 }}>{translations.gcdesign}</h5>
                <div className="gc-design-grid">
                  {designs.map((d) => (
                    <div
                      key={d.designId}
                      className={`gc-art-tile ${selectedDesignId === d.designId ? "selected" : ""}`}
                      style={{ background: d.accentColor || "#0d9488" }}
                      onClick={() => setSelectedDesignId(d.designId)}
                    >
                      <strong>{d.title}</strong>
                      <small>{d.occasion}</small>
                    </div>
                  ))}
                </div>
              </>
            )}

            <h5 style={{ marginBottom: 8 }}>{translations.amount}</h5>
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

            {configData?.config?.allowCustomAmount !== false && (
              <div className="gc-form-grid">
                <div>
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
                {gateways.length > 0 && (
                  <div>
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

            <label style={{ display: "inline-flex", alignItems: "center", gap: 8, marginBottom: 12, cursor: "pointer" }}>
              <input
                type="checkbox"
                checked={isGiftForSomeoneElse}
                onChange={(e) => setIsGiftForSomeoneElse(e.target.checked)}
              />
              <span>{translations.gcgiftforsomeoneelse}</span>
            </label>

            {isGiftForSomeoneElse && (
              <div className="gc-form-grid">
                <div>
                  <label>{translations.gcrecipientname}</label>
                  <input type="text" value={recipientName} onChange={(e) => setRecipientName(e.target.value)} required />
                </div>
                <div>
                  <label>{translations.gcrecipientemail}</label>
                  <input type="email" value={recipientEmail} onChange={(e) => setRecipientEmail(e.target.value)} />
                </div>
                <div>
                  <label>{translations.gcrecipientphone}</label>
                  <input type="text" value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} />
                </div>
                <div>
                  <label>{translations.validfrom}</label>
                  <input type="date" value={scheduledSendAt} onChange={(e) => setScheduledSendAt(e.target.value)} />
                </div>
                <div style={{ gridColumn: "1 / -1" }}>
                  <label>{translations.gcpersonalmessage}</label>
                  <textarea value={personalMessage} onChange={(e) => setPersonalMessage(e.target.value)} rows={2} />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submittingBuy || !gateways.length}
              style={{
                padding: "12px 24px",
                borderRadius: 10,
                border: "none",
                background: "var(--primary-color, #0d9488)",
                color: "#fff",
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              {submittingBuy ? <CircularProgress size={18} color="inherit" /> : `${translations.gcissuecard} (${fmt(amount)})`}
            </button>
          </form>
        </div>
      )}

      {activeTab === "claim" && giftCardsEnabled && (
        <div className="gc-sections-stack">
          <div className="gc-card-panel">
            <h5 style={{ marginBottom: 12 }}>{translations.gccheckbalance}</h5>
            <div className="gc-form-grid">
              <div>
                <label>{translations.gccardcode}</label>
                <input
                  type="text"
                  value={claimCode}
                  onChange={(e) => setClaimCode(e.target.value)}
                  placeholder="GC-XXXX-XXXX-XXXX"
                />
              </div>
              <div>
                <label>{translations.gcpin}</label>
                <input
                  type="password"
                  maxLength={6}
                  value={claimPin}
                  onChange={(e) => setClaimPin(e.target.value.replace(/\D/g, ""))}
                />
              </div>
            </div>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button
                type="button"
                onClick={handleCheckBalance}
                disabled={checkingBalance}
                style={{ padding: "10px 18px", borderRadius: 8, border: "1px solid #cbd5e1", background: "#fff", fontWeight: 600, cursor: "pointer" }}
              >
                {checkingBalance ? "..." : translations.gccheckbalance}
              </button>
              <button
                type="button"
                onClick={handleClaim}
                disabled={claiming}
                style={{ padding: "10px 18px", borderRadius: 8, border: "none", background: "var(--primary-color, #0d9488)", color: "#fff", fontWeight: 600, cursor: "pointer" }}
              >
                {claiming ? "..." : translations.apply}
              </button>
            </div>
            {checkedCard && (
              <div style={{ marginTop: 14, padding: 12, borderRadius: 10, background: "#f8fafc", border: "1px solid #cbd5e1" }}>
                <strong>{checkedCard.maskedCode}</strong> — {translations.currentbalance}:{" "}
                <strong>{fmt(checkedCard.currentBalance)}</strong> ({checkedCard.status})
              </div>
            )}
          </div>

          {myCards.length > 0 && (
            <div className="gc-card-panel">
              <h5 style={{ marginBottom: 12 }}>{translations.gcissuedcards}</h5>
              <div className="gc-cards-gallery">
                {myCards.map((c) => (
                  <div key={c._id || c.giftCardId} className="gc-saved-card">
                    <div className="gc-saved-code">{c.maskedCode}</div>
                    <div>{translations.currentbalance}: <strong>{fmt(c.currentBalance)}</strong></div>
                    <small>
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
              <div>{translations.walletbalance}</div>
              <div className="hero-balance">{fmt(walletAccount?.availableBalance || 0)}</div>
            </div>
            <div>
              <div>{translations.cbtotalearned}: <strong>{fmt(walletAccount?.lifetimeCashbackEarned || 0)}</strong></div>
              <div>{translations.gctotalredeemed}: <strong>{fmt(walletAccount?.lifetimeRedeemed || 0)}</strong></div>
            </div>
          </div>

          {activeRules.length > 0 && (
            <div className="gc-card-panel">
              <h5 style={{ marginBottom: 12 }}>{translations.cbrules}</h5>
              <div className="gc-cards-gallery">
                {activeRules.map((rule) => (
                  <div key={rule.ruleId} className="gc-saved-card">
                    <strong>{rule.title}</strong>
                    <div>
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
            <h5 style={{ marginBottom: 12 }}>{translations.cbwalletledger}</h5>
            {walletLedger.length === 0 ? (
              <p>{translations.norecordsfound}</p>
            ) : (
              <div style={{ overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13.5 }}>
                  <thead>
                    <tr style={{ textAlign: "left", borderBottom: "1px solid #e2e8f0" }}>
                      <th style={{ padding: 8 }}>{translations.date}</th>
                      <th style={{ padding: 8 }}>{translations.type}</th>
                      <th style={{ padding: 8 }}>{translations.amount}</th>
                      <th style={{ padding: 8 }}>{translations.balanceafter}</th>
                      <th style={{ padding: 8 }}>{translations.note}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {walletLedger.map((row) => (
                      <tr key={row._id || row.ledgerId} style={{ borderBottom: "1px solid #f1f5f9" }}>
                        <td style={{ padding: 8 }}>{row.createdAtFormatted || (row.createdAt ? new Date(row.createdAt).toLocaleString() : "-")}</td>
                        <td style={{ padding: 8 }}>{row.transactionType}</td>
                        <td style={{ padding: 8 }}>{fmt(row.amount)}</td>
                        <td style={{ padding: 8 }}>{fmt(row.balanceAfter)}</td>
                        <td style={{ padding: 8 }}>{row.reason || (row.orderid ? `#${row.orderid}` : "-")}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default GiftCardsPage;
