import { formatCurrency } from "./formatCurrency.js";
import { formatAllowancePeriod } from "./membershipService.js";
import { generateMembershipInvoicePdf } from "./membershipInvoiceGenerator.js";

/**
 * Rounds currency values identically to server resolveMemberTaxBreakdown (2 decimals).
 */
const roundMoney = (val) => Math.round((Number(val || 0) + Number.EPSILON) * 100) / 100;

/**
 * Computes live membership checkout pricing + tax breakdown matching server resolveMemberTaxBreakdown.
 */
export const computePlanCheckoutBreakdown = (plan, { hasPriorMembership = false } = {}) => {
  const planPrice = Math.max(0, roundMoney(plan?.price || 0));
  const rawSignupFee = Math.max(0, roundMoney(plan?.signupFee || 0));
  const signupFeeWaived = Boolean(hasPriorMembership && rawSignupFee > 0);
  const signupFee = hasPriorMembership ? 0 : rawSignupFee;
  const baseAmount = roundMoney(planPrice + signupFee);

  const rawTaxes = Array.isArray(plan?.taxes) ? plan.taxes : [];
  const taxDetails = rawTaxes.map((tax) => {
    const taxtype = String(tax?.taxtype || "percentage").toLowerCase() === "fixed" ? "fixed" : "percentage";
    const taxcomputation = String(tax?.taxcomputation || "exclusive").toLowerCase() === "inclusive"
      ? "inclusive"
      : "exclusive";
    const price = Math.max(0, Number(tax?.price || 0));

    let calculatedAmount = 0;
    if (baseAmount > 0 && price > 0) {
      if (taxcomputation === "inclusive") {
        calculatedAmount =
          taxtype === "percentage"
            ? roundMoney((baseAmount * price) / (100 + price))
            : roundMoney(Math.min(baseAmount, price));
      } else {
        calculatedAmount =
          taxtype === "percentage"
            ? roundMoney((baseAmount * price) / 100)
            : roundMoney(price);
      }
    }

    return {
      taxid: Number(tax?.taxid),
      taxname: tax?.taxname || "Tax",
      taxtype,
      taxcomputation,
      price,
      calculatedAmount,
    };
  });

  const exclusiveTaxes = taxDetails.filter((t) => t.taxcomputation !== "inclusive");
  const inclusiveTaxes = taxDetails.filter((t) => t.taxcomputation === "inclusive");
  const exclusiveTaxAmount = roundMoney(
    exclusiveTaxes.reduce((sum, t) => sum + Number(t.calculatedAmount || 0), 0)
  );
  const inclusiveTaxAmount = roundMoney(
    inclusiveTaxes.reduce((sum, t) => sum + Number(t.calculatedAmount || 0), 0)
  );
  const totalPayable = roundMoney(baseAmount + exclusiveTaxAmount);

  return {
    planPrice,
    rawSignupFee,
    signupFee,
    signupFeeWaived,
    baseAmount,
    taxDetails,
    exclusiveTaxes,
    inclusiveTaxes,
    exclusiveTaxAmount,
    inclusiveTaxAmount,
    totalPayable,
  };
};

/**
 * Resolves membership accent colors, keeping default teal aligned with the green website theme.
 */
export const resolvePlanAccent = (color, fallback = "#028802") => {
  const normalized = String(color || "").trim().toLowerCase();
  if (!normalized || normalized === "#0d9488" || normalized === "#0f766e") {
    return fallback;
  }
  return color;
};

/**
 * Capitalizes a membership billing cycle label (e.g. monthly -> Monthly).
 */
export const formatCycleLabel = (cycle) => {
  const value = String(cycle || "monthly").trim();
  return value ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : "Monthly";
};

/**
 * Maps internal plan types to readable badge labels.
 */
export const getPlanTypeLabel = (planType) => {
  switch (planType) {
    case "paid":
      return "Paid Subscription";
    case "tier_spend":
      return "Spend Tier";
    case "tier_visits":
      return "Visit Tier";
    default:
      return "Membership";
  }
};

/**
 * Formats an amount using plan/branch/membership currency metadata.
 */
