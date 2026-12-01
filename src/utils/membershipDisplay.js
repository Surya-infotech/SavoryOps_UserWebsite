import { jsPDF } from "jspdf";
import { formatCurrency } from "./formatCurrency.js";
import { formatAllowancePeriod } from "./membershipService.js";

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

  if (Number(benefits.maxDiscountAmount || 0) > 0) {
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
export const downloadMembershipReceiptPdf = ({ membership, paymentRow, businessName, formatAmt }) => {
  if (!membership || !paymentRow) return;
  const doc = new jsPDF();
  const planName = membership.planname || membership.planSnapshot?.planname || "-";
  doc.setFontSize(18);
  doc.text(businessName || membership.businessname || "SavoryOps Membership", 18, 22);
  doc.setFontSize(11);
  doc.text("Official Membership Payment Receipt", 18, 30);
  doc.line(18, 34, 192, 34);
  doc.text(`Invoice No: ${paymentRow.invoiceNo || paymentRow.transactionRef || "-"}`, 18, 44);
  doc.text(`Member Name: ${membership.customername || "-"}`, 18, 52);
  doc.text(`Member Code: ${membership.memberCode || "-"}`, 18, 60);
  doc.text(`Plan: ${planName}`, 18, 68);
  doc.text(`Date: ${paymentRow.paidAt ? new Date(paymentRow.paidAt).toLocaleString() : "-"}`, 18, 76);
  doc.text(`Method: ${paymentRow.paymentMethod || paymentRow.provider || "Online"}`, 18, 84);
  doc.text(`Subtotal: ${formatAmt(paymentRow.amount || 0, membership)}`, 18, 94);
  doc.text(`Tax: ${formatAmt(paymentRow.taxAmount || 0, membership)}`, 18, 102);
  doc.setFontSize(13);
  doc.text(`Total Paid: ${formatAmt(paymentRow.totalAmount || 0, membership)}`, 18, 114);
  doc.save(`${paymentRow.invoiceNo || membership.memberCode || "membership-receipt"}.pdf`);
};
