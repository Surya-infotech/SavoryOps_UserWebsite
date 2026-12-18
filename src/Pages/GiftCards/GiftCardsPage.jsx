import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import RedeemIcon from "@mui/icons-material/Redeem";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import PaymentOutlinedIcon from "@mui/icons-material/PaymentOutlined";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import ConfirmationNumberOutlinedIcon from "@mui/icons-material/ConfirmationNumberOutlined";
import ReceiptLongOutlinedIcon from "@mui/icons-material/ReceiptLongOutlined";
import StorefrontOutlinedIcon from "@mui/icons-material/StorefrontOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import EventOutlinedIcon from "@mui/icons-material/EventOutlined";
import CreditCardOutlinedIcon from "@mui/icons-material/CreditCardOutlined";
import CloseIcon from "@mui/icons-material/Close";
import CircularProgress from "@mui/material/CircularProgress";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import Dropdown from "../../Components/Dropdown/Dropdown.jsx";
import LoadingSpinner from "../Custom/LoadingSpinner.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { getActiveBranch, formatCardPrice, formatPriceFromBranch } from "../../utils/formatCurrency.js";
import { loadRazorpayCheckoutScript } from "../../utils/loadRazorpayScript.js";
import {
  formatMembershipDateValue,
  getStoredCustomerDateTimeSettings,
  subscribeCustomerDateTimeSettings,
} from "../../utils/membershipService.js";
import {
  createWebsiteGiftCardPaymentSession,
  fetchMyGiftCards,
  fetchWebsiteGiftCardConfig,
  revealWebsiteGiftCardCode,
  verifyWebsiteGiftCardPayment,
} from "../../utils/giftCardService.js";
import { getSwrCache, setSwrCache } from "../../utils/swrCache.js";
import "../../Scss/Pages/GiftCards/giftcardspage.scss";

const extractGatewayList = (raw) =>
  Array.isArray(raw) ? raw : Array.isArray(raw?.gateways) ? raw.gateways : [];

const formatGiftCardExpiry = (expiresAt, translations = {}, dateTimeSettings = null) => {
  if (!expiresAt) return translations.gcneverexpires;
  return formatMembershipDateValue(expiresAt, dateTimeSettings, false);
};

const formatGiftCardStatus = (status, translations = {}) =>
  translations[String(status || "").toLowerCase().replace(/_/g, "")] || status;

const getGiftCardStatusTone = (status = "") => {
  const s = String(status || "").toLowerCase();
  if (s === "active") return "is-active";
  if (s === "expired") return "is-expired";
  if (s === "frozen") return "is-frozen";
  if (s === "cancelled") return "is-cancelled";
  return "is-depleted";
};

const formatGiftCardPaymentMethod = (method, translations = {}) => {
  const normalized = String(method || "").trim().toLowerCase();
  if (normalized === "online") return translations.online;
  if (normalized === "cash") return translations.cash;
  if (normalized === "pos_card") return translations.poscard;
  return method;
};