export const createMembershipAmountFormatter = (currencyMeta, selectedBranch) => (val, source = null) => {
  const ref =
    source?.currencysymbol || source?.currency
      ? source
      : currencyMeta || selectedBranch || {};
  return formatCurrency(
    val,
    ref.decimal ?? 2,
    ref.thousandseparator || ",",
    ref.decimalseparator || ".",
    ref.currencysymbol || "$",
    ref.currencyposition || "left"
  );
};

/**
 * Builds structured perk bullet items from a membership plan or planSnapshot object.
 */
export const buildPlanPerks = (plan, formatAmt, { compact = false } = {}) => {
  const perks = [];
  const benefits = plan?.benefits || {};

  if (Number(benefits.discountValue || 0) > 0) {
    perks.push({
      key: "discount",
      text:
        benefits.discountType === "percentage"
          ? `${benefits.discountValue}% discount on orders`
          : `${formatAmt(benefits.discountValue, plan)} off orders`,
    });
  }

  if (benefits.discountType !== "fixed" && Number(benefits.maxDiscountAmount || 0) > 0) {
    perks.push({
      key: "max-discount",
      text: `Max discount per order: ${formatAmt(benefits.maxDiscountAmount, plan)}`,
    });
  }

  if (Number(benefits.minOrderAmount || 0) > 0) {
    perks.push({
      key: "min-order",
      text: `Minimum order amount: ${formatAmt(benefits.minOrderAmount, plan)}`,
    });
  }

  if (Number(benefits.monthlyDiscountLimit || 0) > 0) {
    perks.push({
      key: "monthly-cap",
      text: `Monthly discount cap: ${formatAmt(benefits.monthlyDiscountLimit, plan)}`,
    });
  }

  if (benefits.freeDelivery) {
    perks.push({
      key: "free-delivery",
      text: "Free Delivery on eligible orders",
    });
    if (Number(benefits.freeDeliveryMinOrder || 0) > 0) {
      perks.push({
        key: "free-delivery-min",
        text: `Free delivery minimum order: ${formatAmt(benefits.freeDeliveryMinOrder, plan)}`,
      });
    }
  }

  if (benefits.priorityReservation) {
    perks.push({ key: "priority-res", text: "Priority Table Reservation" });
  }

  const allowances = Array.isArray(plan?.itemAllowances) ? plan.itemAllowances : [];
  if (compact) {
    if (allowances.length > 0) {
      perks.push({
        key: "allowance-summary",
        text: `${allowances.length} Free Item Allowance${allowances.length > 1 ? "s" : ""} Included`,
      });
    }
  } else {
    allowances.forEach((a, idx) => {
      perks.push({
        key: `allowance-${a.itemid}_${idx}`,
        text: `Free ${a.itemname || `Item #${a.itemid}`} (${a.maxQtyPerPeriod || 1}/${formatAllowancePeriod(a.period)})`,
      });
    });
  }

  if (plan?.planType === "tier_spend") {
    const windowText =
      Number(plan.lookbackDays || 0) > 0 ? ` within ${plan.lookbackDays} days` : " (lifetime)";
    perks.push({
      key: "tier-spend",
      text: `Unlocks at ${formatAmt(plan.minSpend || 0, plan)} spend${windowText}`,
    });
  } else if (plan?.planType === "tier_visits") {
    const windowText =
      Number(plan.lookbackDays || 0) > 0 ? ` within ${plan.lookbackDays} days` : " (lifetime)";
    perks.push({
      key: "tier-visits",
      text: `Unlocks after ${plan.minOrders || 0} completed visits${windowText}`,
    });
  }

  return perks;
};

/**
 * Generates and downloads a PDF payment receipt for any membership payment history entry.
 */
export const downloadMembershipReceiptPdf = async ({
  membership,
  paymentRow,
  businessName,
  businessLogoUrl = "",
  formatAmt,
}) => {
  if (!membership || !paymentRow) return;
  const snap = membership.planname ? membership : (membership.planSnapshot || membership);
  const planTypeLabel = getPlanTypeLabel(snap.planType);
  const perks = buildPlanPerks(snap, (v) => formatAmt(v, membership), { compact: false });

  await generateMembershipInvoicePdf({
    membership,
    paymentRow,
    businessName,
    businessLogoUrl,
    formatAmt,
    planTypeLabel,
    perks,
    allowancePeriodFormatter: formatAllowancePeriod,
  });
};
