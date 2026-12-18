import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import { formatPhoneNumberIntl, parsePhoneNumber } from "react-phone-number-input";
import { formatMembershipDateValue } from "./membershipService.js";

const escapeHtml = (value) =>
  String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/**
 * Formats stored raw or E.164 phone numbers into readable international spacing
 * (e.g. "917621908664" -> "+91 76219 08664") when valid.
 */
const formatPhoneDisplay = (value) => {
  const raw = String(value ?? "").trim();
  if (!raw) return "-";
  const normalized = raw.replace(/[^\d+]/g, "");
  if (!normalized) return raw;

  const candidates = normalized.startsWith("+")
    ? [normalized]
    : [`+${normalized}`, normalized];

  for (const candidate of candidates) {
    const parsed = parsePhoneNumber(candidate);
    if (parsed && parsed.isValid()) {
      return parsed.formatInternational();
    }
  }

  if (normalized.startsWith("+")) {
    const formatted = formatPhoneNumberIntl(normalized);
    if (formatted) return formatted;
  }

  return raw;
};

const loadImageAsBase64 = async (url) => {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:")) return trimmed;

  try {
    const response = await fetch(trimmed, { mode: "cors" });
    if (!response.ok) throw new Error("Fetch failed");
    const blob = await response.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    try {
      return await new Promise((resolve) => {
        const img = new window.Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
          try {
            const canvas = document.createElement("canvas");
            canvas.width = img.naturalWidth || img.width;
            canvas.height = img.naturalHeight || img.height;
            const ctx = canvas.getContext("2d");
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL("image/png"));
          } catch {
            resolve(null);
          }
        };
        img.onerror = () => resolve(null);
        img.src = trimmed;
      });
    } catch {
      return null;
    }
  }
};