const GiftCardsPage = () => {
  const { translations = {}, isRtl } = useLanguage();
  const { showSnackbar } = useSnackbar();
  const { business } = useWebsiteStatus();
  const navigate = useNavigate();
  const location = useLocation();

  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);
  const [dateTimeSettings, setDateTimeSettings] = useState(getStoredCustomerDateTimeSettings);
  const subdomain = getWebsiteSubdomain();
  const branchId = selectedBranch?._id || selectedBranch?.branchid || null;
  const businessId = business?.businessid || selectedBranch?.businessid || null;
  const tokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
  const [isLoggedIn, setIsLoggedIn] = useState(
    () => typeof localStorage !== "undefined" && Boolean(localStorage.getItem(tokenName))
  );

  const cacheKey = `giftcards:${subdomain || ""}:${businessId || ""}:${branchId || ""}:${isLoggedIn ? "1" : "0"}`;
  const initialCached = getSwrCache(cacheKey);
  const [loading, setLoading] = useState(!initialCached);
  const [configData, setConfigData] = useState(initialCached?.configData || null);
  const [myData, setMyData] = useState(initialCached?.myData || null);
  const [activeTab, setActiveTab] = useState("buy"); // "buy" | "cards"

  // Buy Form State
  const [amount, setAmount] = useState("50");
  const [selectedProvider, setSelectedProvider] = useState("");
  const [amountError, setAmountError] = useState("");
  const [providerError, setProviderError] = useState("");
  const [submittingBuy, setSubmittingBuy] = useState(false);

  // My Cards State
  const [revealedCodes, setRevealedCodes] = useState({});
  const [visibleCodes, setVisibleCodes] = useState({});
  const [revealingCardId, setRevealingCardId] = useState(null);
  const [qrModalCard, setQrModalCard] = useState(null);

  const applyFetchedData = useCallback((cfg, my) => {
    setConfigData(cfg);
    setMyData(my);
    const presets = Array.isArray(cfg?.config?.presetAmounts) ? cfg.config.presetAmounts : [];
    setAmount(presets.length > 0 ? String(presets[0]) : "50");
    setAmountError("");
    setProviderError("");
    const gws = extractGatewayList(cfg?.paymentGateways);
    setSelectedProvider((prev) =>
      prev && gws.some((g) => String(g.id) === String(prev)) ? prev : (gws[0]?.id || "")
    );
  }, []);

  const selectedBranchRef = useRef(selectedBranch);
  useEffect(() => {
    selectedBranchRef.current = selectedBranch;
  }, [selectedBranch]);

  useEffect(() => {
    const syncBranch = (nextBranch) => {
      const resolved = nextBranch || getActiveBranch();
      if (!resolved) return;
      const prevId = selectedBranchRef.current?._id || selectedBranchRef.current?.branchid;
      const nextId = resolved?._id || resolved?.branchid;
      if (String(prevId || "") !== String(nextId || "")) {
        setSelectedProvider("");
      }
      setSelectedBranch(resolved);
    };
    const handleBranchChange = (e) => syncBranch(e?.detail);
    const handleBranchesLoaded = (e) => syncBranch(e?.detail?.branch);

    window.addEventListener("branchChange", handleBranchChange);
    window.addEventListener("branchesLoaded", handleBranchesLoaded);
    const syncAuth = () => {
      setIsLoggedIn(typeof localStorage !== "undefined" && Boolean(localStorage.getItem(tokenName)));
    };
    window.addEventListener("customerAuthChange", syncAuth);
    window.addEventListener("storage", syncAuth);
    const unsubscribeDateTime = subscribeCustomerDateTimeSettings(setDateTimeSettings);
    return () => {
      window.removeEventListener("branchChange", handleBranchChange);
      window.removeEventListener("branchesLoaded", handleBranchesLoaded);
      window.removeEventListener("customerAuthChange", syncAuth);
      window.removeEventListener("storage", syncAuth);
      unsubscribeDateTime();
    };
  }, [tokenName]);

  const loadAll = useCallback(async () => {
    try {
      const [cfg, my] = await Promise.all([
        fetchWebsiteGiftCardConfig({ subdomain, businessId, branchId }),
        isLoggedIn ? fetchMyGiftCards({ subdomain, branchId }) : Promise.resolve(null),
      ]);
      setSwrCache(cacheKey, { configData: cfg, myData: my });
      applyFetchedData(cfg, my);
    } finally {
      setLoading(false);
    }
  }, [cacheKey, subdomain, businessId, branchId, isLoggedIn, applyFetchedData]);

  useEffect(() => {
    let cancelled = false;
    const loadInitial = async () => {
      const cached = getSwrCache(cacheKey);
      if (cached) {
        if (!cancelled) {
          applyFetchedData(cached.configData, cached.myData);
          setLoading(false);
        }
      } else if (!cancelled) {
        setLoading(true);
      }
      try {
        const [cfg, my] = await Promise.all([
          fetchWebsiteGiftCardConfig({ subdomain, businessId, branchId }),
          isLoggedIn ? fetchMyGiftCards({ subdomain, branchId }) : Promise.resolve(null),
        ]);
        if (!cancelled) {
          setSwrCache(cacheKey, { configData: cfg, myData: my });
          applyFetchedData(cfg, my);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    const timer = setTimeout(loadInitial, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [cacheKey, subdomain, businessId, branchId, isLoggedIn, applyFetchedData]);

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

  useEffect(() => {
    if (!qrModalCard) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setQrModalCard(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [qrModalCard]);

  const fmt = (val) => formatPriceFromBranch(val || 0, selectedBranch || configData?.currencyDetails);
  const activeCurrencyCode = String(
    selectedBranch?.currency || configData?.currencyDetails?.currency || ""
  )
    .trim()
    .toUpperCase();

  const validateGiftCardAmount = (rawValue) => {
    const trimmed = String(rawValue ?? "").trim();
    const amt = Number(trimmed);
    if (!trimmed || !Number.isFinite(amt) || amt <= 0) {
      return translations.gcinvalidamount;
    }
    const presetList = Array.isArray(configData?.config?.presetAmounts) && configData.config.presetAmounts.length > 0
      ? configData.config.presetAmounts
      : [25, 50, 100, 200];
    const isPreset = presetList.some((p) => Math.abs(Number(p) - amt) < 0.01);
    const minAmt = Number(configData?.config?.minCustomAmount ?? 1);
    const maxAmt = Number(configData?.config?.maxCustomAmount ?? 10000);
    if (!isPreset && configData?.config?.allowCustomAmount !== false && (amt < minAmt || amt > maxAmt)) {
      return String(translations.gcamountrange || "")
        .replace("{{min}}", fmt(minAmt))
        .replace("{{max}}", fmt(maxAmt));
    }
    return "";
  };

  const handleBuySubmit = async (e) => {
    e.preventDefault();
    const nextAmountError = validateGiftCardAmount(amount);
    const nextProviderError = !selectedProvider ? translations.selectpaymentprovider : "";
    setAmountError(nextAmountError);
    setProviderError(nextProviderError);
    if (nextAmountError || nextProviderError) {
      return;
    }
    if (!isLoggedIn) {
      navigate("/signin", { state: { from: "/giftcards" } });
      return;
    }
    const amt = Number(amount);

    setSubmittingBuy(true);
    try {
      const returnUrl = `${window.location.origin}/giftcards`;
      const { ok, data } = await createWebsiteGiftCardPaymentSession({
        subdomain,
        businessId,
        branchId,
        amount: amt,
        provider: selectedProvider,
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

  const handleToggleReveal = async (card) => {
    const id = card?.giftCardId;
    if (!id || revealingCardId === id) return;
    if (visibleCodes[id]) {
      setVisibleCodes((prev) => ({ ...prev, [id]: false }));
      return;
    }
    if (revealedCodes[id]) {
      setVisibleCodes((prev) => ({ ...prev, [id]: true }));
      return;
    }
    setRevealingCardId(id);
    try {
      const { ok, data } = await revealWebsiteGiftCardCode({
        subdomain,
        giftCardId: id,
        businessId,
        branchId,
      });
      if (!ok || !data?.formattedCode) {
        showSnackbar(data?.message || translations.servererror, "info");
        return;
      }
      setRevealedCodes((prev) => ({ ...prev, [id]: data.formattedCode }));
      setVisibleCodes((prev) => ({ ...prev, [id]: true }));
    } finally {
      setRevealingCardId(null);
    }
  };

  const giftCardsEnabled = Boolean(configData?.giftCardsEnabled);
  const presets = Array.isArray(configData?.config?.presetAmounts) && configData.config.presetAmounts.length > 0
    ? configData.config.presetAmounts
    : [25, 50, 100, 200];
  const gateways = extractGatewayList(configData?.paymentGateways);
  const gatewayOptions = gateways.map((g) => ({
    ...g,
    displayLabel: translations[String(g.id || "").toLowerCase()] || g.name || g.id,
  }));
  const myCards = Array.isArray(myData?.giftCards) ? myData.giftCards : [];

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
          <LoadingSpinner type="giftcards" showBreadcrumb={false} />
        ) : !giftCardsEnabled ? (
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
                className={`gc-tab-btn ${activeTab === "cards" ? "active" : ""}`}
                onClick={() => setActiveTab("cards")}
              >
                <RedeemIcon fontSize="small" />
                <span>{translations.gcissuedcards}</span>
              </button>
            </div>

            {activeTab === "buy" && giftCardsEnabled && (
              <div className="gc-card-panel">
                <form onSubmit={handleBuySubmit} className="gc-buy-form" noValidate>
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
                          onClick={() => {
                            setAmount(String(p));
                            setAmountError("");
                          }}
                        >
                          {fmt(p)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {(configData?.config?.allowCustomAmount !== false || gateways.length > 0) && (
                    <div className="gc-form-grid">
                      {configData?.config?.allowCustomAmount !== false && (
                        <div className="form-group">
                          <label className="form-label" htmlFor="gc-amount-input">
                            {translations.enteramount} <span className="req">*</span>
                          </label>
                          <div className={`input-field-wrap ${amountError ? "has-error" : ""}`}>
                            <PaymentOutlinedIcon className="field-icon" />
                            <input
                              id="gc-amount-input"
                              type="number"
                              className="text-input"
                              step="0.01"
                              placeholder={translations.enteramount}
                              value={amount}
                              onChange={(e) => {
                                const nextVal = e.target.value;
                                setAmount(nextVal);
                                if (amountError) {
                                  setAmountError(validateGiftCardAmount(nextVal));
                                }
                              }}
                              onBlur={() => setAmountError(validateGiftCardAmount(amount))}
                            />
                          </div>
                          {amountError && <span className="field-error-msg">{amountError}</span>}
                        </div>
                      )}
                      {gateways.length > 0 && (
                        <div className="form-group">
                          <div className={providerError ? "dropdown-wrap has-error" : "dropdown-wrap"}>
                            <Dropdown
                              id="gc-payment-gateway-dropdown"
                              label={translations.paymentmethod}
                              required={true}
                              placeholder={translations.selectpaymentprovider}
                              options={gatewayOptions}
                              labelKey="displayLabel"
                              valueKey="id"
                              selectedValue={selectedProvider}
                              onValueChange={(val) => {
                                setSelectedProvider(val);
                                if (providerError) setProviderError("");
                              }}
                              showSearch={gateways.length > 4}
                            />
                          </div>
                          {providerError && <span className="field-error-msg">{providerError}</span>}
                        </div>
                      )}
                    </div>
                  )}

                  {gateways.length === 0 && (
                    <p className="gc-gateway-warning">{translations.nogatewayconfigured}</p>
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
                          <span>
                            {`${translations.gcissuecard} (${fmt(
                              Number.isFinite(Number(amount)) && Number(amount) > 0 ? Number(amount) : 0
                            )})`}
                          </span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              </div>
            )}

            {activeTab === "cards" && giftCardsEnabled && (
              <div className="gc-sections-stack">
                {myCards.length === 0 ? (
                  <div className="giftcards-empty-state">
                    <div className="empty-icon-wrap">
                      <CardGiftcardIcon className="empty-icon" />
                    </div>
                    <h2 className="empty-title">{translations.gcissuedcards}</h2>
                    <p className="empty-subtitle">{translations.norecordsfound}</p>
                    <button
                      type="button"
                      className="empty-add-btn"
                      onClick={() => setActiveTab("buy")}
                    >
                      <CardGiftcardIcon fontSize="small" />
                      <span>{translations.gcissuecard}</span>
                    </button>
                  </div>
                ) : (
                  <div className="gc-card-panel">
                    <h3 className="gc-section-title">
                      <CardGiftcardIcon fontSize="small" className="gc-title-icon" />
                      <span>{translations.gcissuedcards}</span>
                    </h3>
                    <div className="gc-cards-gallery">
                      {myCards.map((c) => {
                        const cardCurr = String(c.currency || "").trim().toUpperCase();
                        const isDifferentBranchCurr =
                          Boolean(cardCurr) &&
                          Boolean(activeCurrencyCode) &&
                          cardCurr !== activeCurrencyCode;
                        const formattedBal = formatCardPrice(
                          c.currentBalance || 0,
                          c,
                          selectedBranch || configData?.currencyDetails
                        );
                        return (
                          <div
                            key={c._id || c.giftCardId}
                            className="gc-saved-card"
                            role="button"
                            tabIndex={0}
                            onClick={() => setQrModalCard(c)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setQrModalCard(c);
                              }
                            }}
                          >
                            <div className="gc-saved-card-head">
                              <div className="gc-saved-code">
                                {visibleCodes[c.giftCardId] && revealedCodes[c.giftCardId]
                                  ? revealedCodes[c.giftCardId]
                                  : c.maskedCode}
                              </div>
                              <div className="gc-saved-actions">
                                {c.canRevealCode && (
                                  <button
                                    type="button"
                                    className="gc-icon-btn"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleToggleReveal(c);
                                    }}
                                    disabled={revealingCardId === c.giftCardId}
                                    aria-label={visibleCodes[c.giftCardId] ? translations.hide : translations.show}
                                  >
                                    {revealingCardId === c.giftCardId ? (
                                      <CircularProgress size={14} />
                                    ) : visibleCodes[c.giftCardId] ? (
                                      <VisibilityOffOutlinedIcon fontSize="small" />
                                    ) : (
                                      <VisibilityOutlinedIcon fontSize="small" />
                                    )}
                                  </button>
                                )}
                                {visibleCodes[c.giftCardId] && revealedCodes[c.giftCardId] && (
                                  <button
                                    type="button"
                                    className="gc-icon-btn"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      navigator.clipboard?.writeText(revealedCodes[c.giftCardId]);
                                      showSnackbar(translations.copied, "success");
                                    }}
                                    aria-label={translations.copy}
                                  >
                                    <ContentCopyIcon fontSize="small" />
                                  </button>
                                )}
                                {c.qrCodeDataUrl && (
                                  <button
                                    type="button"
                                    className="gc-icon-btn qr"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setQrModalCard(c);
                                    }}
                                    aria-label="QR"
                                  >
                                    <QrCode2Icon fontSize="small" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <div>{translations.currentbalance}: <strong>{formattedBal}</strong></div>
                            {c.issuedBranchName ? (
                              <small className="gc-saved-meta">
                                {translations.branch}: <strong>{c.issuedBranchName}</strong>
                              </small>
                            ) : null}
                            <small className="gc-saved-meta">
                              {translations.expirydate}:{" "}
                              <strong>{formatGiftCardExpiry(c.expiresAt, translations, dateTimeSettings)}</strong>
                            </small>
                            <small className="gc-saved-status">
                              {translations.status}:{" "}
                              {translations[String(c.status || "").toLowerCase().replace(/_/g, "")] || c.status}
                            </small>
                            {isDifferentBranchCurr ? (
                              <div className="gc-branch-mismatch-note">
                                {`${cardCurr} ${translations.branchesonly}`}
                              </div>
                            ) : null}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>

      {qrModalCard && (() => {
        const cardCurrConfig = qrModalCard;
        const fallbackCurr = selectedBranch || configData?.currencyDetails;
        const modalDisplayCode =
          visibleCodes[qrModalCard.giftCardId] && revealedCodes[qrModalCard.giftCardId]
            ? revealedCodes[qrModalCard.giftCardId]
            : (qrModalCard.maskedCode || "-");
        const isCodeRevealed = Boolean(
          visibleCodes[qrModalCard.giftCardId] && revealedCodes[qrModalCard.giftCardId]
        );
        const statusTone = getGiftCardStatusTone(qrModalCard.status);
        const statusLabel = formatGiftCardStatus(qrModalCard.status, translations);
        const issuedDateText = qrModalCard.createdAt
          ? formatMembershipDateValue(qrModalCard.createdAt, dateTimeSettings, false)
          : "";
        const totalRedeemed = Number(qrModalCard.totalRedeemed || 0);
        const metaRows = [
          ...(qrModalCard.issuedBranchName
            ? [{
              key: "branch",
              Icon: StorefrontOutlinedIcon,
              label: translations.branch,
              value: qrModalCard.issuedBranchName,
            }]
            : []),
          ...(issuedDateText
            ? [{
              key: "issued",
              Icon: EventAvailableOutlinedIcon,
              label: translations.gcissueddate,
              value: issuedDateText,
            }]
            : []),
          {
            key: "expiry",
            Icon: EventOutlinedIcon,
            label: translations.expirydate,
            value: formatGiftCardExpiry(qrModalCard.expiresAt, translations, dateTimeSettings),
          },
          ...(qrModalCard.paymentMethod
            ? [{
              key: "paymentMethod",
              Icon: CreditCardOutlinedIcon,
              label: translations.paymentmethod,
              value: formatGiftCardPaymentMethod(qrModalCard.paymentMethod, translations),
            }]
            : []),
        ];

        return (
          <div
            className="gc-qr-modal-backdrop"
            role="presentation"
            onClick={() => setQrModalCard(null)}
          >
            <div
              className="gc-qr-modal"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="gc-qr-hero">
                <div className="gc-qr-hero-top">
                  <span className="gc-qr-brand-name">
                    {qrModalCard.businessname || business?.businessname || qrModalCard.issuedBranchName || translations.giftcards}
                  </span>
                  <div className="gc-qr-hero-top-actions">
                    <span className="gc-qr-hero-badge">
                      <CardGiftcardIcon fontSize="inherit" />
                      <span>{statusLabel}</span>
                    </span>
                    <button
                      type="button"
                      className="gc-qr-close-btn"
                      onClick={() => setQrModalCard(null)}
                      aria-label={translations.close}
                    >
                      <CloseIcon fontSize="small" />
                    </button>
                  </div>
                </div>

                <div className="gc-qr-balance-caption">{translations.currentbalance}</div>
                <div className="gc-qr-balance-big">
                  {formatCardPrice(qrModalCard.currentBalance || 0, cardCurrConfig, fallbackCurr)}
                </div>

                <div className="gc-qr-code-bar">
                  <span className="gc-qr-code-pill">
                    <ConfirmationNumberOutlinedIcon fontSize="inherit" />
                    <span>{modalDisplayCode}</span>
                  </span>
                  {qrModalCard.canRevealCode && (
                    <button
                      type="button"
                      className="gc-qr-hero-icon-btn"
                      onClick={() => handleToggleReveal(qrModalCard)}
                      disabled={revealingCardId === qrModalCard.giftCardId}
                      aria-label={isCodeRevealed ? translations.hide : translations.show}
                    >
                      {revealingCardId === qrModalCard.giftCardId ? (
                        <CircularProgress size={14} color="inherit" />
                      ) : isCodeRevealed ? (
                        <VisibilityOffOutlinedIcon fontSize="small" />
                      ) : (
                        <VisibilityOutlinedIcon fontSize="small" />
                      )}
                    </button>
                  )}
                  {isCodeRevealed && (
                    <button
                      type="button"
                      className="gc-qr-hero-icon-btn"
                      onClick={() => {
                        navigator.clipboard?.writeText(revealedCodes[qrModalCard.giftCardId]);
                        showSnackbar(translations.copied, "success");
                      }}
                      aria-label={translations.copy}
                    >
                      <ContentCopyIcon fontSize="small" />
                    </button>
                  )}
                </div>
              </div>

              <div className="gc-qr-modal-scroll">
                <div className="gc-qr-section-card">
                  <div className="gc-qr-section-head">
                    <span className="gc-qr-section-icon">
                      <QrCode2Icon fontSize="small" />
                    </span>
                    <span className="gc-qr-section-title">{modalDisplayCode}</span>
                  </div>
                  <div className="gc-qr-frame">
                    {qrModalCard.qrCodeDataUrl ? (
                      <img
                        src={qrModalCard.qrCodeDataUrl}
                        alt={qrModalCard.maskedCode || translations.giftcards}
                        className="gc-qr-modal-img"
                      />
                    ) : (
                      <QrCode2Icon className="gc-qr-placeholder-icon" />
                    )}
                  </div>
                </div>

                <div className="gc-qr-section-card">
                  <div className="gc-qr-details-head">
                    <div className="gc-qr-section-head-left">
                      <span className="gc-qr-section-icon">
                        <ReceiptLongOutlinedIcon fontSize="small" />
                      </span>
                      <span className="gc-qr-section-title">{translations.giftcarddetails}</span>
                    </div>
                    <span className={`gc-qr-status-pill ${statusTone}`}>{statusLabel}</span>
                  </div>

                  <div className="gc-qr-balance-highlight">
                    <div className="gc-qr-balance-hl-left">
                      <span className="gc-qr-hl-icon">
                        <AccountBalanceWalletOutlinedIcon fontSize="small" />
                      </span>
                      <span className="gc-qr-hl-label">{translations.currentbalance}</span>
                    </div>
                    <strong className="gc-qr-hl-value">
                      {formatCardPrice(qrModalCard.currentBalance || 0, cardCurrConfig, fallbackCurr)}
                    </strong>
                  </div>

                  <div className="gc-qr-amount-tiles">
                    <div className="gc-qr-amount-tile">
                      <div className="gc-qr-tile-top">
                        <PaymentOutlinedIcon fontSize="inherit" />
                        <span>{translations.gcinitialamount}</span>
                      </div>
                      <strong className="gc-qr-tile-val">
                        {formatCardPrice(qrModalCard.initialAmount || 0, cardCurrConfig, fallbackCurr)}
                      </strong>
                    </div>
                    <div className="gc-qr-amount-tile">
                      <div className="gc-qr-tile-top">
                        <RedeemIcon fontSize="inherit" />
                        <span>{translations.gcredeemedamount}</span>
                      </div>
                      <strong className="gc-qr-tile-val">
                        {formatCardPrice(totalRedeemed, cardCurrConfig, fallbackCurr)}
                      </strong>
                    </div>
                  </div>

                  <div className="gc-qr-meta-list">
                    {metaRows.map((row) => {
                      const RowIcon = row.Icon;
                      return (
                        <div key={row.key} className="gc-qr-meta-row">
                          <span className="gc-qr-meta-icon">
                            <RowIcon fontSize="small" />
                          </span>
                          <span className="gc-qr-meta-label">{row.label}</span>
                          <strong className="gc-qr-meta-val">{row.value}</strong>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};

export default GiftCardsPage;
