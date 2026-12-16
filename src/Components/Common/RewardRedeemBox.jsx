import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import StarsIcon from "@mui/icons-material/Stars";
import CloseIcon from "@mui/icons-material/Close";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import LoginIcon from "@mui/icons-material/Login";
import { useLanguage } from "../../Context/useLanguage.js";
import { formatPriceFromBranch } from "../../utils/formatCurrency.js";
import { validateWebsiteRewardForCart } from "../../utils/rewardService.js";
import "../../Scss/Components/couponbox.scss";

const RewardRedeemBox = ({
  rewardsEnabled = false,
  rewardInfo = null,
  appliedReward = null,
  estimatedEarnPoints = 0,
  loyaltyBlocked = false,
  loyaltyBlockedByMembership = false,
  selectedBranch = null,
  branchId = null,
  customerId = null,
  subtotal = 0,
  remainingAfterCouponAndMember = 0,
  hasCoupon = false,
  hasMembership = false,
  items = [],
  subdomain = "",
  onApplyReward,
  onRemoveReward,
  disabled = false,
  showSnackbar,
}) => {
  const { translations = {}, isRtl } = useLanguage();
  const location = useLocation();
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedPoints, setSelectedPoints] = useState(0);
  const [validating, setValidating] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const program = rewardInfo?.program || null;
  const availablePoints = Math.max(0, Number(rewardInfo?.availablePoints || 0));
  const dec = Math.max(0, Number(selectedBranch?.decimal ?? 2));

  // Match server rewardValidator cap: min(remainingSubtotal, maxDiscountPercentOfSubtotal% of subtotal)
  const maxAllowedDiscount = useMemo(() => {
    if (!program) return 0;
    const rem = Math.max(0, Number(remainingAfterCouponAndMember || 0));
    if (rem <= 0) return 0;
    const sub = Math.max(0, Number(subtotal || 0));
    const maxPct = Math.min(100, Math.max(0, Number(program.maxDiscountPercentOfSubtotal ?? 100)));
    const maxCapByPercent = Number(((sub * maxPct) / 100).toFixed(dec));
    return Number(Math.min(rem, maxCapByPercent).toFixed(dec));
  }, [program, subtotal, remainingAfterCouponAndMember, dec]);

  const maxRedeemablePoints = useMemo(() => {
    if (!program || availablePoints <= 0) return 0;
    let cap = availablePoints;
    const maxOrder = Number(program.maxPointsPerOrder || 0);
    if (maxOrder > 0) cap = Math.min(cap, maxOrder);
    const unitPts = Math.max(1, Number(program.pointsPerDiscountUnit || 100));
    const unitVal = Math.max(0, Number(program.discountValuePerUnit || 0));
    if (unitVal > 0) {
      const capByDiscount = Math.ceil((maxAllowedDiscount / unitVal) * unitPts);
      cap = Math.min(cap, capByDiscount);
    }
    return Math.max(0, cap);
  }, [program, availablePoints, maxAllowedDiscount]);

  const openRedeemModal = () => {
    setErrorMsg("");
    const minPts = Math.max(1, Number(program?.minPointsToRedeem || 1));
    const unitPts = Math.max(1, Number(program?.pointsPerDiscountUnit || 100));
    setSelectedPoints(
      maxRedeemablePoints >= minPts ? Math.min(maxRedeemablePoints, Math.max(minPts, unitPts)) : 0
    );
    setModalOpen(true);
  };

  if (!rewardsEnabled || !rewardInfo?.eligible || !program) {
    return null;
  }

  const effectiveBlockedByMembership = Boolean(
    loyaltyBlockedByMembership || (hasMembership && program?.allowStackWithMembership === false)
  );
  const effectiveBlockedByCoupon = Boolean(
    hasCoupon && program?.allowStackWithCoupon === false
  );
  const effectiveBlocked = Boolean(loyaltyBlocked || effectiveBlockedByMembership || effectiveBlockedByCoupon);

  const estimatedDiscount = (() => {
    if (!program || selectedPoints <= 0) return 0;
    const unitPts = Math.max(1, Number(program.pointsPerDiscountUnit || 100));
    const unitVal = Math.max(0, Number(program.discountValuePerUnit || 0));
    const raw = (selectedPoints / unitPts) * unitVal;
    return Math.min(raw, maxAllowedDiscount);
  })();

  const handleApplySelection = async ({ points = 0 }) => {
    if (!customerId) {
      setErrorMsg(translations.loyaltysignintoredeem);
      return;
    }
    setValidating(true);
    setErrorMsg("");
    try {
      const res = await validateWebsiteRewardForCart({
        subdomain,
        branchId,
        customerId,
        subtotalprice: subtotal,
        subtotalAfterCouponAndMember: remainingAfterCouponAndMember,
        items: (items || []).map((it) => ({
          itemid: Number(it.itemid ?? it.itemId ?? it.id),
          itemname: it.itemname || it.name || "",
          price: Number(it.price) || 0,
          qty: Number(it.quantity) || 1,
          addons: Array.isArray(it.addons)
            ? it.addons
              .filter((a) => a && a.selected !== false)
              .map((a) => ({
                addonid: a.addonid || a.addonId || a._id,
                addonname: a.addonname || a.name || "",
                price: Number(a.price || 0),
              }))
            : [],
        })),
        pointsToRedeem: Number(points || 0),
        hasCoupon,
        hasMembership,
      });

      if (!res?.valid) {
        setErrorMsg(res?.message || translations.loyaltyvalidateerror);
        return;
      }

      onApplyReward?.(res);
      setModalOpen(false);
      showSnackbar?.(translations.loyaltyrewardapplied, "success", 2500);
    } catch {
      setErrorMsg(translations.loyaltyvalidateerror);
    } finally {
      setValidating(false);
    }
  };

  return (
    <div className="website-coupon-box website-reward-box">
      {appliedReward?.valid && !effectiveBlocked ? (
        <div className="reward-applied-banner">
          <div className="reward-banner-left">
            <div className="reward-banner-icon-wrap">
              <CheckCircleOutlinedIcon fontSize="small" />
            </div>
            <div className="reward-banner-info">
              <div className="reward-banner-title-row">
                <span className="reward-banner-title">
                  {appliedReward.rewardTitle || translations.loyaltyrewards}
                </span>
                {Number(appliedReward.pointsToRedeem || 0) > 0 && (
                  <span className="reward-banner-badge">
                    {appliedReward.pointsToRedeem} {translations.loyaltypointsabbr}
                  </span>
                )}
              </div>
              <div className="reward-banner-subtitle">
                {translations.yousaved}{" "}
                <strong>{formatPriceFromBranch(appliedReward.discountAmount || 0, selectedBranch)}</strong>
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemoveReward?.()}
            className="reward-remove-btn"
            aria-label={translations.remove}
            title={translations.remove}
          >
            <CloseIcon fontSize="small" />
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={`coupon-trigger-card reward-trigger-card ${effectiveBlocked ? "disabled is-blocked" : ""}`.trim()}
          disabled={disabled || effectiveBlocked}
          onClick={openRedeemModal}
        >
          <span className="reward-trigger-top">
            <span className="reward-trigger-left">
              {effectiveBlocked ? (
                <LockOutlinedIcon fontSize="small" className="reward-trigger-icon is-locked" />
              ) : (
                <StarsIcon fontSize="small" className="reward-trigger-icon" />
              )}
              <span>{translations.loyaltyredeempoints}</span>
            </span>
            <span className={`reward-trigger-right ${effectiveBlocked ? "is-blocked" : ""}`.trim()}>
              {customerId
                ? `${availablePoints} ${translations.loyaltypointsabbr}`
                : translations.signin}
            </span>
          </span>
          {effectiveBlocked && (
            <span className="reward-blocked-note">
              {effectiveBlockedByMembership
                ? translations.loyaltyblockedbymembership
                : translations.loyaltyblockedbycoupon}
            </span>
          )}
        </button>
      )}

      {estimatedEarnPoints > 0 && (
        <div className="reward-earn-hint-banner">
          <StarsIcon className="reward-earn-hint-icon" />
          <span>
            {translations.loyaltycompleteordertoearn} +{estimatedEarnPoints} {translations.loyaltypointsabbr}
          </span>
        </div>
      )}

      {modalOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className={`coupon-modal-overlay ${isRtl ? "is-rtl" : ""}`.trim()}
            onClick={() => !validating && setModalOpen(false)}
            role="dialog"
            aria-modal="true"
          >
            <div
              className="coupon-modal-dialog reward-modal-dialog"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="coupon-modal-header">
                <div className="coupon-modal-title-wrap">
                  <StarsIcon className="coupon-modal-icon" />
                  <div className="reward-modal-heading-group">
                    <h3>{translations.loyaltyredeempoints}</h3>
                    <small className="reward-modal-balance-sub">
                      {translations.loyaltyavailablebalance}: <strong>{availablePoints}</strong> {translations.loyaltypointsabbr}
                    </small>
                  </div>
                </div>
                <button
                  type="button"
                  className="coupon-modal-close"
                  aria-label={translations.close}
                  onClick={() => setModalOpen(false)}
                >
                  <CloseIcon fontSize="small" />
                </button>
              </div>

              <div className="coupon-modal-body reward-modal-body">
                {!customerId ? (
                  <div className="reward-auth-empty-card">
                    <div className="reward-auth-icon-wrap">
                      <LockOutlinedIcon className="reward-auth-lock-icon" />
                    </div>
                    <h4 className="reward-auth-title">{translations.loyaltyredeempoints}</h4>
                    <p className="reward-auth-desc">{translations.loyaltysignintoredeem}</p>
                    <Link
                      to="/signin"
                      state={{ from: location.pathname }}
                      onClick={() => setModalOpen(false)}
                      className="reward-signin-cta-btn"
                    >
                      <LoginIcon fontSize="small" />
                      <span>{translations.signin}</span>
                    </Link>
                  </div>
                ) : (
                  <div className="reward-modal-content-stack">
                    {(() => {
                      const minPts = Math.max(1, Number(program.minPointsToRedeem || 1));
                      if (maxRedeemablePoints < minPts) {
                        const msg =
                          availablePoints >= minPts
                            ? String(translations.loyaltyordercapbelowmin || "")
                              .replace("{{min}}", String(minPts))
                              .replace("{{max}}", String(maxRedeemablePoints))
                            : translations.loyaltyinsufficientbalance;
                        return (
                          <div className="reward-auth-empty-card is-compact">
                            <div className="reward-auth-icon-wrap">
                              <StarsIcon className="reward-auth-lock-icon" />
                            </div>
                            <p className="reward-auth-desc is-flush">{msg}</p>
                          </div>
                        );
                      }
                      return (
                        <div className="reward-points-slider-panel">
                          <div className="reward-points-summary-row">
                            <span>{translations.loyaltypointstoredeem}: {selectedPoints}</span>
                            <span className="reward-discount-preview">-{formatPriceFromBranch(estimatedDiscount, selectedBranch)}</span>
                          </div>
                          <div className="reward-rate-hint">
                            {translations.loyaltypointsperdiscountunit}:{" "}
                            <strong>
                              {program.pointsPerDiscountUnit || 100} {translations.loyaltypointsabbr} ={" "}
                              {formatPriceFromBranch(program.discountValuePerUnit || 0, selectedBranch)}
                            </strong>
                          </div>
                          <input
                            type="range"
                            className="reward-points-range"
                            min={minPts}
                            max={maxRedeemablePoints}
                            value={selectedPoints}
                            onChange={(e) => setSelectedPoints(Number(e.target.value))}
                          />
                          <button
                            type="button"
                            className="reward-apply-points-btn"
                            disabled={validating || selectedPoints <= 0}
                            onClick={() => handleApplySelection({ points: selectedPoints })}
                          >
                            {validating ? translations.loading : translations.apply}
                          </button>
                        </div>
                      );
                    })()}

                    {errorMsg ? (
                      <p className="reward-error-msg">
                        {errorMsg}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default RewardRedeemBox;
