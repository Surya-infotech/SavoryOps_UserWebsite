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
    const tokenKey = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
    const token = typeof localStorage !== "undefined" && tokenKey ? localStorage.getItem(tokenKey) : null;
    if (!cashbackEnabled || !token) {
      return undefined;
    }

    let cancelled = false;
    fetchMyCashbackWallet({ subdomain, branchId }).then((res) => {
      if (cancelled || !res) return;
      setWalletAccount(res.walletAccount || null);
    });
    return () => {
      cancelled = true;
    };
  }, [cashbackEnabled, subdomain, branchId, selectedBranch?.currency]);

  const tokenKey = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
  const hasCustomerToken = typeof localStorage !== "undefined" && tokenKey ? Boolean(localStorage.getItem(tokenKey)) : false;
  const effectiveWalletAccount = cashbackEnabled && hasCustomerToken ? walletAccount : null;
  const availableWallet = Number(effectiveWalletAccount?.availableBalance || 0);
  if (!cashbackEnabled || !hasCustomerToken || availableWallet <= 0) return null;

  const afterGiftCardDue = roundMoney(Math.max(0, Number(dueAfterGiftCard || 0)));
  const effectiveWallet = roundMoney(Math.min(afterGiftCardDue, Math.max(0, Number(walletAmountUsed || 0))));

  const handleToggleWallet = (checked) => {
    const nextWallet = checked ? roundMoney(Math.min(availableWallet, afterGiftCardDue)) : 0;
    onUpdateWallet?.(nextWallet);
  };

  return (
    <div className="cashback-checkout-box">
      <div className="cb-box-head">
        <span className="cb-head-label">
          <AccountBalanceWalletOutlinedIcon fontSize="small" className="cb-head-icon" />
          <span>{translations.cashback}</span>
        </span>
      </div>

      <div className={`cb-applied-item ${effectiveWallet > 0 ? "is-active" : ""}`.trim()}>
        <label className="cb-toggle-label">
          <input
            type="checkbox"
            className="cb-checkbox"
            checked={effectiveWallet > 0}
            onChange={(e) => handleToggleWallet(e.target.checked)}
            disabled={disabled || (afterGiftCardDue <= 0 && effectiveWallet <= 0)}
          />
          <span className="cb-toggle-text">
            <strong>{translations.cbusewalletbalance}</strong> (
            {formatPriceFromBranch(availableWallet, effectiveWalletAccount?.currencyDetails || selectedBranch)}
            )
          </span>
        </label>
        {effectiveWallet > 0 && (
          <input
            type="number"
            inputMode="decimal"
            min="0"
            step="0.01"
            className="cb-amount-input"
            value={effectiveWallet}
            onKeyDown={(e) => {
              if (["e", "E", "+", "-"].includes(e.key)) {
                e.preventDefault();
              }
            }}
            onChange={(e) =>
              onUpdateWallet?.(
                roundMoney(
                  Math.min(Math.max(0, Number(e.target.value || 0)), availableWallet, afterGiftCardDue)
                )
              )
            }
            disabled={disabled}
            aria-label={translations.amount}
          />
        )}
      </div>
    </div>
  );
};

export default CashbackWalletCheckoutBox;
