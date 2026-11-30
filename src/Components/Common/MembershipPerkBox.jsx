import { Link } from "react-router-dom";
import CardMembershipIcon from "@mui/icons-material/CardMembership";
import LocalShippingOutlinedIcon from "@mui/icons-material/LocalShippingOutlined";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import { formatPriceFromBranch } from "../../utils/formatCurrency.js";
import { formatAllowancePeriod } from "../../utils/membershipService.js";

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
    const badgeColor = m.badgeColor || "#0d9488";
    const redeemed = Array.isArray(m.redeemedAllowances) ? m.redeemedAllowances : [];
    const remaining = Array.isArray(membershipState.remainingAllowances) ? membershipState.remainingAllowances : [];

    return (
      <div
        style={{
          border: `1.5px solid ${badgeColor}`,
          background: "rgba(13, 148, 136, 0.07)",
          borderRadius: 12,
          padding: "10px 12px",
          marginBottom: 12,
        }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 4,
                padding: "2px 8px",
                borderRadius: 999,
                fontSize: 11,
                fontWeight: 700,
                backgroundColor: badgeColor,
                color: "#fff",
              }}
            >
              <CardMembershipIcon style={{ fontSize: 13 }} />
              {m.badgeText || "VIP"}
            </span>
            <strong style={{ fontSize: 13.5 }}>
              {m.planname} ({m.memberCode})
            </strong>
          </div>
          {onRemove && (
            <button
              type="button"
              onClick={onRemove}
              style={{
                border: "none",
                background: "transparent",
                color: "#dc2626",
                fontSize: 12,
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              Remove
            </button>
          )}
        </div>

        <div style={{ fontSize: 12.5, color: "#0f766e", marginTop: 6, fontWeight: 600 }}>
          {membershipDiscountAmount > 0
            ? `You save ${formatPriceFromBranch(membershipDiscountAmount, selectedBranch)} with Membership`
            : "Active VIP perks applied"}
          {membershipState.freeDeliveryApplied && (
            <span style={{ marginLeft: 8, display: "inline-flex", alignItems: "center", gap: 3 }}>
              · <LocalShippingOutlinedIcon style={{ fontSize: 14 }} /> Free Delivery
            </span>
          )}
        </div>

        {(redeemed.length > 0 || remaining.some((r) => r.remainingQty > 0)) && (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 8 }}>
            {redeemed.map((r) => (
              <span
                key={`red_${r.itemid}`}
                style={{
                  fontSize: 11.5,
                  padding: "2px 8px",
                  borderRadius: 999,
                  background: "#dcfce7",
                  color: "#166534",
                  fontWeight: 600,
                }}
              >
                ✓ Free {r.itemname || `Item #${r.itemid}`} ×{r.qty} (-{formatPriceFromBranch(r.savedAmount || 0, selectedBranch)})
              </span>
            ))}
            {remaining
              .filter((r) => r.remainingQty > 0 && !redeemed.some((x) => Number(x.itemid) === Number(r.itemid)))
              .map((r) => (
                <span
                  key={`rem_${r.itemid}`}
                  style={{
                    fontSize: 11.5,
                    padding: "2px 8px",
                    borderRadius: 999,
                    background: "#e0f2fe",
                    color: "#075985",
                    fontWeight: 600,
                  }}
                >
                  🎁 Redeem {r.itemname} — {r.remainingQty}/{r.maxQtyPerPeriod} left ({formatAllowancePeriod(r.period)})
                </span>
              ))}
          </div>
        )}

        {appliedCoupon && !membershipState.allowCouponStacking && membershipDiscountAmount > 0 && (
          <div style={{ fontSize: 11.5, color: "#b45309", marginTop: 6 }}>
            Coupon {appliedCoupon.couponcode} is paused because this membership cannot be used with promo coupons. Remove Membership to use coupon instead.
          </div>
        )}
      </div>
    );
  }

  if (membershipState?.valid && membershipState?.membership && optedOut) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          border: "1px dashed #0d9488",
          borderRadius: 10,
          padding: "8px 12px",
          marginBottom: 12,
          fontSize: 12.5,
        }}
      >
        <span>Membership perks paused for this order</span>
        {onReapply && (
          <button
            type="button"
            onClick={onReapply}
            style={{
              border: "none",
              background: "#0d9488",
              color: "#fff",
              borderRadius: 8,
              padding: "4px 10px",
              fontSize: 12,
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            Apply {membershipState.membership.badgeText || "VIP"}
          </button>
        )}
      </div>
    );
  }

  if (showUpsell && membershipState?.upsellPlan) {
    const up = membershipState.upsellPlan;
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 10,
          background: "linear-gradient(135deg, rgba(13, 148, 136, 0.12), rgba(20, 184, 166, 0.04))",
          border: "1px solid rgba(13, 148, 136, 0.3)",
          borderRadius: 12,
          padding: "10px 12px",
          marginBottom: 12,
          fontSize: 12.5,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <AutoAwesomeOutlinedIcon style={{ color: "#0d9488", fontSize: 19 }} />
          <span>
            Join <strong>{up.planname}</strong> for{" "}
            <strong>
              {up.price > 0
                ? `${formatPriceFromBranch(up.price, selectedBranch)}/${up.billingCycle}`
                : "Free"}
            </strong>{" "}
            and save{" "}
            <strong style={{ color: "#0f766e" }}>
              {formatPriceFromBranch(up.estimatedSavings, selectedBranch)}
            </strong>{" "}
            on this order!
          </span>
        </div>
        <Link
          to="/membership"
          style={{
            whiteSpace: "nowrap",
            background: "#0d9488",
            color: "#fff",
            textDecoration: "none",
            padding: "5px 10px",
            borderRadius: 8,
            fontWeight: 700,
            fontSize: 12,
          }}
        >
          Join
        </Link>
      </div>
    );
  }

  return null;
};

export default MembershipPerkBox;