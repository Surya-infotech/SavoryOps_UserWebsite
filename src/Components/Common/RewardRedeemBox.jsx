import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import StarsIcon from "@mui/icons-material/Stars";
import CloseIcon from "@mui/icons-material/Close";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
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
  orderType = "",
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
  const [tab, setTab] = useState("points");
  const [selectedPoints, setSelectedPoints] = useState(0);
  const [validating, setValidating] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const program = rewardInfo?.program || null;
  const availablePoints = Math.max(0, Number(rewardInfo?.availablePoints || 0));
  const catalog = useMemo(
    () => (Array.isArray(rewardInfo?.catalog) ? rewardInfo.catalog : []),
    [rewardInfo]
  );

  const redemptionMode = program?.redemptionMode || "both";
  const allowPointsMode = redemptionMode === "both" || redemptionMode === "discount";
  const allowCatalogMode = redemptionMode === "both" || redemptionMode === "catalog";

  const maxRedeemablePoints = useMemo(() => {
    if (!program || availablePoints <= 0) return 0;
    let cap = availablePoints;
    const maxOrder = Number(program.maxPointsPerOrder || 0);
    if (maxOrder > 0) cap = Math.min(cap, maxOrder);
    return Math.max(0, cap);
  }, [program, availablePoints]);

  const openRedeemModal = () => {
    setErrorMsg("");
    setTab(allowPointsMode ? "points" : "catalog");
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
    const maxPct = Math.min(100, Math.max(0, Number(program.maxDiscountPercentOfSubtotal ?? 100)));
    const cap = (Number(subtotal || 0) * maxPct) / 100;
    return Math.min(Number(remainingAfterCouponAndMember || 0), raw, cap);
  })();

  const handleApplySelection = async ({ points = 0, rewardId = "" }) => {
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
        orderType,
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
        pointsToRedeem: rewardId ? 0 : Number(points || 0),
        rewardId,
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
        <div className="applied-coupon-banner reward-applied-banner">
          <div className="reward-banner-left">
            <CheckCircleOutlinedIcon className="reward-banner-check-icon" />
            <div>
              <div className="reward-banner-title">
                {appliedReward.rewardTitle ||
                  `${appliedReward.pointsToRedeem} ${translations.loyaltypointsabbr}`}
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
          >
            {translations.remove}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={`coupon-trigger-card reward-trigger-card ${effectiveBlocked ? "disabled is-blocked" : ""}`}
          disabled={disabled || effectiveBlocked}
          onClick={openRedeemModal}
        >
          <span className="reward-trigger-left">
            {effectiveBlocked ? (
              <LockOutlinedIcon fontSize="small" className="reward-trigger-icon is-locked" />
            ) : (
              <StarsIcon fontSize="small" className="reward-trigger-icon" />
            )}
            <span>{translations.loyaltyredeempoints}</span>
          </span>
          <span className={`reward-trigger-right ${effectiveBlocked ? "is-blocked" : ""}`}>
            {effectiveBlocked
              ? (effectiveBlockedByMembership ? translations.loyaltyblockedbymembership : translations.loyaltyblockedbycoupon)
              : customerId
                ? `${availablePoints} ${translations.loyaltypointsabbr}`
                : translations.signin}
          </span>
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
                    {allowPointsMode && allowCatalogMode && (
                      <div className="reward-mode-tabs">
                        <button
                          type="button"
                          onClick={() => setTab("points")}
                          className={`reward-mode-tab-btn ${tab === "points" ? "active" : ""}`}
                        >
                          {translations.loyaltypointsdiscount}
                        </button>
                        <button
                          type="button"
                          onClick={() => setTab("catalog")}
                          className={`reward-mode-tab-btn ${tab === "catalog" ? "active" : ""}`}
                        >
                          {translations.loyaltyrewardcatalog} ({catalog.length})
                        </button>
                      </div>
                    )}

                    {tab === "points" && allowPointsMode ? (
                      maxRedeemablePoints < Math.max(1, Number(program.minPointsToRedeem || 1)) ? (
                        <div className="reward-auth-empty-card is-compact">
                          <div className="reward-auth-icon-wrap">
                            <StarsIcon className="reward-auth-lock-icon" />
                          </div>
                          <p className="reward-auth-desc is-flush">
                            {translations.loyaltyinsufficientbalance}
                          </p>
                        </div>
                      ) : (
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
                            min={Math.min(maxRedeemablePoints, Math.max(1, Number(program.minPointsToRedeem || 1)))}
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
                      )
                    ) : catalog.length === 0 ? (
                      <div className="reward-auth-empty-card is-compact">
                        <div className="reward-auth-icon-wrap">
                          <CardGiftcardIcon className="reward-auth-lock-icon" />
                        </div>
                        <p className="reward-auth-desc is-flush">
                          {translations.norecordsfound}
                        </p>
                      </div>
                    ) : (
                      <div className="reward-catalog-list">
                        {catalog.map((r) => {
                          const ptsCost = Number(r.pointsCost || 0);
                          const maxOrder = Number(program?.maxPointsPerOrder || 0);
                          const canAfford = availablePoints >= ptsCost && (maxOrder <= 0 || ptsCost <= maxOrder);
                          return (
                            <div
                              key={r.rewardId}
                              className={`reward-catalog-item ${!canAfford ? "is-unaffordable" : ""}`}
                            >
                              <div>
                                <div className="reward-catalog-item-title">
                                  <CardGiftcardIcon className="reward-catalog-gift-icon" />
                                  <span>{r.title}</span>
                                </div>
                                <div className="reward-catalog-item-cost">
                                  {r.pointsCost} {translations.loyaltypointsabbr}
                                </div>
                              </div>
                              <button
                                type="button"
                                className="reward-catalog-claim-btn"
                                disabled={!canAfford || validating}
                                onClick={() => handleApplySelection({ rewardId: r.rewardId })}
                              >
                                {translations.loyaltyclaimreward}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}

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
