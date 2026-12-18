import { useEffect, useMemo, useState } from "react";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
import CloseIcon from "@mui/icons-material/Close";
import { useLanguage } from "../../Context/useLanguage.js";
import { checkWebsiteGiftCardBalance, fetchMyGiftCards } from "../../utils/giftCardService.js";
import { formatCardPrice, formatPriceFromBranch } from "../../utils/formatCurrency.js";
import "../../Scss/Components/giftcardcheckout.scss";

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
  const hasAppliedCard = appliedGiftCards.length >= 1;

  if (!giftCardsEnabled || (savedCards.length === 0 && appliedGiftCards.length === 0)) return null;

  const applyCardEntry = (gc, rawCode = "") => {
    const avail = Number(gc.currentBalance || 0);
    if (avail <= 0) {
      showSnackbar?.(translations.gczerobalance, "warning");
      return;
    }
    if (appliedGiftCards.some((x) => Number(x.giftCardId) === Number(gc.giftCardId))) {
      showSnackbar?.(translations.gcalreadyapplied, "info");
      return;
    }
    if (hasAppliedCard) {
      return;
    }
    const amt = roundMoney(Math.min(avail, afterGiftCardDue));
    onUpdateGiftCards?.([
      {
        giftCardId: gc.giftCardId,
        maskedCode: gc.maskedCode,
        code: rawCode || undefined,
        qrToken: gc.qrToken || undefined,
        availableBalance: avail,
        amount: amt,
      },
    ]);
  };

  const handleSavedCardPress = async (sc) => {
    if (disabled || checking || hasAppliedCard || afterGiftCardDue <= 0) return;
    setChecking(true);
    try {
      const { ok, data } = await checkWebsiteGiftCardBalance({
        subdomain,
        businessId,
        branchId,
        giftCardId: sc.giftCardId,
        qrToken: sc.qrToken || "",
        validateCurrency: true,
      });
      const gcStatus = String(data?.giftCard?.status || "active").trim().toLowerCase();
      if (!ok || data?.valid === false || !data?.giftCard || gcStatus !== "active") {
        showSnackbar?.(data?.message || translations[gcStatus] || translations.servererror, "error");
        return;
      }
      applyCardEntry(data.giftCard, sc.qrToken || "");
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
    <div className="giftcard-checkout-box">
      <div className="gc-box-head">
        <span className="gc-head-label">
          <CardGiftcardIcon fontSize="small" className="gc-head-icon" />
          <span>{translations.giftcards}</span>
        </span>
      </div>

      {savedCards.length > 0 && (
        <div className="gc-saved-chips">
          {savedCards.map((sc) => {
            const isApplied = appliedGiftCards.some((x) => Number(x.giftCardId) === Number(sc.giftCardId));
            return (
              <button
                key={sc.giftCardId}
                type="button"
                className={`gc-saved-chip ${isApplied ? "is-applied" : ""}`.trim()}
                disabled={disabled || isApplied || hasAppliedCard || checking || afterGiftCardDue <= 0}
                onClick={() => handleSavedCardPress(sc)}
              >
                {sc.maskedCode} ({formatCardPrice(sc.currentBalance, sc, selectedBranch)})
              </button>
            );
          })}
        </div>
      )}

      {appliedGiftCards.map((gc) => (
        <div key={gc.giftCardId} className="gc-applied-item">
          <div className="gc-applied-info">
            <strong className="gc-applied-code">{gc.maskedCode}</strong>
            <span className="gc-applied-avail">
              ({formatPriceFromBranch(gc.availableBalance, selectedBranch)})
            </span>
          </div>
          <div className="gc-applied-actions">
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              className="gc-amount-input"
              value={gc.amount}
              onKeyDown={(e) => {
                if (["e", "E", "+", "-"].includes(e.key)) {
                  e.preventDefault();
                }
              }}
              onChange={(e) => handleCardAmountChange(gc.giftCardId, e.target.value)}
              disabled={disabled}
              aria-label={translations.amount}
            />
            <button
              type="button"
              className="gc-remove-btn"
              onClick={() => handleRemoveCard(gc.giftCardId)}
              disabled={disabled}
              aria-label={translations.remove}
              title={translations.remove}
            >
              <CloseIcon fontSize="small" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default GiftCardCheckoutBox;
