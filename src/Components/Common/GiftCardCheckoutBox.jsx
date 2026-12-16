import { useEffect, useMemo, useState } from "react";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import CloseIcon from "@mui/icons-material/Close";
import { useLanguage } from "../../Context/useLanguage.js";
import { checkWebsiteGiftCardBalance, fetchMyGiftCards } from "../../utils/giftCardService.js";
import { formatPriceFromBranch } from "../../utils/formatCurrency.js";

const roundMoney = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;

const GiftCardCheckoutBox = ({
  giftCardsEnabled = false,
  subdomain = "",
  businessId = null,
  branchId = null,
  selectedBranch = null,
  grandTotal = 0,
  appliedGiftCards = [],
  onUpdateGiftCards,
  disabled = false,
  showSnackbar,
}) => {
  const { translations = {} } = useLanguage();
  const [savedCards, setSavedCards] = useState([]);
  const [codeInput, setCodeInput] = useState("");
  const [pinInput, setPinInput] = useState("");
  const [pendingSavedCard, setPendingSavedCard] = useState(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    if (!giftCardsEnabled) return undefined;
    const tokenKey = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
    const token = typeof localStorage !== "undefined" && tokenKey ? localStorage.getItem(tokenKey) : null;
    if (!token) return undefined;

    let cancelled = false;
    fetchMyGiftCards({ subdomain, branchId }).then((res) => {
      if (cancelled || !res) return;
      const targetCurr = String(selectedBranch?.currency || "").trim().toUpperCase();
      setSavedCards(
        (res.giftCards || []).filter((c) => {
          if (c.status !== "active" || Number(c.currentBalance || 0) <= 0) return false;
          const cardCurr = String(c.currency || "").trim().toUpperCase();
          return !targetCurr || !cardCurr || cardCurr === targetCurr;
        })
      );
    });
    return () => {
      cancelled = true;
    };
  }, [giftCardsEnabled, subdomain, branchId, selectedBranch?.currency]);

  const giftCardTotal = useMemo(
    () => roundMoney(appliedGiftCards.reduce((sum, c) => sum + Math.max(0, Number(c.amount || 0)), 0)),
    [appliedGiftCards]
  );
  const afterGiftCardDue = roundMoney(Math.max(0, Number(grandTotal || 0) - giftCardTotal));

  if (!giftCardsEnabled) return null;

  const applyCardEntry = (gc, rawCode = "", pin = "") => {
    const avail = Number(gc.currentBalance || 0);
    if (avail <= 0) {
      showSnackbar?.(translations.gczerobalance, "warning");
      return;
    }
    if (appliedGiftCards.some((x) => Number(x.giftCardId) === Number(gc.giftCardId))) {
      showSnackbar?.(translations.gcalreadyapplied, "info");
      return;
    }
    const amt = roundMoney(Math.min(avail, afterGiftCardDue));
    onUpdateGiftCards?.([
      ...appliedGiftCards,
      {
        giftCardId: gc.giftCardId,
        maskedCode: gc.maskedCode,
        code: rawCode || undefined,
        qrToken: gc.qrToken || undefined,
        pin: pin || undefined,
        availableBalance: avail,
        amount: amt,
      },
    ]);
  };

  const handleSavedCardPress = async (sc) => {
    if (disabled || checking || afterGiftCardDue <= 0) return;
    setChecking(true);
    try {
      const { ok, data } = await checkWebsiteGiftCardBalance({
        subdomain,
        businessId,
        branchId,
        giftCardId: sc.giftCardId,
        qrToken: sc.qrToken || "",
        pin: pinInput.trim(),
      });
      if (!ok || !data?.giftCard) {
        setPendingSavedCard(sc);
        showSnackbar?.(data?.message || translations.servererror, "info");
        return;
      }
      setPendingSavedCard(null);
      applyCardEntry(data.giftCard, sc.qrToken || "", pinInput.trim());
      setPinInput("");
    } finally {
      setChecking(false);
    }
  };

  const handleCheckAddCode = async () => {
    const code = codeInput.trim();
    if (!code && pendingSavedCard) {
      await handleSavedCardPress(pendingSavedCard);
      return;
    }
    if (!code) {
      showSnackbar?.(translations.gcentercoderequired, "warning");
      return;
    }
    setChecking(true);
    try {
      const { ok, data } = await checkWebsiteGiftCardBalance({
        subdomain,
        businessId,
        branchId,
        code,
        pin: pinInput.trim(),
      });
      if (!ok || !data?.giftCard) {
        showSnackbar?.(data?.message || translations.servererror, "error");
        return;
      }
      setPendingSavedCard(null);
      applyCardEntry(data.giftCard, code, pinInput.trim());
      setCodeInput("");
      setPinInput("");
    } finally {
      setChecking(false);
    }
  };

  const handleRemoveCard = (giftCardId) => {
    onUpdateGiftCards?.(appliedGiftCards.filter((c) => Number(c.giftCardId) !== Number(giftCardId)));
  };

  const handleCardAmountChange = (giftCardId, val) => {
    const num = Math.max(0, Number(val || 0));
    const nextCards = appliedGiftCards.map((c) => {
      if (Number(c.giftCardId) !== Number(giftCardId)) return c;
      const others = appliedGiftCards
        .filter((x) => Number(x.giftCardId) !== Number(giftCardId))
        .reduce((s, x) => s + Number(x.amount || 0), 0);
      const maxThis = Math.min(Number(c.availableBalance || 0), Math.max(0, Number(grandTotal || 0) - others));
      return { ...c, amount: roundMoney(Math.min(num, maxThis)) };
    });
    onUpdateGiftCards?.(nextCards);
  };

  return (
    <div className="gc-wallet-checkout-box">
      <div className="gc-box-head">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <CardGiftcardIcon fontSize="small" />
          {translations.giftcards}
        </span>
      </div>

      {savedCards.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {savedCards.map((sc) => {
            const isApplied = appliedGiftCards.some((x) => Number(x.giftCardId) === Number(sc.giftCardId));
            const isPendingPin = pendingSavedCard && Number(pendingSavedCard.giftCardId) === Number(sc.giftCardId);
            return (
              <button
                key={sc.giftCardId}
                type="button"
                disabled={disabled || isApplied || checking || afterGiftCardDue <= 0}
                onClick={() => handleSavedCardPress(sc)}
                style={{
                  padding: "5px 10px",
                  borderRadius: 999,
                  border: "1px solid var(--primary-color, #028802)",
                  background: isApplied || isPendingPin ? "var(--primary-color, #028802)" : "#fff",
                  color: isApplied || isPendingPin ? "#fff" : "var(--primary-color, #028802)",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {sc.maskedCode} ({formatPriceFromBranch(sc.currentBalance, selectedBranch)})
              </button>
            );
          })}
        </div>
      )}

      <div className="gc-input-row">
        <input
          type="text"
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value)}
          placeholder={translations.gcapplyplaceholder}
          disabled={disabled || checking}
        />
        <input
          type="password"
          maxLength={6}
          style={{ maxWidth: 92 }}
          value={pinInput}
          onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ""))}
          placeholder={translations.gcpin}
          disabled={disabled || checking}
        />
        <button
          type="button"
          onClick={handleCheckAddCode}
          disabled={disabled || checking || afterGiftCardDue <= 0}
        >
          {checking ? "..." : translations.apply}
        </button>
      </div>

      {appliedGiftCards.map((gc) => (
        <div key={gc.giftCardId} className="gc-applied-item">
          <span>
            <strong>{gc.maskedCode}</strong> ({formatPriceFromBranch(gc.availableBalance, selectedBranch)})
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
            <input
              type="number"
              min="0"
              step="0.01"
              value={gc.amount}
              onChange={(e) => handleCardAmountChange(gc.giftCardId, e.target.value)}
              disabled={disabled}
              style={{ width: 80, padding: "4px 6px", border: "1px solid #cbd5e1", borderRadius: 6 }}
            />
            <button
              type="button"
              onClick={() => handleRemoveCard(gc.giftCardId)}
              style={{ border: "none", background: "transparent", cursor: "pointer" }}
            >
              <CloseIcon fontSize="small" />
            </button>
          </span>
        </div>
      ))}

      {giftCardTotal > 0 && (
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 13.5, color: "var(--primary-color, #028802)" }}>
          <span>{translations.posremainingtopay}</span>
          <span>{formatPriceFromBranch(afterGiftCardDue, selectedBranch)}</span>
        </div>
      )}
    </div>
  );
};

export default GiftCardCheckoutBox;
