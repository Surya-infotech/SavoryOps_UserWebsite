import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import StarsIcon from "@mui/icons-material/Stars";
import CloseIcon from "@mui/icons-material/Close";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import CardGiftcardIcon from "@mui/icons-material/CardGiftcard";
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
  const { translations = {} } = useLanguage();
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
    const maxPct = Number(program.maxDiscountPercentOfSubtotal || 0);
    const cap = maxPct > 0 ? (Number(subtotal || 0) * maxPct) / 100 : raw;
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
        setErrorMsg(res?.message || translations.loyaltyinsufficientbalance);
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
    <div className="website-coupon-box" style={{ marginTop: 10 }}>
      {appliedReward?.valid && !effectiveBlocked ? (
        <div
          className="applied-coupon-banner"
          style={{
            background: "#fffbeb",
            border: "1px solid #fcd34d",
            borderRadius: 12,
            padding: "10px 12px",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <CheckCircleOutlinedIcon style={{ color: "#d97706", fontSize: 18 }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: "0.86rem", color: "#0f172a" }}>
                {appliedReward.rewardTitle ||
                  `${appliedReward.pointsToRedeem} ${translations.loyaltypointsabbr}`}
              </div>
              <div style={{ fontSize: "0.78rem", color: "#92400e" }}>
                {translations.yousaved}{" "}
                <strong>{formatPriceFromBranch(appliedReward.discountAmount || 0, selectedBranch)}</strong>
              </div>
            </div>
          </div>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onRemoveReward?.()}
            style={{
              border: "none",
              background: "transparent",
              color: "#dc2626",
              fontWeight: 700,
              fontSize: "0.8rem",
              cursor: "pointer",
            }}
          >
            {translations.remove}
          </button>
        </div>
      ) : (
        <button
          type="button"
          className={`coupon-trigger-card ${effectiveBlocked ? "disabled" : ""}`}
          disabled={disabled || effectiveBlocked}
          onClick={openRedeemModal}
          style={{
            width: "100%",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            padding: "10px 12px",
            borderRadius: 12,
            border: "1px dashed #f59e0b",
            background: effectiveBlocked ? "#f8fafc" : "#fffbeb",
            cursor: effectiveBlocked ? "not-allowed" : "pointer",
          }}
        >
          <span style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: "0.86rem", color: "#0f172a" }}>
            {effectiveBlocked ? (
              <LockOutlinedIcon fontSize="small" style={{ color: "#64748b" }} />
            ) : (
              <StarsIcon fontSize="small" style={{ color: "#d97706" }} />
            )}
            <span>{translations.loyaltyredeempoints}</span>
          </span>
          <span style={{ fontSize: "0.78rem", fontWeight: 700, color: effectiveBlocked ? "#64748b" : "#b45309" }}>
            {effectiveBlocked
              ? (effectiveBlockedByMembership ? translations.loyaltyblockedbymembership : translations.loyaltyblockedbycoupon)
              : customerId
                ? `${availablePoints} ${translations.loyaltypointsabbr}`
                : translations.signin}
          </span>
        </button>
      )}

      {estimatedEarnPoints > 0 && (
        <div
          style={{
            marginTop: 6,
            padding: "6px 10px",
            borderRadius: 8,
            background: "#f0fdf4",
            border: "1px solid #bbf7d0",
            color: "#15803d",
            fontSize: "0.78rem",
            fontWeight: 600,
            display: "flex",
            alignItems: "center",
            gap: 6,
          }}
        >
          <StarsIcon style={{ fontSize: 15 }} />
          <span>
            {translations.loyaltycompleteordertoearn} +{estimatedEarnPoints} {translations.loyaltypointsabbr}
          </span>
        </div>
      )}

      {modalOpen && (
        <div className="coupon-modal-overlay" onClick={() => setModalOpen(false)}>
          <div className="coupon-modal-dialog" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
            <div className="coupon-modal-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
              <div>
                <h4 style={{ margin: 0 }}>{translations.loyaltyredeempoints}</h4>
                <small style={{ color: "#64748b" }}>
                  {translations.loyaltyavailablebalance}: <strong>{availablePoints}</strong> {translations.loyaltypointsabbr}
                </small>
              </div>
              <button
                type="button"
                aria-label={translations.close}
                onClick={() => setModalOpen(false)}
                style={{ border: "none", background: "transparent", cursor: "pointer" }}
              >
                <CloseIcon fontSize="small" />
              </button>
            </div>

            {!customerId ? (
              <div style={{ textAlign: "center", padding: "18px 8px" }}>
                <p style={{ color: "#475569", marginBottom: 14 }}>{translations.loyaltysignintoredeem}</p>
                <Link
                  to="/signin"
                  style={{
                    display: "inline-block",
                    padding: "8px 18px",
                    background: "#028802",
                    color: "#fff",
                    borderRadius: 10,
                    fontWeight: 700,
                    textDecoration: "none",
                  }}
                >
                  {translations.signin}
                </Link>
              </div>
            ) : (
              <div>
                {allowPointsMode && allowCatalogMode && (
                  <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
                    <button
                      type="button"
                      onClick={() => setTab("points")}
                      style={{
                        flex: 1,
                        padding: "8px 10px",
                        borderRadius: 10,
                        border: "1px solid #d97706",
                        background: tab === "points" ? "#d97706" : "#fff",
                        color: tab === "points" ? "#fff" : "#b45309",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {translations.loyaltypointsdiscount}
                    </button>
                    <button
                      type="button"
                      onClick={() => setTab("catalog")}
                      style={{
                        flex: 1,
                        padding: "8px 10px",
                        borderRadius: 10,
                        border: "1px solid #d97706",
                        background: tab === "catalog" ? "#d97706" : "#fff",
                        color: tab === "catalog" ? "#fff" : "#b45309",
                        fontWeight: 700,
                        cursor: "pointer",
                      }}
                    >
                      {translations.loyaltyrewardcatalog} ({catalog.length})
                    </button>
                  </div>
                )}

                {tab === "points" && allowPointsMode ? (
                  maxRedeemablePoints < Math.max(1, Number(program.minPointsToRedeem || 1)) ? (
                    <p style={{ color: "#64748b", textAlign: "center", padding: 14 }}>
                      {translations.loyaltyinsufficientbalance}
                    </p>
                  ) : (
                    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.88rem", fontWeight: 700 }}>
                        <span>{translations.loyaltypointstoredeem}: {selectedPoints}</span>
                        <span style={{ color: "#028802" }}>-{formatPriceFromBranch(estimatedDiscount, selectedBranch)}</span>
                      </div>
                      <input
                        type="range"
                        min={Math.min(maxRedeemablePoints, Math.max(1, Number(program.minPointsToRedeem || 1)))}
                        max={maxRedeemablePoints}
                        value={selectedPoints}
                        onChange={(e) => setSelectedPoints(Number(e.target.value))}
                        style={{ width: "100%", accentColor: "#d97706" }}
                      />
                      <button
                        type="button"
                        disabled={validating || selectedPoints <= 0}
                        onClick={() => handleApplySelection({ points: selectedPoints })}
                        style={{
                          padding: "10px 14px",
                          borderRadius: 10,
                          border: "none",
                          background: "#028802",
                          color: "#fff",
                          fontWeight: 700,
                          cursor: "pointer",
                        }}
                      >
                        {validating ? translations.loading : translations.apply}
                      </button>
                    </div>
                  )
                ) : catalog.length === 0 ? (
                  <p style={{ color: "#64748b", textAlign: "center", padding: 14 }}>
                    {translations.norecordsfound}
                  </p>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10, maxHeight: 300, overflowY: "auto" }}>
                    {catalog.map((r) => {
                      const ptsCost = Number(r.pointsCost || 0);
                      const maxOrder = Number(program?.maxPointsPerOrder || 0);
                      const canAfford = availablePoints >= ptsCost && (maxOrder <= 0 || ptsCost <= maxOrder);
                      return (
                        <div
                          key={r.rewardId}
                          style={{
                            border: "1px solid #e2e8f0",
                            borderRadius: 12,
                            padding: 12,
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 10,
                            opacity: canAfford ? 1 : 0.6,
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 700, fontSize: "0.9rem" }}>
                              <CardGiftcardIcon style={{ fontSize: 15, marginRight: 5, verticalAlign: "text-bottom", color: "#d97706" }} />
                              {r.title}
                            </div>
                            <div style={{ fontSize: "0.78rem", color: "#64748b" }}>
                              {r.pointsCost} {translations.loyaltypointsabbr}
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!canAfford || validating}
                            onClick={() => handleApplySelection({ rewardId: r.rewardId })}
                            style={{
                              padding: "6px 12px",
                              borderRadius: 8,
                              border: "none",
                              background: canAfford ? "#028802" : "#cbd5e1",
                              color: "#fff",
                              fontWeight: 700,
                              fontSize: "0.8rem",
                              cursor: canAfford ? "pointer" : "not-allowed",
                            }}
                          >
                            {translations.loyaltyclaimreward}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {errorMsg ? (
                  <p style={{ color: "#dc2626", fontSize: "0.82rem", fontWeight: 600, marginTop: 10 }}>
                    {errorMsg}
                  </p>
                ) : null}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default RewardRedeemBox;
