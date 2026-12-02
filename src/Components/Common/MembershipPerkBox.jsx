import { Link } from "react-router-dom";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import CardGiftcardOutlinedIcon from "@mui/icons-material/CardGiftcardOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import CloseIcon from "@mui/icons-material/Close";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import MembershipPlanIcon from "../../Pages/Membership/MembershipPlanIcon.jsx";
import { formatPriceFromBranch } from "../../utils/formatCurrency.js";
import { formatAllowancePeriod } from "../../utils/membershipService.js";
import "../../Scss/Components/couponbox.scss";

const MembershipPerkBox = ({
  membershipEnabled,
  membershipState,
  membershipDiscountAmount = 0,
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
    const redeemed = Array.isArray(m.redeemedAllowances) ? m.redeemedAllowances : [];
    const remaining = Array.isArray(membershipState.remainingAllowances)
      ? membershipState.remainingAllowances
      : [];
    const availableAllowances = remaining.filter(
      (r) => r.remainingQty > 0 && !redeemed.some((x) => Number(x.itemid) === Number(r.itemid))
    );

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
                  {membershipState.freeDeliveryApplied && (
                    <span className="free-delivery-inline">
                      · <LocalShippingOutlinedIcon style={{ fontSize: 14 }} /> Free Delivery
                    </span>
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

          {redeemed.length > 0 && (
            <div className="membership-redeemed-list">
              {redeemed.map((r) => (
                <span key={`red_${r.itemid}`} className="membership-redeemed-pill">
                  <CheckCircleOutlinedIcon style={{ fontSize: 13 }} />
                  <span>
                    Free {r.itemname || `Item #${r.itemid}`} ×{r.qty} (
                    -{formatPriceFromBranch(r.savedAmount || 0, selectedBranch)})
                  </span>
                </span>
              ))}
            </div>
          )}

          {availableAllowances.length > 0 && (
            <div className="membership-allowances-box">
              <div className="membership-allowances-title">
                <CardGiftcardOutlinedIcon style={{ fontSize: 14 }} />
                <span>Available Free Items ({availableAllowances.length})</span>
              </div>
              <div className="membership-allowances-list">
                {availableAllowances.map((r, idx) => (
                  <div key={`rem_${r.itemid}_${idx}`} className="membership-allowance-row">
                    <span className="allowance-item-name" title={r.itemname}>
                      {r.itemname || `Item #${r.itemid}`}
                    </span>
                    <span className="allowance-item-quota">
                      {r.remainingQty}/{r.maxQtyPerPeriod} left · {formatAllowancePeriod(r.period)}
                    </span>
                  </div>
                ))}
              </div>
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