const buildInvoiceStyles = () => `
  @page {
    size: A4;
    margin: 0;
  }
  .mem-invoice-wrapper {
    box-sizing: border-box;
    font-family: Arial, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    margin: 0 auto;
    padding: 16px;
    background-color: #ffffff;
    color: #1e293b;
    font-size: 12px;
    line-height: 1.4;
    width: 100%;
    max-width: 794px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .mem-invoice-wrapper * {
    box-sizing: border-box;
  }
  .mem-invoice-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding: 16px 18px;
    border-radius: 10px;
    border: 1px solid #e2e8f0;
    border-top: 4px solid #028802;
    background: #ffffff;
    margin-bottom: 14px;
  }
  .mem-header-left {
    display: flex;
    align-items: center;
    gap: 14px;
    min-width: 0;
  }
  .mem-logo {
    width: 62px;
    height: 62px;
    object-fit: contain;
    border-radius: 8px;
    border: 1px solid #e2e8f0;
    background: #f8fafc;
    flex-shrink: 0;
  }
  .mem-header-titles h1 {
    margin: 0 0 3px 0;
    font-size: 18px;
    font-weight: 800;
    color: #028802;
    letter-spacing: 0.4px;
    text-transform: uppercase;
  }
  .mem-header-titles h2 {
    margin: 0 0 2px 0;
    font-size: 15px;
    font-weight: 700;
    color: #0f172a;
  }
  .mem-header-titles p {
    margin: 0;
    font-size: 11px;
    color: #64748b;
  }
  .mem-header-right {
    text-align: right;
    flex-shrink: 0;
  }
  .mem-invoice-no {
    font-size: 13px;
    font-weight: 800;
    color: #0f172a;
    margin-bottom: 3px;
  }
  .mem-invoice-date {
    font-size: 11px;
    color: #64748b;
    margin-bottom: 5px;
  }
  .mem-status-pill {
    display: inline-block;
    padding: 3px 9px;
    border-radius: 9999px;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 0.4px;
    text-transform: uppercase;
    background: #dcfce7;
    color: #15803d;
    border: 1px solid #bbf7d0;
  }
  .mem-status-pill.is-refunded {
    background: #fee2e2;
    color: #b91c1c;
    border-color: #fecaca;
  }
  .mem-status-pill.is-scheduled {
    background: #dbeafe;
    color: #1d4ed8;
    border-color: #bfdbfe;
  }
  .mem-grid-two {
    display: flex;
    gap: 14px;
    margin-bottom: 14px;
  }
  .mem-card {
    flex: 1 1 0;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 12px 14px;
    min-width: 0;
  }
  .mem-card-title {
    margin: 0 0 9px 0;
    padding-bottom: 6px;
    border-bottom: 1px solid #f1f5f9;
    font-size: 12px;
    font-weight: 800;
    color: #028802;
    text-transform: uppercase;
    letter-spacing: 0.4px;
  }
  .mem-info-row {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 3px 0;
    font-size: 11px;
  }
  .mem-info-label {
    color: #64748b;
    font-weight: 600;
    flex-shrink: 0;
  }
  .mem-info-value {
    color: #0f172a;
    font-weight: 700;
    text-align: right;
    word-break: break-word;
  }
  .mem-pass-card-inner {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: 12px;
  }
  .mem-pass-rows {
    flex: 1;
    min-width: 0;
  }
  .mem-qr-box {
    text-align: center;
    padding: 5px;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    background: #f8fafc;
    flex-shrink: 0;
  }
  .mem-qr-box img {
    width: 72px;
    height: 72px;
    display: block;
  }
  .mem-qr-code-text {
    margin-top: 3px;
    font-size: 9px;
    font-weight: 800;
    color: #0f172a;
    font-family: monospace;
  }
  .mem-txn-bar {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 10px 18px;
    padding: 10px 14px;
    border-radius: 10px;
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    margin-bottom: 14px;
    font-size: 11px;
  }
  .mem-txn-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .mem-txn-item span:first-child {
    font-size: 9.5px;
    text-transform: uppercase;
    color: #64748b;
    font-weight: 700;
  }
  .mem-txn-item span:last-child {
    font-weight: 700;
    color: #0f172a;
  }
  .mem-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 14px;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    overflow: hidden;
  }
  .mem-table th {
    background: #f0fdf4;
    color: #166534;
    font-size: 11px;
    font-weight: 800;
    text-transform: uppercase;
    letter-spacing: 0.3px;
    padding: 9px 12px;
    text-align: left;
    border-bottom: 1px solid #bbf7d0;
  }
  .mem-table td {
    padding: 10px 12px;
    font-size: 11.5px;
    color: #1e293b;
    border-bottom: 1px solid #f1f5f9;
    vertical-align: top;
  }
  .mem-table tr:last-child td {
    border-bottom: none;
  }
  .mem-item-sub {
    margin-top: 3px;
    font-size: 10.5px;
    color: #64748b;
  }
  .mem-num-col {
    text-align: right !important;
    white-space: nowrap;
    font-weight: 700;
  }
  .mem-bottom-grid {
    display: flex;
    gap: 14px;
    align-items: flex-start;
    margin-bottom: 14px;
  }
  .mem-perks-card {
    flex: 1.25 1 0;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 12px 14px;
  }
  .mem-perks-list {
    margin: 0;
    padding-left: 16px;
    color: #334155;
    font-size: 11px;
  }
  .mem-perks-list li {
    margin-bottom: 4px;
  }
  .mem-summary-card {
    flex: 0.95 1 0;
    background: #ffffff;
    border: 1px solid #e2e8f0;
    border-radius: 10px;
    padding: 12px 14px;
  }
  .mem-sum-row {
    display: flex;
    justify-content: space-between;
    gap: 10px;
    padding: 4px 0;
    font-size: 11.5px;
    color: #334155;
  }
  .mem-sum-sub {
    color: #64748b;
    font-size: 10.5px;
  }
  .mem-sum-total {
    margin-top: 6px;
    padding-top: 8px;
    border-top: 2px solid #028802;
    font-size: 14px;
    font-weight: 800;
    color: #028802;
  }
  .mem-footer {
    text-align: center;
    padding: 12px 14px;
    border-top: 1px solid #e2e8f0;
    background: #f8fafc;
    border-radius: 10px;
    font-size: 10.5px;
    color: #64748b;
  }
  .mem-footer strong {
    display: block;
    color: #0f172a;
    font-size: 11.5px;
    margin-bottom: 3px;
  }
`;

