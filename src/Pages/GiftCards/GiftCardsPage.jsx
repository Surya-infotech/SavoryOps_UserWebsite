import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import PhoneInput from "react-phone-number-input";
import "react-phone-number-input/style.css";
import CustomCountrySelect from "../../Components/Common/CustomCountrySelect.jsx";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import RedeemIcon from "@mui/icons-material/Redeem";
import ContentCopyIcon from "@mui/icons-material/ContentCopy";
import RestaurantMenuIcon from "@mui/icons-material/RestaurantMenu";
import PaymentOutlinedIcon from "@mui/icons-material/PaymentOutlined";
import PersonOutlineOutlinedIcon from "@mui/icons-material/PersonOutlineOutlined";
import EmailOutlinedIcon from "@mui/icons-material/EmailOutlined";
import NotesOutlinedIcon from "@mui/icons-material/NotesOutlined";
import ConfirmationNumberOutlinedIcon from "@mui/icons-material/ConfirmationNumberOutlined";
import QrCode2Icon from "@mui/icons-material/QrCode2";
import VisibilityOutlinedIcon from "@mui/icons-material/VisibilityOutlined";
import VisibilityOffOutlinedIcon from "@mui/icons-material/VisibilityOffOutlined";
import CloseIcon from "@mui/icons-material/Close";
import CircularProgress from "@mui/material/CircularProgress";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import CustomDatePicker from "../../Components/Common/CustomDatePicker.jsx";
import Dropdown from "../../Components/Dropdown/Dropdown.jsx";
import LoadingSpinner from "../Custom/LoadingSpinner.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import { getWebsiteSubdomain, useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { getActiveBranch, formatCardPrice, formatPriceFromBranch } from "../../utils/formatCurrency.js";
import { loadRazorpayCheckoutScript } from "../../utils/loadRazorpayScript.js";
import { formatMembershipDateValue } from "../../utils/membershipService.js";
import {
  checkWebsiteGiftCardBalance,
  claimWebsiteGiftCard,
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

const GiftCardsPage = () => {
  const { translations = {}, isRtl } = useLanguage();
  const { showSnackbar } = useSnackbar();
  const { business } = useWebsiteStatus();
  const navigate = useNavigate();
  const location = useLocation();

  const [selectedBranch, setSelectedBranch] = useState(getActiveBranch);
  const [dateTimeSettings, setDateTimeSettings] = useState(() => ({
    dateFormat: (typeof localStorage !== "undefined" && localStorage.getItem("DateFormat")) || "DD/MM/YYYY",
    timeFormat: (typeof localStorage !== "undefined" && localStorage.getItem("TimeFormat")) || "hh:mm A",
    timeZone: (typeof localStorage !== "undefined" && localStorage.getItem("TimeZone")) || "Asia/Kolkata",
  }));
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
  const [activeTab, setActiveTab] = useState("buy"); // "buy" | "claim"

  // Buy Form State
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
  const [checkingBalance, setCheckingBalance] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [checkedCard, setCheckedCard] = useState(null);
  const [revealedCodes, setRevealedCodes] = useState({});
  const [visibleCodes, setVisibleCodes] = useState({});
  const [revealingCardId, setRevealingCardId] = useState(null);
  const [qrModalCard, setQrModalCard] = useState(null);

  const applyFetchedData = useCallback((cfg, my) => {
    setConfigData(cfg);
    setMyData(my);
    const presets = Array.isArray(cfg?.config?.presetAmounts) ? cfg.config.presetAmounts : [];
    setAmount(presets.length > 0 ? String(presets[0]) : "50");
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
        setCheckedCard(null);
        setPurchasedCard(null);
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
    const syncDateTime = (e) => {
      const d = e?.detail;
      if (d && (d.dateFormat || d.timeFormat || d.timezone || d.timeZone)) {
        setDateTimeSettings((prev) => ({
          dateFormat: d.dateFormat || prev.dateFormat,
          timeFormat: d.timeFormat || prev.timeFormat,
          timeZone: d.timezone || d.timeZone || prev.timeZone,
        }));
      } else if (typeof localStorage !== "undefined") {
        setDateTimeSettings({
          dateFormat: localStorage.getItem("DateFormat") || "DD/MM/YYYY",
          timeFormat: localStorage.getItem("TimeFormat") || "hh:mm A",
          timeZone: localStorage.getItem("TimeZone") || "Asia/Kolkata",
        });
      }
    };
    window.addEventListener("customerAuthChange", syncAuth);
    window.addEventListener("storage", syncAuth);
    window.addEventListener("dateTimeSettingsChange", syncDateTime);
    window.addEventListener("storage", syncDateTime);
    return () => {
      window.removeEventListener("branchChange", handleBranchChange);
      window.removeEventListener("branchesLoaded", handleBranchesLoaded);
      window.removeEventListener("customerAuthChange", syncAuth);
      window.removeEventListener("storage", syncAuth);
      window.removeEventListener("dateTimeSettingsChange", syncDateTime);
      window.removeEventListener("storage", syncDateTime);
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
  const activeCurrencyCode = String(
    selectedBranch?.currency || configData?.currencyDetails?.currency || ""
  )
    .trim()
    .toUpperCase();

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
    const raw = claimCode.trim();
    if (!raw) {
      showSnackbar(translations.gcentercoderequired, "warning");
      return;
    }
    const isQrToken = raw.startsWith("GC1.");
    setCheckingBalance(true);
    try {
      const { ok, data } = await checkWebsiteGiftCardBalance({
        subdomain,
        businessId,
        branchId,
        ...(isQrToken ? { qrToken: raw } : { code: raw }),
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
    const raw = claimCode.trim();
    if (!raw) {
      showSnackbar(translations.gcentercoderequired, "warning");
      return;
    }
    const isQrToken = raw.startsWith("GC1.");
    setClaiming(true);
    try {
      const { ok, data } = await claimWebsiteGiftCard({
        subdomain,
        businessId,
        branchId,
        ...(isQrToken ? { qrToken: raw } : { code: raw }),
      });
      if (!ok) {
        showSnackbar(data?.message || translations.servererror, "error");
        return;
      }
      showSnackbar(translations.updatedsuccessfully, "success");
      setClaimCode("");
      setCheckedCard(null);
      loadAll();
    } finally {
      setClaiming(false);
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
                className={`gc-tab-btn ${activeTab === "claim" ? "active" : ""}`}
                onClick={() => setActiveTab("claim")}
              >
                <RedeemIcon fontSize="small" />
                <span>{translations.gccheckbalance}</span>
              </button>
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
                      {translations.currentbalance}:{" "}
                      <strong>
                        {formatCardPrice(
                          purchasedCard.card?.currentBalance || 0,
                          purchasedCard.card,
                          selectedBranch || configData?.currencyDetails
                        )}
                      </strong>
                    </div>
                  </div>
                )}

                <form onSubmit={handleBuySubmit} className="gc-buy-form">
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
                        <div className="form-group">
                          <label className="form-label" htmlFor="gc-amount-input">
                            {translations.enteramount} <span className="req">*</span>
                          </label>
                          <div className="input-field-wrap">
                            <PaymentOutlinedIcon className="field-icon" />
                            <input
                              id="gc-amount-input"
                              type="number"
                              className="text-input"
                              min={configData?.config?.minCustomAmount ?? 1}
                              max={configData?.config?.maxCustomAmount ?? 10000}
                              step="0.01"
                              placeholder={translations.enteramount}
                              value={amount}
                              onChange={(e) => setAmount(e.target.value)}
                              required
                            />
                          </div>
                        </div>
                      )}
                      {gateways.length > 0 && (
                        <div className="form-group">
                          <Dropdown
                            id="gc-payment-gateway-dropdown"
                            label={translations.paymentmethod}
                            required={true}
                            placeholder={translations.selectpaymentprovider}
                            options={gatewayOptions}
                            labelKey="displayLabel"
                            valueKey="id"
                            selectedValue={selectedProvider}
                            onValueChange={(val) => setSelectedProvider(val)}
                            showSearch={gateways.length > 4}
                          />
                        </div>
                      )}
                    </div>
                  )}

                  {gateways.length === 0 && (
                    <p className="gc-gateway-warning">{translations.nogatewayconfigured}</p>
                  )}

                  <div className="gc-recipient-toggle">
                    <button
                      type="button"
                      className={`gc-toggle-chip ${isGiftForSomeoneElse ? "selected" : ""}`}
                      onClick={() => setIsGiftForSomeoneElse((prev) => !prev)}
                      aria-pressed={isGiftForSomeoneElse}
                    >
                      <span className="chip-check-box">
                        {isGiftForSomeoneElse && <span className="chip-check-inner" />}
                      </span>
                      <span>{translations.gcgiftforsomeoneelse}</span>
                    </button>
                  </div>

                  {isGiftForSomeoneElse && (
                    <div className="gc-form-grid">
                      <div className="form-group">
                        <label className="form-label" htmlFor="gc-recipient-name">
                          {translations.gcrecipientname} <span className="req">*</span>
                        </label>
                        <div className="input-field-wrap">
                          <PersonOutlineOutlinedIcon className="field-icon" />
                          <input
                            id="gc-recipient-name"
                            type="text"
                            className="text-input"
                            placeholder={translations.gcrecipientname}
                            value={recipientName}
                            onChange={(e) => setRecipientName(e.target.value)}
                            required
                          />
                        </div>
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor="gc-recipient-email">
                          {translations.gcrecipientemail}
                        </label>
                        <div className="input-field-wrap">
                          <EmailOutlinedIcon className="field-icon" />
                          <input
                            id="gc-recipient-email"
                            type="email"
                            className="text-input"
                            placeholder={translations.gcrecipientemail}
                            value={recipientEmail}
                            onChange={(e) => setRecipientEmail(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor="gc-recipient-phone">
                          {translations.gcrecipientphone}
                        </label>
                        <div className="phone-input-wrap">
                          <PhoneInput
                            id="gc-recipient-phone"
                            name="gc_recipient_phone"
                            autoComplete="off"
                            numberInputProps={{
                              autoComplete: "off"
                            }}
                            international
                            countrySelectComponent={CustomCountrySelect}
                            defaultCountry="US"
                            value={recipientPhone}
                            onChange={(val) => setRecipientPhone(val || "")}
                            placeholder={translations.gcrecipientphone}
                            className="custom-phone-input"
                          />
                        </div>
                      </div>
                      <div className="form-group">
                        <label className="form-label" htmlFor="gc-valid-from">
                          {translations.validfrom}
                        </label>
                        <CustomDatePicker
                          id="gc-valid-from"
                          value={scheduledSendAt}
                          onChange={setScheduledSendAt}
                          placeholder={translations.validfrom}
                        />
                      </div>
                      <div className="form-group gc-field-full">
                        <label className="form-label" htmlFor="gc-personal-message">
                          {translations.gcpersonalmessage}
                        </label>
                        <div className="textarea-field-wrap">
                          <NotesOutlinedIcon className="field-icon textarea-icon" />
                          <textarea
                            id="gc-personal-message"
                            className="textarea-input"
                            placeholder={translations.gcpersonalmessage}
                            value={personalMessage}
                            onChange={(e) => setPersonalMessage(e.target.value)}
                            rows={3}
                          />
                        </div>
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
                    <div className="form-group gc-field-full">
                      <label className="form-label" htmlFor="gc-claim-code">
                        {translations.gccardcode} <span className="req">*</span>
                      </label>
                      <div className="input-field-wrap">
                        <ConfirmationNumberOutlinedIcon className="field-icon" />
                        <input
                          id="gc-claim-code"
                          type="text"
                          className="text-input"
                          value={claimCode}
                          onChange={(e) => setClaimCode(e.target.value)}
                          placeholder={translations.gcapplyplaceholder || translations.gccardcodeplaceholder}
                        />
                      </div>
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
                      <strong>{checkedCard.maskedCode}</strong>
                      {checkedCard.currency ? (
                        <span className="gc-currency-pill">{checkedCard.currency}</span>
                      ) : null}{" "}
                      — {translations.currentbalance}:{" "}
                      <strong>
                        {formatCardPrice(
                          checkedCard.currentBalance || 0,
                          checkedCard,
                          selectedBranch || configData?.currencyDetails
                        )}
                      </strong>{" "}
                      ({translations[String(checkedCard.status || "").toLowerCase().replace(/_/g, "")] || checkedCard.status})
                      {" · "}
                      {translations.expirydate}:{" "}
                      <strong>{formatGiftCardExpiry(checkedCard.expiresAt, translations, dateTimeSettings)}</strong>
                      {checkedCard.issuedBranchName ? (
                        <>
                          {" · "}
                          {translations.branch}: <strong>{checkedCard.issuedBranchName}</strong>
                        </>
                      ) : null}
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
                          <div key={c._id || c.giftCardId} className="gc-saved-card">
                            <div className="gc-saved-card-head">
                              <div className="gc-saved-code">
                                {visibleCodes[c.giftCardId] && revealedCodes[c.giftCardId]
                                  ? revealedCodes[c.giftCardId]
                                  : c.maskedCode}
                              </div>
                              <div className="gc-saved-actions">
                                {cardCurr ? (
                                  <span className="gc-currency-pill">{cardCurr}</span>
                                ) : null}
                                {c.canRevealCode && (
                                  <button
                                    type="button"
                                    className="gc-icon-btn"
                                    onClick={() => handleToggleReveal(c)}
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
                                    onClick={() => {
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
                                    onClick={() => setQrModalCard(c)}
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

      {qrModalCard && (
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
            <div className="gc-qr-modal-head">
              <strong>
                {visibleCodes[qrModalCard.giftCardId] && revealedCodes[qrModalCard.giftCardId]
                  ? revealedCodes[qrModalCard.giftCardId]
                  : qrModalCard.maskedCode}
              </strong>
              <button
                type="button"
                className="gc-icon-btn"
                onClick={() => setQrModalCard(null)}
                aria-label={translations.close}
              >
                <CloseIcon fontSize="small" />
              </button>
            </div>
            {qrModalCard.qrCodeDataUrl ? (
              <img
                src={qrModalCard.qrCodeDataUrl}
                alt={qrModalCard.maskedCode || translations.giftcards}
                className="gc-qr-modal-img"
              />
            ) : null}
            <div className="gc-qr-meta-list">
              <div className="gc-qr-meta-row">
                <span>{translations.status}</span>
                <strong>
                  {translations[String(qrModalCard.status || "").toLowerCase().replace(/_/g, "")] || qrModalCard.status}
                </strong>
              </div>
              {qrModalCard.currentBalance != null && (
                <div className="gc-qr-meta-row">
                  <span>{translations.currentbalance}</span>
                  <strong>
                    {formatCardPrice(
                      qrModalCard.currentBalance || 0,
                      qrModalCard,
                      selectedBranch || configData?.currencyDetails
                    )}
                  </strong>
                </div>
              )}
              {qrModalCard.initialAmount != null && (
                <div className="gc-qr-meta-row">
                  <span>{translations.gcinitialamount}</span>
                  <strong>
                    {formatCardPrice(
                      qrModalCard.initialAmount || 0,
                      qrModalCard,
                      selectedBranch || configData?.currencyDetails
                    )}
                  </strong>
                </div>
              )}
              {qrModalCard.issuedBranchName ? (
                <div className="gc-qr-meta-row">
                  <span>{translations.branch}</span>
                  <strong>{qrModalCard.issuedBranchName}</strong>
                </div>
              ) : null}
              <div className="gc-qr-meta-row">
                <span>{translations.expirydate}</span>
                <strong>{formatGiftCardExpiry(qrModalCard.expiresAt, translations, dateTimeSettings)}</strong>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default GiftCardsPage;
