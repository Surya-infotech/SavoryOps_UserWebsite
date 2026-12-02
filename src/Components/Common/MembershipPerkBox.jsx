import { Link } from "react-router-dom";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import CloseIcon from "@mui/icons-material/Close";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import MembershipPlanIcon from "../../Pages/Membership/MembershipPlanIcon.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { formatPriceFromBranch } from "../../utils/formatCurrency.js";
import "../../Scss/Components/couponbox.scss";

const MembershipPerkBox = ({
  membershipEnabled,
  membershipState,
  membershipDiscountAmount = 0,
  subtotal = 0,
  optedOut = false,
  appliedCoupon = null,
  selectedBranch = null,
  onRemove,
  onReapply,
  showUpsell = true,
}) => {
  const { translations = {} } = useLanguage();
  if (!membershipEnabled) return null;

  if (membershipState?.valid && membershipState?.membership && !optedOut) {
    const m = membershipState.membership;
    const benefits = membershipState.benefits || {};
    const redeemed = Array.isArray(m.redeemedAllowances) ? m.redeemedAllowances : [];

    const minOrder = Number(benefits.minOrderAmount || 0);
    const currentSub = Number(subtotal || 0);
    const discType = String(benefits.discountType || m.discounttype || "").toLowerCase();
    const planDiscVal = Number(benefits.discountValue ?? m.discountvalue ?? 0);
    const orderDiscApplied = Number(membershipState.orderDiscount ?? m.discountamount ?? 0);
    const shortfall = minOrder > 0 && currentSub > 0 && minOrder > currentSub ? minOrder - currentSub : 0;
    const showUnlockHint = orderDiscApplied <= 0 && planDiscVal > 0 && shortfall > 0;
    const discountLabel =
      discType === "fixed"
        ? formatPriceFromBranch(planDiscVal, selectedBranch)
        : `${planDiscVal}%`;
    const planDiscountRowLabel =
      discType === "percentage" && planDiscVal > 0
        ? `${translations.plandiscount} (${planDiscVal}%)`
        : translations.planorderdiscount;
    const freeDeliverySaved = Number(membershipState.freeDeliverySaved || 0);
    const hasBreakdown =
      orderDiscApplied > 0 || redeemed.length > 0 || Boolean(membershipState.freeDeliveryApplied);

    return (
      <div className="website-membership-box">
        <div className="applied-membership-card">
          <div className="applied-membership-header">
            <div className="applied-membership-left">
              <div className="applied-membership-icon">
                <MembershipPlanIcon icon={m.icon || "crown"} fontSize="small" />
              </div>
              <div className="applied-membership-info">
                <div className="applied-membership-title-row">
                  <span className="applied-membership-name">{m.planname}</span>
                  <span className="applied-membership-badge">{m.badgeText || "VIP"}</span>
                  {m.memberCode && (
                    <span className="applied-membership-code">{m.memberCode}</span>
                  )}
                </div>
                <div className="applied-membership-savings">
                  {membershipDiscountAmount > 0 ? (
                    <span>
                      {translations.yousaved}{" "}
                      <strong>{formatPriceFromBranch(membershipDiscountAmount, selectedBranch)}</strong>{" "}
                      {translations.withmembership}
                    </span>
                  ) : (
                    <span>{translations.activemembershipperksapplied}</span>
                  )}
                </div>
              </div>
            </div>

            {onRemove && (
              <button
                type="button"
                className="remove-membership-btn"
                onClick={onRemove}
                title={translations.removemembershipperkstitle}
              >
                <CloseIcon fontSize="small" />
                <span>{translations.remove}</span>
              </button>
            )}
          </div>

          {hasBreakdown && (
            <div className="membership-savings-breakdown">
              {orderDiscApplied > 0 && (
                <div className="membership-breakdown-row">
                  <span className="breakdown-label">
                    <CheckCircleOutlinedIcon style={{ fontSize: 13 }} />
                    <span>{planDiscountRowLabel}</span>
                  </span>
                  <span className="breakdown-amt">
                    -{formatPriceFromBranch(orderDiscApplied, selectedBranch)}
                  </span>
                </div>
              )}

              {redeemed.map((r, idx) => (
                <div key={`red_${r.itemid}_${r.periodKey || idx}`} className="membership-breakdown-row">
                  <span className="breakdown-label">
                    <CheckCircleOutlinedIcon style={{ fontSize: 13 }} />
                    <span>
                      {translations.free} {r.itemname || `${translations.item} #${r.itemid}`} ×{r.qty}
                    </span>
                  </span>
                  <span className="breakdown-amt">
                    -{formatPriceFromBranch(r.savedAmount || 0, selectedBranch)}
                  </span>
                </div>
              ))}

              {membershipState.freeDeliveryApplied && (
                <div className="membership-breakdown-row">
                  <span className="breakdown-label">
                    <LocalShippingOutlinedIcon style={{ fontSize: 13 }} />
                    <span>{translations.freedelivery}</span>
                  </span>
                  <span className="breakdown-amt">
                    {freeDeliverySaved > 0
                      ? `-${formatPriceFromBranch(freeDeliverySaved, selectedBranch)}`
                      : translations.applied}
                  </span>
                </div>
              )}
            </div>
          )}

          {showUnlockHint && (
            <div className="membership-unlock-hint">
              <InfoOutlinedIcon style={{ fontSize: 14, flexShrink: 0 }} />
              <span>
                {translations.add} <strong>{formatPriceFromBranch(shortfall, selectedBranch)}</strong> {translations.moretounlock}{" "}
                <strong>{discountLabel}</strong> {translations.plandiscountlabel}
              </span>
            </div>
          )}

          {appliedCoupon && !membershipState.allowCouponStacking && membershipDiscountAmount > 0 && (
            <div className="membership-stack-warning">
              {translations.coupon} <strong>{appliedCoupon.couponcode}</strong> {translations.couponpausednonstackabledetails}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (membershipState?.valid && membershipState?.membership && optedOut) {
    return (
      <div className="website-membership-box">
        <div className="membership-paused-card">
          <span>{translations.membershipperkspaused}</span>
          {onReapply && (
            <button type="button" className="reapply-membership-btn" onClick={onReapply}>
              {translations.apply} {membershipState.membership.badgeText || "VIP"}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (showUpsell && membershipState?.upsellPlan) {
    const up = membershipState.upsellPlan;
    const cycleKey = String(up.billingCycle || "").trim().toLowerCase();
    const cycleLabel = translations[cycleKey] || up.billingCycle;
    return (
      <div className="website-membership-box">
        <div className="membership-upsell-card">
          <div className="upsell-left">
            <AutoAwesomeOutlinedIcon style={{ color: "#028802", fontSize: 19, flexShrink: 0 }} />
            <span>
              {translations.join} <strong>{up.planname}</strong> {translations.forpreposition}{" "}
              <strong>
                {up.price > 0
                  ? `${formatPriceFromBranch(up.price, selectedBranch)}/${cycleLabel}`
                  : translations.free}
              </strong>{" "}
              {translations.andsave}{" "}
              <strong style={{ color: "#028802" }}>
                {formatPriceFromBranch(up.estimatedSavings, selectedBranch)}
              </strong>{" "}
              {translations.onthisorder}
            </span>
          </div>
          <Link to="/membership" className="upsell-join-btn">
            {translations.join}
          </Link>
        </div>
      </div>
    );
  }

  return null;
};

export default MembershipPerkBox;