/**
 * Generates and downloads a styled A4 PDF membership invoice containing customer,
 * plan, benefits, payment transaction, and tax breakdown details.
 */
export const generateMembershipInvoicePdf = async ({
  membership,
  paymentRow,
  businessName,
  businessLogoUrl = "",
  formatAmt,
  planTypeLabel,
  perks = [],
  allowancePeriodFormatter,
  translations = {},
}) => {
  if (!membership || !paymentRow) return;

  const snap = membership.planname ? membership : (membership.planSnapshot || membership);
  const logoSrc = await loadImageAsBase64(businessLogoUrl || membership.businessImageUrl || "");
  const resolvedPlanTypeLabel = planTypeLabel || translations.membership;
  const resolveAllowancePeriod = allowancePeriodFormatter || ((p) => String(p || translations.monthly));

  const invoiceNo = paymentRow.invoiceNo || paymentRow.transactionRef || membership.memberCode || "MEM-INV";
  const txRef = paymentRow.transactionRef || "-";
  const paidDate =
    paymentRow.paidAtDateTimeFormatted ||
    formatMembershipDateValue(paymentRow.paidAt, membership.dateTimeSettings, true) ||
    "-";
  const validFrom =
    membership.startDateFormatted ||
    formatMembershipDateValue(membership.startDate, membership.dateTimeSettings, false) ||
    "-";
  const validUntil = membership.endDate
    ? membership.endDateFormatted ||
    formatMembershipDateValue(membership.endDate, membership.dateTimeSettings, false) ||
    "-"
    : translations.lifetime;

  const paymentStatusRaw = String(paymentRow.paymentStatus || translations.paid);
  const isRefunded = paymentStatusRaw.toLowerCase() === "refunded";
  const memberStatusRaw = String(membership.status || "active").toUpperCase();
  const statusPillClass = isRefunded
    ? "is-refunded"
    : memberStatusRaw === "SCHEDULED"
      ? "is-scheduled"
      : "";

  const methodDisplay = paymentRow.provider
    ? `${paymentRow.paymentMethod || translations.online} (${String(paymentRow.provider).toUpperCase()})`
    : paymentRow.paymentMethod || translations.online;

  // Build itemized subtotal lines that match paymentRow.amount
  const subtotalAmt = Number(paymentRow.amount || 0);
  const planPrice = Number(snap.price || 0);
  const signupFee = Number(snap.signupFee || 0);
  const includesSignupFee =
    signupFee > 0 && Math.abs(planPrice + signupFee - subtotalAmt) < 0.05;

  const lineItems = [
    {
      title: snap.planname || translations.membership,
      subtitle: "",
      total: includesSignupFee ? planPrice : subtotalAmt,
    },
  ];
  if (includesSignupFee) {
    lineItems.push({
      title: translations.onetimemembershipsignupfee,
      subtitle: translations.initialenrollmentactivation,
      total: signupFee,
    });
  }

  // Exclusive tax details breakdown (inclusive taxes remain embedded in subtotal)
  const taxList = Array.isArray(snap.taxes) ? snap.taxes : [];
  const exclusiveTaxList = taxList.filter(
    (t) => String(t?.taxcomputation || "exclusive").toLowerCase() !== "inclusive"
  );
  const totalTaxAmt = Number(paymentRow.taxAmount || 0);
  const taxRowsHtml =
    exclusiveTaxList.length > 0
      ? exclusiveTaxList
        .map((t) => {
          const rateStr =
            String(t.taxtype || "").toLowerCase() === "percentage"
              ? `${Number(t.price || 0)}%`
              : formatAmt(t.price || 0, membership);
          const amtForLine =
            String(t.taxtype || "").toLowerCase() === "percentage"
              ? (subtotalAmt * Number(t.price || 0)) / 100
              : Number(t.price || 0);
          return `
              <div class="mem-sum-row mem-sum-sub">
                <span>${escapeHtml(t.taxname || `${translations.tax} #${t.taxid}`)} (${escapeHtml(rateStr)})</span>
                <span>${escapeHtml(formatAmt(amtForLine, membership))}</span>
              </div>
            `;
        })
        .join("")
      : "";

  const allowances = Array.isArray(snap.itemAllowances) ? snap.itemAllowances : [];
  const allowanceBullets = allowances.map(
    (a) =>
      `${translations.free} ${a.itemname || `${translations.item} #${a.itemid}`} (${a.maxQtyPerPeriod || 1}/${resolveAllowancePeriod(a.period)})`
  );
  const allPerks = [
    ...perks.filter((p) => !String(p.key || "").startsWith("allowance-")).map((p) => p.text),
    ...allowanceBullets,
  ];
  if (snap.benefits?.birthdayPerkText) {
    allPerks.push(`${translations.birthdayperk}: ${snap.benefits.birthdayPerkText}`);
  }

  const resolvedBizName = businessName || membership.businessname || translations.businessname;
  const resolvedBranchName = membership.branchname || "";

  const html = `
    <div class="mem-invoice-wrapper">
      <div class="mem-invoice-header">
        <div class="mem-header-left">
          ${logoSrc ? `<img class="mem-logo" src="${escapeHtml(logoSrc)}" alt="${escapeHtml(resolvedBizName)}" />` : ""}
          <div class="mem-header-titles">
            <h1>${escapeHtml(translations.membershipinvoice)}</h1>
            <h2>${escapeHtml(resolvedBizName)}</h2>
            ${resolvedBranchName ? `<p>${escapeHtml(resolvedBranchName)}</p>` : ""}
          </div>
        </div>
        <div class="mem-header-right">
          <div class="mem-invoice-no">${escapeHtml(invoiceNo)}</div>
          <div class="mem-invoice-date">${escapeHtml(translations.issued)}: ${escapeHtml(paidDate)}</div>
          <span class="mem-status-pill ${statusPillClass}">${escapeHtml(
    isRefunded ? translations.Refunded : (translations[memberStatusRaw.toLowerCase()] || memberStatusRaw)
  )}</span>
        </div>
      </div>

      <div class="mem-grid-two">
        <div class="mem-card">
          <h3 class="mem-card-title">${escapeHtml(translations.billedto)}</h3>
          <div class="mem-info-row">
            <span class="mem-info-label">${escapeHtml(translations.customername)}</span>
            <span class="mem-info-value">${escapeHtml(membership.customername || "-")}</span>
          </div>
          <div class="mem-info-row">
            <span class="mem-info-label">${escapeHtml(translations.phone)}</span>
            <span class="mem-info-value">${escapeHtml(formatPhoneDisplay(membership.customerphone))}</span>
          </div>
          ${membership.customeremail ? `
            <div class="mem-info-row">
              <span class="mem-info-label">${escapeHtml(translations.customeremail)}</span>
              <span class="mem-info-value">${escapeHtml(membership.customeremail)}</span>
            </div>
          ` : ""}
          <div class="mem-info-row">
            <span class="mem-info-label">${escapeHtml(translations.membercode)}</span>
            <span class="mem-info-value">${escapeHtml(membership.memberCode || "-")}</span>
          </div>
          <div class="mem-info-row">
            <span class="mem-info-label">${escapeHtml(translations.channel)}</span>
            <span class="mem-info-value">${escapeHtml(String(membership.enrollmentChannel || translations.website).replace(/_/g, " ").toUpperCase())}</span>
          </div>
        </div>

        <div class="mem-card">
          <h3 class="mem-card-title">${escapeHtml(translations.membershippassdetails)}</h3>
          <div class="mem-pass-card-inner">
            <div class="mem-pass-rows">
              <div class="mem-info-row">
                <span class="mem-info-label">${escapeHtml(translations.plan)}</span>
                <span class="mem-info-value">${escapeHtml(snap.planname || "-")}</span>
              </div>
              <div class="mem-info-row">
                <span class="mem-info-label">${escapeHtml(translations.tier)}</span>
                <span class="mem-info-value">${escapeHtml(resolvedPlanTypeLabel)}</span>
              </div>
              <div class="mem-info-row">
                <span class="mem-info-label">${escapeHtml(translations.validfrom)}</span>
                <span class="mem-info-value">${escapeHtml(validFrom)}</span>
              </div>
              <div class="mem-info-row">
                <span class="mem-info-label">${escapeHtml(translations.validuntil)}</span>
                <span class="mem-info-value">${escapeHtml(validUntil)}</span>
              </div>
            </div>
            ${membership.qrCodeDataUrl ? `
              <div class="mem-qr-box">
                <img src="${escapeHtml(membership.qrCodeDataUrl)}" alt="${escapeHtml(translations.memberpassqr)}" />
                <div class="mem-qr-code-text">${escapeHtml(membership.memberCode || "")}</div>
              </div>
            ` : ""}
          </div>
        </div>
      </div>

      <div class="mem-txn-bar">
        <div class="mem-txn-item">
          <span>${escapeHtml(translations.transactionref)}</span>
          <span>${escapeHtml(txRef)}</span>
        </div>
        <div class="mem-txn-item">
          <span>${escapeHtml(translations.paymentmethod)}</span>
          <span>${escapeHtml(methodDisplay)}</span>
        </div>
        <div class="mem-txn-item">
          <span>${escapeHtml(translations.paidat)}</span>
          <span>${escapeHtml(paidDate)}</span>
        </div>
        <div class="mem-txn-item">
          <span>${escapeHtml(translations.paymentstatus)}</span>
          <span>${escapeHtml(paymentStatusRaw)}</span>
        </div>
      </div>

      <table class="mem-table">
        <thead>
          <tr>
            <th>${escapeHtml(translations.description)}</th>
            <th class="mem-num-col" style="width: 120px;">${escapeHtml(translations.amount)}</th>
          </tr>
        </thead>
        <tbody>
          ${lineItems
      .map(
        (item) => `
            <tr>
              <td>
                <strong>${escapeHtml(item.title)}</strong>
                ${item.subtitle ? `<div class="mem-item-sub">${escapeHtml(item.subtitle)}</div>` : ""}
              </td>
              <td class="mem-num-col">${escapeHtml(formatAmt(item.total, membership))}</td>
            </tr>
          `
      )
      .join("")}
        </tbody>
      </table>

      <div class="mem-bottom-grid">
        <div class="mem-perks-card">
          <h3 class="mem-card-title">${escapeHtml(translations.includedplanbenefits)}</h3>
          ${allPerks.length > 0
      ? `<ul class="mem-perks-list">${allPerks.map((text) => `<li>${escapeHtml(text)}</li>`).join("")}</ul>`
      : `<p style="margin: 0; font-size: 11px; color: #64748b;">${escapeHtml(translations.standardperksapplied)}</p>`
    }
          ${Array.isArray(snap.ordertypes) && snap.ordertypes.length > 0
      ? `<p style="margin: 8px 0 0; font-size: 10.5px; color: #475569;"><strong>${escapeHtml(translations.validordertypes)}:</strong> ${escapeHtml(snap.ordertypes.join(", "))}</p>`
      : ""
    }
        </div>

        <div class="mem-summary-card">
          <h3 class="mem-card-title">${escapeHtml(translations.paymentsummary)}</h3>
          <div class="mem-sum-row">
            <span>${escapeHtml(translations.subtotal)}</span>
            <strong>${escapeHtml(formatAmt(subtotalAmt, membership))}</strong>
          </div>
          ${taxRowsHtml}
          <div class="mem-sum-row">
            <span>${escapeHtml(translations.totaltax)}</span>
            <strong>${escapeHtml(formatAmt(totalTaxAmt, membership))}</strong>
          </div>
          <div class="mem-sum-row mem-sum-total">
            <span>${escapeHtml(translations.totalpaid)}</span>
            <span>${escapeHtml(formatAmt(paymentRow.totalAmount || 0, membership))}</span>
          </div>
        </div>
      </div>

      <div class="mem-footer">
        <strong>${escapeHtml(translations.thankyoubecomingmember)} ${escapeHtml(resolvedBizName)}!</strong>
        <span>${escapeHtml(translations.computerbasedmembershipinvoice)}</span>
      </div>
    </div>
  `;

  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "0";
  iframe.style.width = "794px";
  iframe.style.height = "1200px";
  iframe.style.border = "none";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  iframe.style.zIndex = "-99999";
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow.document;
    iframeDoc.open();
    iframeDoc.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="UTF-8" />
          <style>
            html, body { margin: 0; padding: 0; background-color: #ffffff; }
            ${buildInvoiceStyles()}
          </style>
        </head>
        <body>${html}</body>
      </html>
    `);
    iframeDoc.close();

    const images = Array.from(iframeDoc.images || []);
    if (images.length > 0) {
      await Promise.all(
        images.map((img) => {
          if (img.complete) {
            return typeof img.decode === "function" ? img.decode().catch(() => { }) : Promise.resolve();
          }
          return new Promise((resolve) => {
            img.onload = () => {
              if (typeof img.decode === "function") {
                img.decode().catch(() => { }).then(resolve);
              } else {
                resolve();
              }
            };
            img.onerror = () => resolve();
          });
        })
      );
    }

    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    await new Promise((resolve) => setTimeout(resolve, 120));

    const targetEl = iframeDoc.querySelector(".mem-invoice-wrapper") || iframeDoc.body;
    const captureHeight = targetEl.scrollHeight || targetEl.offsetHeight || 900;

    const canvas = await html2canvas(targetEl, {
      scale: 2,
      useCORS: true,
      logging: false,
      backgroundColor: "#ffffff",
      width: 794,
      height: captureHeight,
      windowWidth: 794,
      windowHeight: captureHeight,
    });

    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
      compress: true,
    });

    const pageW = doc.internal.pageSize.getWidth();
    const pageH = doc.internal.pageSize.getHeight();
    const margin = 8;
    const contentW = pageW - margin * 2;
    const contentH = pageH - margin * 2;

    const imgW = contentW;
    const imgH = (canvas.height * imgW) / canvas.width;

    if (imgH <= contentH) {
      doc.addImage(canvas.toDataURL("image/png", 1.0), "PNG", margin, margin, imgW, imgH, undefined, "FAST");
    } else {
      const pageHeightPx = Math.floor((contentH / imgW) * canvas.width);
      const totalPages = Math.ceil(canvas.height / pageHeightPx);
      for (let i = 0; i < totalPages; i++) {
        if (i > 0) doc.addPage();
        const sourceY = i * pageHeightPx;
        const sourceHeight = Math.min(pageHeightPx, canvas.height - sourceY);
        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = canvas.width;
        pageCanvas.height = sourceHeight;
        const pctx = pageCanvas.getContext("2d");
        pctx.fillStyle = "#ffffff";
        pctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        pctx.drawImage(canvas, 0, sourceY, canvas.width, sourceHeight, 0, 0, canvas.width, sourceHeight);
        doc.addImage(
          pageCanvas.toDataURL("image/png", 1.0),
          "PNG",
          margin,
          margin,
          imgW,
          (sourceHeight * imgW) / canvas.width,
          undefined,
          "FAST"
        );
      }
    }

    const safeFileRef = String(invoiceNo).replace(/[^\w-]/g, "");
    doc.save(`${safeFileRef || "membership-invoice"}.pdf`);
  } finally {
    if (document.body.contains(iframe)) {
      document.body.removeChild(iframe);
    }
  }
};
