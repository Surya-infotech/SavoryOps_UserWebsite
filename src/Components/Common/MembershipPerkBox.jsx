import { Link } from "react-router-dom";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import CloseIcon from "@mui/icons-material/Close";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import MembershipPlanIcon from "../../Pages/Membership/MembershipPlanIcon.jsx";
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
        ? `Plan Discount (${planDiscVal}%)`
        : "Plan Order Discount";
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
                      You saved{" "}
                      <strong>{formatPriceFromBranch(membershipDiscountAmount, selectedBranch)}</strong>{" "}
                      with Membership
                    </span>
                  ) : (
                    <span>Active membership perks applied</span>
                  )}
                </div>
              </div>
            </div>

            {onRemove && (
              <button
                type="button"
                className="remove-membership-btn"
                onClick={onRemove}
                title="Remove membership perks from this order"
              >
                <CloseIcon fontSize="small" />
                <span>Remove</span>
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
                      Free {r.itemname || `Item #${r.itemid}`} ×{r.qty}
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
                    <span>Free Delivery</span>
                  </span>
                  <span className="breakdown-amt">
                    {freeDeliverySaved > 0
                      ? `-${formatPriceFromBranch(freeDeliverySaved, selectedBranch)}`
                      : "Applied"}
                  </span>
                </div>
              )}
            </div>
          )}

          {showUnlockHint && (
            <div className="membership-unlock-hint">
              <InfoOutlinedIcon style={{ fontSize: 14, flexShrink: 0 }} />
              <span>
                Add <strong>{formatPriceFromBranch(shortfall, selectedBranch)}</strong> more to unlock{" "}
                <strong>{discountLabel}</strong> plan discount
              </span>
            </div>
          )}

          {appliedCoupon && !membershipState.allowCouponStacking && membershipDiscountAmount > 0 && (
            <div className="membership-stack-warning">
              Coupon <strong>{appliedCoupon.couponcode}</strong> is paused because this plan cannot stack with promo coupons. Remove Membership to use the coupon instead.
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
          <span>Membership perks paused for this order</span>
          {onReapply && (
            <button type="button" className="reapply-membership-btn" onClick={onReapply}>
              Apply {membershipState.membership.badgeText || "VIP"}
            </button>
          )}
        </div>
      </div>
    );
  }

  if (showUpsell && membershipState?.upsellPlan) {
    const up = membershipState.upsellPlan;
    return (
      <div className="website-membership-box">
        <div className="membership-upsell-card">
          <div className="upsell-left">
            <AutoAwesomeOutlinedIcon style={{ color: "#028802", fontSize: 19, flexShrink: 0 }} />
            <span>
              Join <strong>{up.planname}</strong> for{" "}
              <strong>
                {up.price > 0
                  ? `${formatPriceFromBranch(up.price, selectedBranch)}/${up.billingCycle}`
                  : "Free"}
              </strong>{" "}
              and save{" "}
              <strong style={{ color: "#028802" }}>
                {formatPriceFromBranch(up.estimatedSavings, selectedBranch)}
              </strong>{" "}
              on this order!
            </span>
          </div>
          <Link to="/membership" className="upsell-join-btn">
            Join
          </Link>
        </div>
      </div>
    );
  }

  return null;
};

export default MembershipPerkBox;