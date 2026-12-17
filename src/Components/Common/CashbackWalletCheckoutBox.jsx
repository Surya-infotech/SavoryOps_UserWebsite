import { useEffect, useState } from "react";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import { useLanguage } from "../../Context/useLanguage.js";
import { fetchMyCashbackWallet } from "../../utils/cashbackService.js";
import { formatPriceFromBranch } from "../../utils/formatCurrency.js";
import "../../Scss/Components/cashbackcheckout.scss";

const roundMoney = (v) => Math.round((Number(v || 0) + Number.EPSILON) * 100) / 100;

const CashbackWalletCheckoutBox = ({
  cashbackEnabled = false,
  subdomain = "",
  branchId = null,
  selectedBranch = null,
  dueAfterGiftCard = 0,
  walletAmountUsed = 0,
  onUpdateWallet,
  disabled = false,
}) => {
  const { translations = {} } = useLanguage();
  const [walletAccount, setWalletAccount] = useState(null);

  useEffect(() => {
    if (!cashbackEnabled) return undefined;
    const tokenKey = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
    const token = typeof localStorage !== "undefined" && tokenKey ? localStorage.getItem(tokenKey) : null;
    if (!token) return undefined;

    let cancelled = false;
    fetchMyCashbackWallet({ subdomain, branchId }).then((res) => {
      if (cancelled || !res) return;
      setWalletAccount(res.walletAccount || null);
    });
    return () => {
      cancelled = true;
    };
  }, [cashbackEnabled, subdomain, branchId, selectedBranch?.currency]);

  const availableWallet = Number(walletAccount?.availableBalance || 0);
  if (!cashbackEnabled || availableWallet <= 0) return null;

  const afterGiftCardDue = roundMoney(Math.max(0, Number(dueAfterGiftCard || 0)));
  const effectiveWallet = roundMoney(Math.min(afterGiftCardDue, Math.max(0, Number(walletAmountUsed || 0))));
  const remainingDue = roundMoney(Math.max(0, afterGiftCardDue - effectiveWallet));

  const handleToggleWallet = (checked) => {
    const nextWallet = checked ? roundMoney(Math.min(availableWallet, afterGiftCardDue)) : 0;
    onUpdateWallet?.(nextWallet);
  };

  return (
    <div className="cashback-checkout-box">
      <div className="cb-box-head">
        <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
          <AccountBalanceWalletOutlinedIcon fontSize="small" />
          {translations.cashback}
        </span>
      </div>

      <div className="cb-applied-item">
        <label style={{ display: "flex", alignItems: "center", gap: 8, margin: 0, cursor: "pointer" }}>
          <input
            type="checkbox"
            checked={effectiveWallet > 0}
            onChange={(e) => handleToggleWallet(e.target.checked)}
            disabled={disabled || (afterGiftCardDue <= 0 && effectiveWallet <= 0)}
          />
          <span>
            <strong>{translations.cbusewalletbalance}</strong> ({formatPriceFromBranch(availableWallet, selectedBranch)})
          </span>
        </label>
        {effectiveWallet > 0 && (
          <input
            type="number"
            min="0"
            step="0.01"
            value={effectiveWallet}
            onChange={(e) =>
              onUpdateWallet?.(
                roundMoney(
                  Math.min(Math.max(0, Number(e.target.value || 0)), availableWallet, afterGiftCardDue)
                )
              )
            }
            disabled={disabled}
            style={{ width: 85, padding: "4px 6px", border: "1px solid #cbd5e1", borderRadius: 6 }}
          />
        )}
      </div>

      {effectiveWallet > 0 && (
        <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700, fontSize: 13.5, color: "var(--primary-color, #028802)" }}>
          <span>{translations.posremainingtopay}</span>
          <span>{formatPriceFromBranch(remainingDue, selectedBranch)}</span>
        </div>
      )}
    </div>
  );
};

export default CashbackWalletCheckoutBox;
