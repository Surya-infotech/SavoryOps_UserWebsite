import { jsPDF } from "jspdf";
import html2canvas from "html2canvas";
import {
  formatOrderDateTime,
  formatOrderPrice,
  consolidateOrderItems,
  isWeightedOrderItem,
  formatOrderItemWeightLabel,
  getOrderItemAddonMultiplier,
  getOrderItemBaseAmount,
} from "./orderHelpers.js";

const escapeHtml = (value) =>
  String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

/**
 * Normalizes a base64 string or data URI into a valid data URI.
 */
const normalizeBase64Image = (base64) => {
  if (!base64 || typeof base64 !== "string") return null;
  const trimmed = base64.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:")) return trimmed;

  // Detect mime type from raw base64 header or default to png
  let mime = "image/png";
  if (trimmed.startsWith("/9j/")) {
    mime = "image/jpeg";
  } else if (trimmed.startsWith("iVBOR")) {
    mime = "image/png";
  } else if (trimmed.startsWith("R0lGOD")) {
    mime = "image/gif";
  } else if (trimmed.startsWith("UklGR")) {
    mime = "image/webp";
  } else if (trimmed.startsWith("PHN2Zy") || trimmed.startsWith("PD94b")) {
    mime = "image/svg+xml";
  }

  return `data:${mime};base64,${trimmed}`;
};

/**
 * Extracts and resolves the base64 logo from orderData if provided by the backend.
 */
const getLogoBase64FromOrder = (orderData) => {
  if (!orderData || typeof orderData !== "object") return null;
  const candidate = orderData.logobase64;
  if (candidate && typeof candidate === "string" && candidate.trim()) {
    return normalizeBase64Image(candidate);
  }
  return null;
};

/**
 * Loads an image URL as base64 data URL to prevent cross-origin canvas tainting in html2canvas.
 */
const loadLogoAsBase64 = async (url) => {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("data:")) return normalizeBase64Image(trimmed);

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

/**
 * CSS stylesheet exactly matching SavoryOps_UserApp/src/utils/invoiceTemplate.js
 */
const generateInvoiceStyles = () => `
  @page {
    size: A4;
    margin: 0;
  }
  .invoice-wrapper {
    box-sizing: border-box;
    font-family: Arial, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    margin: 0 auto;
    padding: 0;
    background-color: #ffffff;
    color: #333333;
    font-size: 12px;
    line-height: 1.35;
    width: 100%;
    max-width: 794px;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .invoice-wrapper * {
    box-sizing: border-box;
  }
  .invoice-wrapper .header {
    text-align: center;
    border-bottom: 2px solid #28a745;
    padding-bottom: 10px;
    margin-bottom: 15px;
    background-color: #ffffff;
    padding: 15px;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    position: relative;
    min-height: 95px;
    box-sizing: border-box;
  }
  .invoice-wrapper .logo {
    position: absolute;
    left: 15px;
    top: 15px;
    width: 70px;
    height: 70px;
    max-width: 70px;
    max-height: 70px;
    object-fit: contain;
    border-radius: 4px;
    display: block;
  }
  .invoice-wrapper .header-content {
    margin: 0 95px;
    min-height: 65px;
    display: flex;
    flex-direction: column;
    justify-content: center;
  }
  .invoice-wrapper .header-content.no-logo {
    margin: 0 95px;
  }
  .invoice-wrapper .header h1 {
    color: #28a745;
    margin: 0 0 5px 0;
    font-size: 20px;
    font-weight: bold;
    text-transform: capitalize;
    letter-spacing: 0.2px;
  }
  .invoice-wrapper .header h2 {
    color: #333333;
    margin: 0 0 6px 0;
    font-size: 16px;
    font-weight: 600;
  }
  .invoice-wrapper .header p {
    margin: 0;
    font-size: 11px;
    color: #666666;
  }
  .invoice-wrapper .header-date {
    position: absolute;
    right: 15px;
    bottom: 15px;
    text-align: right;
    font-size: 11px;
    color: #444444;
  }
  .invoice-wrapper .order-info {
    margin-bottom: 15px;
    width: 100%;
    box-sizing: border-box;
  }
  .invoice-wrapper .order-info-row-full {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 15px;
  }
  .invoice-wrapper .order-info-row-full .info-item {
    display: flex;
    align-items: center;
    padding: 0;
  }
  .invoice-wrapper .info-row-wrapper {
    display: flex;
    gap: 15px;
    margin-bottom: 15px;
    flex-wrap: wrap;
  }
  .invoice-wrapper .info-card {
    flex: 1 1 0;
    background-color: #ffffff;
    padding: 12px;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    min-width: 0;
    box-sizing: border-box;
  }
  .invoice-wrapper .info-card h3 {
    color: #28a745;
    border-bottom: 1px solid #eeeeee;
    padding-bottom: 5px;
    margin: 0 0 10px 0;
    font-size: 14px;
    font-weight: 600;
  }
  .invoice-wrapper .info-list {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }
  .invoice-wrapper .info-item {
    display: flex;
    align-items: flex-start;
    padding: 2px 0;
    font-size: 11px;
    line-height: 1.35;
  }
  .invoice-wrapper .order-info-row {
    justify-content: space-between;
    gap: 10px;
  }
  .invoice-wrapper .info-pair {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .invoice-wrapper .info-pair-right {
    justify-content: flex-end;
  }
  .invoice-wrapper .info-label {
    font-weight: bold;
    color: #555555;
    font-size: 11px;
    flex-shrink: 0;
  }
  .invoice-wrapper .info-value {
    color: #333333;
    font-size: 11px;
    margin-left: 5px;
    word-break: break-word;
  }
  .invoice-wrapper .status-badge {
    background-color: #28a745;
    color: #ffffff;
    padding: 2px 6px;
    border-radius: 8px;
    font-size: 10px;
    font-weight: bold;
    margin-left: 5px;
    text-transform: capitalize;
  }
  .invoice-wrapper .status-pending {
    background-color: #ffc107;
    color: #333333;
  }
  .invoice-wrapper .status-completed {
    background-color: #28a745;
    color: #ffffff;
  }
  .invoice-wrapper .status-unpaid {
    background-color: #dc3545;
    color: #ffffff;
  }
  .invoice-wrapper .status-paid {
    background-color: #28a745;
    color: #ffffff;
  }
  .invoice-wrapper .status-refunded {
    background-color: #8b5cf6;
    color: #ffffff;
  }
  .invoice-wrapper .status-void {
    background-color: #64748b;
    color: #ffffff;
  }
  .invoice-wrapper .items-section-title {
    color: #28a745;
    margin: 0 0 10px 0;
    font-size: 14px;
    font-weight: bold;
  }
  .invoice-wrapper .items-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 15px;
    background-color: #ffffff;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid #dddddd;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    font-size: 11px;
  }
  .invoice-wrapper .items-table th,
  .invoice-wrapper .items-table td {
    border: 1px solid #dddddd;
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
  }
  .invoice-wrapper .price-column,
  .invoice-wrapper .amount-column {
    text-align: right !important;
  }
  .invoice-wrapper .items-table th {
    background-color: #28a745;
    color: #ffffff;
    font-weight: bold;
    font-size: 11px;
  }
  .invoice-wrapper .items-table tr:nth-child(even) {
    background-color: #f9f9f9;
  }
  .invoice-wrapper .addon-item {
    margin-left: 15px;
    font-style: italic;
    color: #666666;
    font-size: 10px;
    display: block;
    margin-top: 2px;
  }
  .invoice-wrapper .special-instructions {
    color: #dc3545;
    font-style: italic;
    margin-top: 3px;
    font-size: 10px;
    display: block;
  }
  .invoice-wrapper .summary {
    margin-top: 15px;
    background-color: #ffffff;
    padding: 15px;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    box-sizing: border-box;
  }
  .invoice-wrapper .summary h3 {
    color: #28a745;
    border-bottom: 1px solid #eeeeee;
    padding-bottom: 5px;
    margin: 0 0 10px 0;
    font-size: 14px;
    font-weight: 600;
  }
  .invoice-wrapper .summary-row {
    display: flex;
    justify-content: space-between;
    margin-bottom: 5px;
    padding: 2px 0;
    font-size: 11px;
    color: #444444;
  }
  .invoice-wrapper .total-row {
    font-weight: bold;
    font-size: 14px;
    border-top: 2px solid #28a745;
    padding-top: 8px;
    margin-top: 8px;
    color: #28a745;
  }
  .invoice-wrapper .cancelled-section-title {
    color: #dc2626;
    margin: 18px 0 10px 0;
    font-size: 14px;
    font-weight: bold;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .invoice-wrapper .cancelled-section-title::before {
    content: "";
    display: inline-block;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background-color: #dc2626;
  }
  .invoice-wrapper .cancelled-items-table {
    width: 100%;
    border-collapse: collapse;
    margin-bottom: 15px;
    background-color: #ffffff;
    border-radius: 6px;
    overflow: hidden;
    border: 1px solid #fecaca;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    font-size: 11px;
  }
  .invoice-wrapper .cancelled-items-table th {
    background-color: #dc2626;
    color: #ffffff;
    font-weight: bold;
    font-size: 11px;
    padding: 6px 8px;
    border: 1px solid #dc2626;
    text-align: left;
  }
  .invoice-wrapper .cancelled-items-table td {
    border: 1px solid #fee2e2;
    padding: 6px 8px;
    text-align: left;
    vertical-align: top;
  }
  .invoice-wrapper .cancelled-items-table tr:nth-child(even) {
    background-color: #fffbfb;
  }
  .invoice-wrapper .cancelled-badge {
    display: inline-block;
    background-color: #fee2e2;
    color: #dc2626;
    border: 1px solid #fca5a5;
    border-radius: 4px;
    padding: 1px 6px;
    font-size: 9px;
    font-weight: bold;
    margin-left: 6px;
    text-transform: uppercase;
    letter-spacing: 0.3px;
    vertical-align: middle;
  }
  .invoice-wrapper .cancelled-item-name {
    color: #991b1b;
  }
  .invoice-wrapper .cancellation-info-box {
    margin-top: 6px;
    padding: 6px 8px;
    background-color: #fef2f2;
    border: 1px solid #fecaca;
    border-radius: 4px;
    font-size: 10px;
    color: #7f1d1d;
    line-height: 1.45;
  }
  .invoice-wrapper .cancellation-meta-row {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    margin-bottom: 2px;
  }
  .invoice-wrapper .cancellation-meta-row:last-child {
    margin-bottom: 0;
  }
  .invoice-wrapper .cancellation-meta-row .meta-label {
    font-weight: bold;
    color: #b91c1c;
  }
  .invoice-wrapper .cancellation-meta-row .meta-value {
    color: #450a0a;
  }
  .invoice-wrapper .cancelled-price-text {
    color: #991b1b;
  }
  .invoice-wrapper .refund-deduction-row {
    font-weight: bold;
    color: #dc2626;
    background-color: #fef2f2;
    padding: 4px 6px;
    border-radius: 4px;
    margin-top: 6px;
    border: 1px dashed #fca5a5;
  }
  .invoice-wrapper .net-total-row {
    font-weight: bold;
    font-size: 13px;
    color: #1e293b;
    border-top: 2px solid #28a745;
    padding-top: 6px;
    margin-top: 6px;
  }
  .invoice-wrapper .refund-card {
    margin-top: 15px;
    background-color: #ffffff;
    padding: 12px;
    border-radius: 6px;
    border: 1px solid #e9d5ff;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    box-sizing: border-box;
  }
  .invoice-wrapper .refund-card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid #f3e8ff;
    padding-bottom: 8px;
    margin-bottom: 10px;
  }
  .invoice-wrapper .refund-card-header h3 {
    color: #7c3aed;
    margin: 0;
    font-size: 13px;
    font-weight: 600;
  }
  .invoice-wrapper .refund-badge {
    background-color: #f5f3ff;
    color: #7c3aed;
    border: 1px solid #ddd6fe;
    padding: 3px 8px;
    border-radius: 12px;
    font-size: 11px;
    font-weight: 600;
  }
  .invoice-wrapper .refund-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11px;
  }
  .invoice-wrapper .refund-table th {
    background-color: #f5f3ff;
    color: #6b21a8;
    font-weight: bold;
    font-size: 10px;
    padding: 6px 8px;
    border: 1px solid #e9d5ff;
    text-align: left;
  }
  .invoice-wrapper .refund-table td {
    border: 1px solid #f3e8ff;
    padding: 6px 8px;
    vertical-align: top;
  }
  .invoice-wrapper .refund-table tr:nth-child(even) {
    background-color: #faf5ff;
  }
  .invoice-wrapper .refund-meta {
    margin-top: 3px;
    font-size: 10px;
    color: #6b7280;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }
  .invoice-wrapper .refund-meta span em {
    font-style: normal;
    font-weight: 600;
    color: #4b5563;
  }
  .invoice-wrapper .footer {
    margin-top: 15px;
    text-align: center;
    color: #666666;
    background-color: #ffffff;
    padding: 12px;
    border-radius: 6px;
    border: 1px solid #e2e8f0;
    box-shadow: 0 1px 3px rgba(0, 0, 0, 0.08);
    font-size: 10px;
    box-sizing: border-box;
  }
  .invoice-wrapper .footer p {
    margin: 3px 0;
  }
  @media print {
    .invoice-wrapper {
      padding: 0;
      background-color: #ffffff;
    }
    .invoice-wrapper .header,
    .invoice-wrapper .info-card,
    .invoice-wrapper .summary,
    .invoice-wrapper .refund-card,
    .invoice-wrapper .footer {
      box-shadow: none;
      border: 1px solid #dddddd;
    }
    .no-print {
      display: none !important;
    }
  }
`;

/**
 * Builds the inner invoice HTML matching SavoryOps_UserApp/src/utils/invoiceTemplate.js
 */
const generateInvoiceBodyHTML = (
  orderData,
  dateFormat = "DD/MM/YYYY",
  timeFormat = "hh:mm A",
  timeZone = "Asia/Kolkata",
  translations = {},
  invoiceGeneratedAt = new Date().toISOString(),
  logoBase64Uri = null
) => {
  const getTranslation = (key) => (translations && translations[key]) || "";
  const formatPrice = (price) => formatOrderPrice(price, orderData);

  const formatCustomerField = (value) => {
    const emptyVal = getTranslation("na");
    if (value === undefined || value === null) return emptyVal;
    const normalized = typeof value === "string" ? value.trim() : value.toString();
    return normalized === "" ? emptyVal : normalized;
  };

  // Table details from areatabledetails or tableno/areaname (matching UserApp)
  const getTableDetailsHTML = () => {
    const areaDetails = orderData.areatabledetails;
    if (Array.isArray(areaDetails) && areaDetails.length > 0) {
      return areaDetails
        .map((area) => {
          const tableNos =
            area.tables && area.tables.length
              ? area.tables.map((t) => t.tableno).join(", ")
              : "";
          return `<div class="info-item"><span class="info-label">${escapeHtml(area.areaname || "")}:</span><span class="info-value">${escapeHtml(tableNos || "-")}</span></div>`;
        })
        .join("");
    }
    if (orderData.tableno || orderData.areaname) {
      return `<div class="info-item"><span class="info-label">${escapeHtml(getTranslation("tableno"))}:</span><span class="info-value">${escapeHtml(orderData.tableno || "")} ${orderData.areaname ? `(${escapeHtml(orderData.areaname)})` : ""}</span></div>`;
    }
    return "";
  };

  const tableDetailsHTML = getTableDetailsHTML();
  const formattedInvoiceGeneratedAt = formatOrderDateTime(
    invoiceGeneratedAt,
    dateFormat,
    timeFormat,
    timeZone
  );

  const branchdetails = orderData?.branchdetails;
  const branchPhoneDisplay = formatCustomerField(branchdetails?.phone);

  const formatBranchAddress = (details) => {
    const emptyVal = getTranslation("na");
    if (!details || typeof details !== "object") return emptyVal;
    const address = (details.address || "").trim();
    const cityname = (details.cityname || "").trim();
    const statename = (details.statename || "").trim();
    const postalcode = (details.postalcode || "").trim();
    const countryname = (details.countryname || "").trim();

    let cityStateZip = [cityname, statename].filter(Boolean).join(", ");
    if (postalcode) {
      cityStateZip = cityStateZip ? `${cityStateZip} - ${postalcode}` : postalcode;
    }

    const parts = [address, cityStateZip, countryname].filter(Boolean);
    return parts.length > 0 ? parts.join(", ") : emptyVal;
  };

  const branchAddressDisplay = formatBranchAddress(branchdetails);

  // Restaurant logo (explicit base64 -> backend logobase64 -> logourl fallback)
  const resolvedLogoUrl =
    (logoBase64Uri ? (normalizeBase64Image(logoBase64Uri) || logoBase64Uri) : null) ||
    getLogoBase64FromOrder(orderData) ||
    orderData?.logourl ||
    "";
  const invoiceLogoHtml = resolvedLogoUrl
    ? `<img class="logo" src="${escapeHtml(resolvedLogoUrl)}" alt="${escapeHtml(orderData.businessname || "")}" onerror="this.style.display='none'" />`
    : "";

  const rawCustomerEmail = orderData?.customerEmail ?? orderData?.customer?.email ?? "";
  const customerEmail =
    typeof rawCustomerEmail === "string"
      ? rawCustomerEmail.trim()
      : rawCustomerEmail
        ? String(rawCustomerEmail).trim()
        : "";
  const hasCustomerEmail = customerEmail !== "" && customerEmail.toLowerCase() !== "n/a";

  const isOrderCancelled =
    String(orderData.orderstatus || orderData.orderStatus || "").toLowerCase() === "cancelled";
  const isItemCancelled = (it) =>
    String(it?.itemstatus || it?.itemStatus || it?.status || "").toLowerCase() === "cancelled";

  const rawProducts = (
    Array.isArray(orderData.products) && orderData.products.length > 0
      ? orderData.products
      : Array.isArray(orderData.items)
        ? orderData.items
        : []
  );
  const allProducts = consolidateOrderItems(rawProducts, orderData.decimal || 2);

  const activeProducts = allProducts.filter((p) => isOrderCancelled || !isItemCancelled(p));
  const cancelledProducts = isOrderCancelled ? [] : allProducts.filter((p) => isItemCancelled(p));

  let itemsRows = "";
  if (activeProducts.length > 0) {
    activeProducts.forEach((product) => {
      const productName = product.productname || product.itemname || product.name || getTranslation("item");
      const productPrice = product.price || 0;
      const isWeighted = isWeightedOrderItem(product);
      const productQuantityDisplay = isWeighted
        ? formatOrderItemWeightLabel(product)
        : (product.quantity || product.qty || 1);
      const productUnitPriceDisplay = isWeighted
        ? `${formatPrice(productPrice)}/${escapeHtml(product.weightUnit || "kg")}`
        : formatPrice(productPrice);
      const regularTotal = getOrderItemBaseAmount(product);
      const productAmount = isOrderCancelled
        ? (product.amount !== undefined && Number(product.amount) > 0 ? product.amount : regularTotal)
        : (product.amount !== undefined ? product.amount : regularTotal);

      const isDeal = Boolean(
        product.isDeal ||
        product.isdeal ||
        product.bundletype ||
        product.bundleType ||
        (Array.isArray(product.bundleItems) && product.bundleItems.length > 0) ||
        (Array.isArray(product.bundleitems) && product.bundleitems.length > 0)
      );
      const bundletype = product.bundletype || product.bundleType || null;
      const bundleItems = Array.isArray(product.bundleItems)
        ? product.bundleItems
        : Array.isArray(product.bundleitems)
          ? product.bundleitems
          : [];

      let dealTagHtml = "";
      if (isDeal) {
        const dealLabel = bundletype
          ? getTranslation(bundletype.toLowerCase()) || bundletype
          : getTranslation("deal");
        dealTagHtml = ` <span style="display: inline-block; background-color: #FEF3C7; color: #D97706; border: 1px solid #FCD34D; border-radius: 4px; padding: 1px 6px; font-size: 9px; font-weight: bold; margin-left: 4px; text-transform: uppercase;">${escapeHtml(dealLabel)}</span>`;
      }

      let bundleItemsHtml = "";
      if (bundleItems.length > 0) {
        const includedItemsLabel = getTranslation("includeditems");
        bundleItemsHtml = `
          <div style="margin-top: 6px; padding: 6px 8px; background-color: #F0FDF4; border: 1px solid #DCFCE7; border-radius: 6px;">
            <div style="font-size: 9px; font-weight: bold; color: #166534; text-transform: uppercase; margin-bottom: 4px; display: flex; align-items: center; gap: 4px;">
              <span style="display: inline-block; width: 5px; height: 5px; border-radius: 50%; background-color: #16A34A; margin-right: 4px;"></span>
              ${escapeHtml(includedItemsLabel)} (${bundleItems.length})
            </div>
            <div style="display: flex; flex-direction: column; gap: 3px;">
              ${bundleItems
            .map((bi) => {
              const isBiUnlim = Boolean(bi?.isunlimited);
              const biQty = bi?.qty || bi?.quantity || 1;
              const biName = bi?.itemname || bi?.name || bi?.productname || "";
              const qtyBadge = isBiUnlim
                ? `<span style="background-color: #DCFCE7; color: #16A34A; font-weight: bold; padding: 0 4px; border-radius: 3px; font-size: 11px; line-height: 1;">&infin;</span>`
                : `<span style="background-color: #DCFCE7; color: #16A34A; font-weight: bold; padding: 0 4px; border-radius: 3px; font-size: 9px;">${escapeHtml(String(biQty))}x</span>`;

              return `
                    <div style="display: flex; align-items: center; gap: 5px; font-size: 10px; color: #374151; background: #ffffff; border: 1px solid #E5E7EB; border-radius: 4px; padding: 2px 6px;">
                      ${qtyBadge}
                      <span>${escapeHtml(biName)}</span>
                    </div>
                  `;
            })
            .join("")}
            </div>
          </div>
        `;
      }

      let addonsHtml = "";
      if (Array.isArray(product.addons) && product.addons.length > 0) {
        product.addons.forEach((addon) => {
          const addonName = addon.addonname || addon.name || "";
          const addonPrice = addon.addonprice || addon.price || 0;
          addonsHtml += `<span class="addon-item">+ ${escapeHtml(addonName)} (${formatPrice(addonPrice)})</span>`;
        });
      }

      let specialInstructionsHtml = "";
      if (product.specialInstructions) {
        specialInstructionsHtml = `<span class="special-instructions">${escapeHtml(getTranslation("specialinstructions"))}: ${escapeHtml(product.specialInstructions)}</span>`;
      }

      const cancelReason = product.cancelreason || product.cancelReason || product.reason || "";
      const cancelledBy = product.cancelledby || product.cancelledBy || "";
      const cancelledAt = product.cancelledat || product.cancelledtime || product.cancelledTime || product.cancelledAt || null;

      let cancellationBoxHtml = "";
      if (isOrderCancelled && (cancelReason || cancelledBy || cancelledAt)) {
        cancellationBoxHtml = `
          <div class="cancellation-info-box">
            ${cancelReason ? `
              <div class="cancellation-meta-row">
                <span class="meta-label">${escapeHtml(getTranslation("cancellationreason"))}:</span>
                <span class="meta-value">${escapeHtml(cancelReason)}</span>
              </div>
            ` : ""}
            ${cancelledBy ? `
              <div class="cancellation-meta-row">
                <span class="meta-label">${escapeHtml(getTranslation("cancelledby"))}:</span>
                <span class="meta-value">${escapeHtml(cancelledBy)}</span>
              </div>
            ` : ""}
            ${cancelledAt ? `
              <div class="cancellation-meta-row">
                <span class="meta-label">${escapeHtml(getTranslation("cancelledtime"))}:</span>
                <span class="meta-value">${formatOrderDateTime(cancelledAt, dateFormat, timeFormat, timeZone)}</span>
              </div>
            ` : ""}
          </div>
        `;
      }

      itemsRows += `
        <tr>
          <td>
            <strong>${escapeHtml(productName)}</strong>${dealTagHtml}
            ${bundleItemsHtml}
            ${addonsHtml}
            ${specialInstructionsHtml}
            ${cancellationBoxHtml}
          </td>
          <td style="text-align: center;">${escapeHtml(String(productQuantityDisplay))}</td>
          <td class="price-column">${productUnitPriceDisplay}</td>
          <td class="amount-column">${formatPrice(productAmount)}</td>
        </tr>
      `;
    });
  } else {
    itemsRows = `
      <tr>
        <td colspan="4" style="text-align: center; color: #888888; padding: 12px;">
          ${escapeHtml(getTranslation("noitemfound"))}
        </td>
      </tr>
    `;
  }

  let cancelledItemsRows = "";
  if (cancelledProducts.length > 0) {
    cancelledProducts.forEach((product) => {
      const productName = product.productname || product.itemname || product.name || getTranslation("item");
      const productPrice = product.price || 0;
      const isWeighted = isWeightedOrderItem(product);
      const productQuantityDisplay = isWeighted
        ? formatOrderItemWeightLabel(product)
        : (product.quantity || product.qty || 1);
      const productUnitPriceDisplay = isWeighted
        ? `${formatPrice(productPrice)}/${escapeHtml(product.weightUnit || "kg")}`
        : formatPrice(productPrice);
      const regularTotal = getOrderItemBaseAmount(product);
      const productAmount =
        product.amount !== undefined && Number(product.amount) > 0 ? product.amount : regularTotal;

      const isDeal = Boolean(
        product.isDeal ||
        product.isdeal ||
        product.bundletype ||
        product.bundleType ||
        (Array.isArray(product.bundleItems) && product.bundleItems.length > 0) ||
        (Array.isArray(product.bundleitems) && product.bundleitems.length > 0)
      );
      const bundletype = product.bundletype || product.bundleType || null;
      const bundleItems = Array.isArray(product.bundleItems)
        ? product.bundleItems
        : Array.isArray(product.bundleitems)
          ? product.bundleitems
          : [];

      let dealTagHtml = "";
      if (isDeal) {
        const dealLabel = bundletype
          ? getTranslation(bundletype.toLowerCase()) || bundletype
          : getTranslation("deal");
        dealTagHtml = ` <span style="display: inline-block; background-color: #FEF3C7; color: #D97706; border: 1px solid #FCD34D; border-radius: 4px; padding: 1px 6px; font-size: 9px; font-weight: bold; margin-left: 4px; text-transform: uppercase;">${escapeHtml(dealLabel)}</span>`;
      }

      let bundleItemsHtml = "";
      if (bundleItems.length > 0) {
        const includedItemsLabel = getTranslation("includeditems");
        bundleItemsHtml = `
          <div style="margin-top: 6px; padding: 6px 8px; background-color: #F0FDF4; border: 1px solid #DCFCE7; border-radius: 6px;">
            <div style="font-size: 9px; font-weight: bold; color: #166534; text-transform: uppercase; margin-bottom: 4px; display: flex; align-items: center; gap: 4px;">
              <span style="display: inline-block; width: 5px; height: 5px; border-radius: 50%; background-color: #16A34A; margin-right: 4px;"></span>
              ${escapeHtml(includedItemsLabel)} (${bundleItems.length})
            </div>
            <div style="display: flex; flex-direction: column; gap: 3px;">
              ${bundleItems
            .map((bi) => {
              const isBiUnlim = Boolean(bi?.isunlimited);
              const biQty = bi?.qty || bi?.quantity || 1;
              const biName = bi?.itemname || bi?.name || bi?.productname || "";
              const qtyBadge = isBiUnlim
                ? `<span style="background-color: #DCFCE7; color: #16A34A; font-weight: bold; padding: 0 4px; border-radius: 3px; font-size: 11px; line-height: 1;">&infin;</span>`
                : `<span style="background-color: #DCFCE7; color: #16A34A; font-weight: bold; padding: 0 4px; border-radius: 3px; font-size: 9px;">${escapeHtml(String(biQty))}x</span>`;

              return `
                    <div style="display: flex; align-items: center; gap: 5px; font-size: 10px; color: #374151; background: #ffffff; border: 1px solid #E5E7EB; border-radius: 4px; padding: 2px 6px;">
                      ${qtyBadge}
                      <span>${escapeHtml(biName)}</span>
                    </div>
                  `;
            })
            .join("")}
            </div>
          </div>
        `;
      }

      let addonsHtml = "";
      if (Array.isArray(product.addons) && product.addons.length > 0) {
        product.addons.forEach((addon) => {
          const addonName = addon.addonname || addon.name || "";
          const addonPrice = addon.addonprice || addon.price || 0;
          addonsHtml += `<span class="addon-item">+ ${escapeHtml(addonName)} (${formatPrice(addonPrice)})</span>`;
        });
      }

      let specialInstructionsHtml = "";
      if (product.specialInstructions) {
        specialInstructionsHtml = `<span class="special-instructions">${escapeHtml(getTranslation("specialinstructions"))}: ${escapeHtml(product.specialInstructions)}</span>`;
      }

      const cancelReason = product.cancelreason || product.cancelReason || product.reason || "";
      const cancelledBy = product.cancelledby || product.cancelledBy || "";
      const cancelledAt = product.cancelledat || product.cancelledtime || product.cancelledTime || product.cancelledAt || null;

      let cancellationBoxHtml = "";
      if (cancelReason || cancelledBy || cancelledAt) {
        cancellationBoxHtml = `
          <div class="cancellation-info-box">
            ${cancelReason ? `
              <div class="cancellation-meta-row">
                <span class="meta-label">${escapeHtml(getTranslation("cancellationreason"))}:</span>
                <span class="meta-value">${escapeHtml(cancelReason)}</span>
              </div>
            ` : ""}
            ${cancelledBy ? `
              <div class="cancellation-meta-row">
                <span class="meta-label">${escapeHtml(getTranslation("cancelledby"))}:</span>
                <span class="meta-value">${escapeHtml(cancelledBy)}</span>
              </div>
            ` : ""}
            ${cancelledAt ? `
              <div class="cancellation-meta-row">
                <span class="meta-label">${escapeHtml(getTranslation("cancelledtime"))}:</span>
                <span class="meta-value">${formatOrderDateTime(cancelledAt, dateFormat, timeFormat, timeZone)}</span>
              </div>
            ` : ""}
          </div>
        `;
      }

      cancelledItemsRows += `
        <tr>
          <td>
            <strong class="cancelled-item-name">${escapeHtml(productName)}</strong>
            <span class="cancelled-badge">${escapeHtml(getTranslation("cancelled"))}</span>
            ${dealTagHtml}
            ${bundleItemsHtml}
            ${addonsHtml}
            ${specialInstructionsHtml}
            ${cancellationBoxHtml}
          </td>
          <td style="text-align: center;">${escapeHtml(String(productQuantityDisplay))}</td>
          <td class="price-column cancelled-price-text">${productUnitPriceDisplay}</td>
          <td class="amount-column cancelled-price-text">${formatPrice(productAmount)}</td>
        </tr>
      `;
    });
  }

  // Before-tax charges
  // Membership & Coupon Discount Rows (Pre-Tax, matching Owner Panel)
  const memberObj = orderData?.membership || null;
  const memberAllowanceSave = Number(memberObj?.allowanceSavings || 0);
  const memberPlanSave = Number(memberObj?.discountamount || 0);
  const memberDiscountVal = Number(
    orderData?.membershipDiscountAmount ??
    ((memberPlanSave + memberAllowanceSave) || 0)
  ) || 0;
  const memberCodeLabel = memberObj?.memberCode
    ? ` (${escapeHtml(memberObj.badgeText || memberObj.planName || memberObj.planname || getTranslation("vip"))} · ${escapeHtml(memberObj.memberCode)})`
    : memberObj?.planName || memberObj?.planname
      ? ` (${escapeHtml(memberObj.planName || memberObj.planname)})`
      : "";
  const membershipBreakdownSub = memberAllowanceSave > 0 && memberPlanSave > 0
    ? `
      <div class="summary-row" style="font-size: 0.85em; color: #64748b;">
        <span>${escapeHtml(getTranslation("freeitems"))} ${formatPrice(memberAllowanceSave)} · ${escapeHtml(getTranslation("plan"))} ${formatPrice(memberPlanSave)}</span>
        <span></span>
      </div>
    `
    : "";
  const showMembershipRow = memberDiscountVal > 0;
  const membershipRow = showMembershipRow
    ? `
      <div class="summary-row" style="color: #028802; font-weight: 600;">
        <span>${escapeHtml(getTranslation("membership"))}${memberCodeLabel}</span>
        <span>- ${formatPrice(memberDiscountVal)}</span>
      </div>
      ${membershipBreakdownSub}
    `
    : "";

  const discountAmount = Number(orderData?.discountAmount ?? orderData?.coupon?.discountamount ?? 0) || 0;
  const invoiceSubtotalNum = Number(orderData?.subtotalprice ?? 0) || 0;
  const afterMembershipVal = Math.max(0, invoiceSubtotalNum - memberDiscountVal);
  const afterMembershipRow = memberDiscountVal > 0 && discountAmount > 0
    ? `
      <div class="summary-row" style="font-size: 0.9em; color: #64748b;">
        <span>${escapeHtml(getTranslation("aftermembership"))}</span>
        <span>${formatPrice(afterMembershipVal)}</span>
      </div>
    `
    : "";

  const discountCodeLabel = orderData?.coupon?.couponcode
    ? ` (${escapeHtml(orderData.coupon.couponcode)}${String(orderData.coupon.discounttype || "").toLowerCase() === "percentage" &&
      Number(orderData.coupon.discountvalue) > 0
      ? ` · ${orderData.coupon.discountvalue}%`
      : ""
    })`
    : "";
  const discountRow = discountAmount > 0
    ? `
      <div class="summary-row" style="color: #059669; font-weight: 600;">
        <span>${escapeHtml(getTranslation("discount"))}${discountCodeLabel}</span>
        <span>- ${formatPrice(discountAmount)}</span>
      </div>
    `
    : "";

  const loyaltyDiscountAmount = Number(orderData?.loyaltyPointsDiscount ?? orderData?.loyalty?.discountAmount ?? 0) || 0;
  const loyaltyPtsLabel = orderData?.loyalty?.pointsRedeemed > 0
    ? ` (${orderData.loyalty.pointsRedeemed} ${escapeHtml(getTranslation("loyaltypointsabbr"))})`
    : "";
  const loyaltyDiscountRow = loyaltyDiscountAmount > 0
    ? `
      <div class="summary-row" style="color: #d97706; font-weight: 600;">
        <span>${escapeHtml(getTranslation("loyaltypointsdiscount"))}${loyaltyPtsLabel}</span>
        <span>- ${formatPrice(loyaltyDiscountAmount)}</span>
      </div>
    `
    : "";

  const netSubtotalRow = (memberDiscountVal > 0 || discountAmount > 0 || loyaltyDiscountAmount > 0)
    ? `
      <div class="summary-row" style="font-weight: 600;">
        <span>${escapeHtml(getTranslation("netsubtotal"))}</span>
        <span>${formatPrice(Math.max(0, afterMembershipVal - discountAmount - loyaltyDiscountAmount))}</span>
      </div>
    `
    : "";

  const beforeTaxCharges = (orderData?.additionalCharges || [])
    .concat(orderData?.specialDayCharges || [])
    .filter((c) => c.applicationtiming === "before_tax");

  let beforeTaxRows = "";
  beforeTaxCharges.forEach((chg) => {
    const rawVal = chg.chargevalue ?? chg.val ?? chg.value;
    const valLabel =
      rawVal != null && rawVal !== ""
        ? chg.chargetype === "percentage"
          ? ` (${rawVal}%)`
          : chg.chargetype === "fixed"
            ? ` (${formatPrice(rawVal)})`
            : ` (${rawVal})`
        : "";
    beforeTaxRows += `
      <div class="summary-row">
        <span>${escapeHtml(chg.name || chg.chargename || chg.eventname || getTranslation("charge"))}${valLabel}</span>
        <span>${formatPrice(chg.amount || 0)}</span>
      </div>
    `;
  });

  // Deduplicated Exclusive Taxes (parity with UserApp invoiceTemplate.js)
  const invoiceTaxes = (() => {
    let list;
    if (Array.isArray(orderData.taxes) && orderData.taxes.length > 0) {
      list = [...orderData.taxes];
    } else {
      const branch = Array.isArray(orderData.branchTaxes) ? orderData.branchTaxes : [];
      const orderType = Array.isArray(orderData.orderTypeTaxes) ? orderData.orderTypeTaxes : [];
      const itemLvl = Array.isArray(orderData.itemTaxes) ? orderData.itemTaxes : [];
      list = [...branch, ...orderType, ...itemLvl];
    }
    if (list.length === 0 && Array.isArray(orderData.items)) {
      const itemTaxMap = new Map();
      for (const item of orderData.items || []) {
        if (!isOrderCancelled && isItemCancelled(item)) continue;
        const itemTaxesList =
          item.appliedTaxes && item.appliedTaxes.length > 0 ? item.appliedTaxes : item.taxes || [];
        for (const t of itemTaxesList) {
          if (!t || !t.taxname) continue;
          const key = t.taxid ?? t.taxname;
          if (itemTaxMap.has(key)) {
            const existing = itemTaxMap.get(key);
            existing.calculatedAmount =
              (existing.calculatedAmount || 0) + (t.calculatedAmount || t.amount || 0);
          } else {
            itemTaxMap.set(key, { ...t });
          }
        }
      }
      list = Array.from(itemTaxMap.values());
    }
    const valid = list.filter(
      (t) =>
        t &&
        t.taxname &&
        String(t.taxname).trim() !== "" &&
        String(t.taxcomputation ?? "exclusive").toLowerCase() !== "inclusive"
    );
    return Array.from(new Map(valid.map((t) => [t.taxid ?? t.taxname, t])).values());
  })();

  let taxesRows = "";
  invoiceTaxes.forEach((tax) => {
    const taxAmount =
      tax.calculatedAmount != null && Number(tax.calculatedAmount) > 0
        ? Number(tax.calculatedAmount)
        : tax.amount != null
          ? Number(tax.amount)
          : Number(tax.price || 0);
    const rateLabel =
      tax.taxtype === "percentage"
        ? ` (${tax.price ?? tax.rate}%)`
        : tax.taxtype === "fixed"
          ? ` (${formatPrice(tax.price ?? tax.rate)})`
          : "";
    taxesRows += `
      <div class="summary-row">
        <span>${escapeHtml(tax.taxname)}${rateLabel}</span>
        <span>${formatPrice(taxAmount)}</span>
      </div>
    `;
  });

  // After-tax charges
  const afterTaxCharges = (orderData?.additionalCharges || [])
    .concat(orderData?.specialDayCharges || [])
    .filter((c) => c.applicationtiming === "after_tax");

  let afterTaxRows = "";
  afterTaxCharges.forEach((chg) => {
    const rawVal = chg.chargevalue ?? chg.val ?? chg.value;
    const valLabel =
      rawVal != null && rawVal !== ""
        ? chg.chargetype === "percentage"
          ? ` (${rawVal}%)`
          : chg.chargetype === "fixed"
            ? ` (${formatPrice(rawVal)})`
            : ` (${rawVal})`
        : "";
    afterTaxRows += `
      <div class="summary-row">
        <span>${escapeHtml(chg.name || chg.chargename || chg.eventname || getTranslation("charge"))}${valLabel}</span>
        <span>${formatPrice(chg.amount || 0)}</span>
      </div>
    `;
  });

  // Round off
  const roundoffAmount = Number(orderData?.roundoff?.roundedAmount ?? orderData?.roundoffAmount ?? 0);
  let roundoffRow = "";
  if (orderData?.roundoff?.status || roundoffAmount !== 0) {
    const roundoffDisplay =
      roundoffAmount > 0
        ? `+${formatPrice(roundoffAmount)}`
        : roundoffAmount < 0
          ? `-${formatPrice(Math.abs(roundoffAmount))}`
          : formatPrice(0);
    roundoffRow = `
      <div class="summary-row">
        <span>${escapeHtml(getTranslation("roundoff"))}</span>
        <span>${roundoffDisplay}</span>
      </div>
    `;
  }

  const paymentStatus = String(orderData.paymentstatus || "paid").toLowerCase().replace(/\s+/g, "-");
  const paymentStatusLabel = getTranslation(orderData.paymentstatus) || orderData.paymentstatus || getTranslation("paid");

  const explicitRefundAmt = Number(orderData.refundAmount || 0);
  const refundDetailsList = Array.isArray(orderData.refundDetails) ? orderData.refundDetails : [];
  const refundDetailsSum = refundDetailsList.reduce((s, r) => s + (Number(r?.amount) || 0), 0);
  const isRefundedStatus = String(orderData.paymentstatus || "").toLowerCase() === "refunded";
  const isPaidStatus = String(orderData.paymentstatus || "").toLowerCase() === "paid";

  const cancelledItemsTotal = cancelledProducts.reduce((sum, p) => {
    const addonMult = getOrderItemAddonMultiplier(p);
    const addonsTotal = Array.isArray(p.addons)
      ? p.addons.reduce((aSum, a) => aSum + (parseFloat(a.addonprice || a.price) || 0) * addonMult, 0)
      : 0;
    const baseTotal = getOrderItemBaseAmount(p) + addonsTotal;
    const itemAmt = p.amount !== undefined && p.amount !== null && Number(p.amount) > 0
      ? Number(p.amount)
      : baseTotal;
    return sum + itemAmt;
  }, 0);

  let effectiveRefund = 0;
  if (explicitRefundAmt > 0) {
    effectiveRefund = explicitRefundAmt;
  } else if (refundDetailsSum > 0) {
    effectiveRefund = refundDetailsSum;
  } else if (isRefundedStatus && Number(orderData.totalprice || 0) > 0) {
    effectiveRefund = Number(orderData.totalprice || 0);
  } else if (cancelledItemsTotal > 0 && (isPaidStatus || isRefundedStatus)) {
    effectiveRefund = cancelledItemsTotal;
  }

  const grandTotalNum = Number(orderData.totalprice) || 0;
  const netTotalDisplay = Math.max(0, grandTotalNum - effectiveRefund);
  const depositAppliedVal = Number(orderData.reservationDepositApplied || 0);
  const balanceDueVal = orderData.balanceDue != null
    ? Number(orderData.balanceDue)
    : Math.max(0, grandTotalNum - depositAppliedVal);
  const giftCardPaidVal = Number(
    orderData.giftCardPaidAmount ?? orderData.splitPaymentSummary?.giftCardPaidAmount ?? 0
  ) || 0;
  const walletPaidVal = Number(
    orderData.walletPaidAmount ?? orderData.splitPaymentSummary?.walletPaidAmount ?? 0
  ) || 0;
  const remainingMethodVal = String(
    orderData.remainingPaymentMethod ?? orderData.splitPaymentSummary?.remainingPaymentMethod ?? ""
  ).trim();
  const remLowerVal = remainingMethodVal.toLowerCase();
  const remainingMethodLabel =
    getTranslation(remLowerVal) ||
    getTranslation(remainingMethodVal) ||
    remainingMethodVal ||
    getTranslation("remainingpaid");
  const remainingPaidVal = orderData.remainingPaidAmount != null
    ? Number(orderData.remainingPaidAmount)
    : Math.max(0, balanceDueVal - giftCardPaidVal - walletPaidVal);
  const cashbackEarnedVal = Number(
    orderData.cashback?.cashbackAmount ?? orderData.cashbackEarnedAmount ?? 0
  ) || 0;
  const giftCardCodesLabel = (Array.isArray(orderData.giftCardPayments) ? orderData.giftCardPayments : [])
    .map((p) => p?.maskedCode || (p?.cardNumberLast4 ? `****-${p.cardNumberLast4}` : ""))
    .filter(Boolean)
    .join(", ");

  return `
    <div class="invoice-wrapper">
      <!-- Header Card with UserApp parity -->
      <div class="header">
        ${invoiceLogoHtml}
        <div class="header-content${!invoiceLogoHtml ? " no-logo" : ""}">
          <h1>${escapeHtml(getTranslation("invoice"))}</h1>
          <h2>${escapeHtml(orderData.businessname || getTranslation("businessname"))}</h2>
          ${orderData.branchname ? `<p>${escapeHtml(orderData.branchname)}</p>` : ""}
        </div>
        <div class="header-date">
          <span>${formattedInvoiceGeneratedAt}</span>
        </div>
      </div>

      <!-- Customer Info & Business Info Cards Side-by-Side (Row 1) -->
      <div class="info-row-wrapper">
        <div class="customer-info info-card">
          <h3>${escapeHtml(getTranslation("customerinfo"))}</h3>
          <div class="info-list">
            <div class="info-item">
              <span class="info-label">${escapeHtml(getTranslation("customername"))}:</span>
              <span class="info-value">${escapeHtml(formatCustomerField(orderData.customerName))}</span>
            </div>
            <div class="info-item">
              <span class="info-label">${escapeHtml(getTranslation("customerphone"))}:</span>
              <span class="info-value">${escapeHtml(formatCustomerField(orderData.customerPhone))}</span>
            </div>
            ${hasCustomerEmail
      ? `<div class="info-item">
                    <span class="info-label">${escapeHtml(getTranslation("customeremail"))}:</span>
                    <span class="info-value">${escapeHtml(customerEmail)}</span>
                  </div>`
      : ""
    }
          </div>
        </div>

        <div class="business-info info-card">
          <h3>${escapeHtml(getTranslation("businessinfo"))}</h3>
          <div class="info-list">
            <div class="info-item">
              <span class="info-label">${escapeHtml(getTranslation("branchphone"))}:</span>
              <span class="info-value">${escapeHtml(branchPhoneDisplay)}</span>
            </div>
            <div class="info-item">
              <span class="info-label">${escapeHtml(getTranslation("branchaddress"))}:</span>
              <span class="info-value">${escapeHtml(branchAddressDisplay)}</span>
            </div>
            ${tableDetailsHTML
      ? `<div style="margin-top: 8px; padding-top: 8px; border-top: 1px solid #eeeeee;">
                      <div class="info-item" style="margin-bottom: 6px;"><span class="info-label" style="font-weight: bold; color: #28a745;">${escapeHtml(getTranslation("tabledetails"))}</span></div>
                      ${tableDetailsHTML}
                    </div>`
      : ""
    }
          </div>
        </div>
      </div>

      <!-- Order Info Card Full Width (Row 2) -->
      <div class="order-info info-card">
        <h3>${escapeHtml(getTranslation("orderinfo"))}</h3>
        <div class="order-info-row-full">
          <div class="info-item">
            <span class="info-label">${escapeHtml(getTranslation("orderno"))}:</span>
            <span class="info-value">#${escapeHtml(orderData.orderno || "")}</span>
          </div>
          <div class="info-item">
            <span class="info-label">${escapeHtml(getTranslation("ordertype"))}:</span>
            <span class="info-value">${escapeHtml(getTranslation(orderData.ordertype) || orderData.ordertype || "")}</span>
          </div>
          <div class="info-item">
            <span class="info-label">${escapeHtml(getTranslation("orderdate"))}:</span>
            <span class="info-value">${escapeHtml(orderData.createdAtDateTimeFormatted || formatOrderDateTime(orderData.createdAt, dateFormat, timeFormat, timeZone))}</span>
          </div>
          <div class="info-item">
            <span class="info-label">${escapeHtml(getTranslation("payment"))}:</span>
            <span class="status-badge status-${paymentStatus}">${escapeHtml(paymentStatusLabel)}</span>
          </div>
        </div>
      </div>

      <!-- Items Section -->
      <h3 class="items-section-title">${escapeHtml(getTranslation("itemordered"))}</h3>
      <table class="items-table">
        <thead>
          <tr>
            <th>${escapeHtml(getTranslation("items"))}</th>
            <th style="text-align: center;">${escapeHtml(getTranslation("qty"))}</th>
            <th class="price-column">${escapeHtml(getTranslation("price"))}</th>
            <th class="amount-column">${escapeHtml(getTranslation("total"))}</th>
          </tr>
        </thead>
        <tbody>
          ${itemsRows}
        </tbody>
      </table>

      ${cancelledProducts.length > 0 ? `
        <!-- Cancelled Items Section -->
        <h3 class="cancelled-section-title">${escapeHtml(getTranslation("cancelleditems"))}</h3>
        <table class="cancelled-items-table">
          <thead>
            <tr>
              <th>${escapeHtml(getTranslation("items"))}</th>
              <th style="text-align: center;">${escapeHtml(getTranslation("qty"))}</th>
              <th class="price-column">${escapeHtml(getTranslation("price"))}</th>
              <th class="amount-column">${escapeHtml(getTranslation("total"))}</th>
            </tr>
          </thead>
          <tbody>
            ${cancelledItemsRows}
          </tbody>
        </table>
      ` : ""}

      <!-- Bill Summary Card -->
      <div class="summary">
        <h3>${escapeHtml(getTranslation("billsummary"))}</h3>
        <div class="summary-row">
          <span>${escapeHtml(getTranslation("subtotal"))}</span>
          <span>${formatPrice(orderData.subtotalprice)}</span>
        </div>
        ${membershipRow}
        ${afterMembershipRow}
        ${discountRow}
        ${loyaltyDiscountRow}
        ${netSubtotalRow}
        ${beforeTaxRows}
        ${taxesRows}
        ${afterTaxRows}
        ${roundoffRow}
        <div class="summary-row total-row">
          <span>${escapeHtml(getTranslation("grandtotal"))}</span>
          <span>${formatPrice(orderData.totalprice)}</span>
        </div>
        ${(giftCardPaidVal > 0 || walletPaidVal > 0)
      ? `
            ${giftCardPaidVal > 0 ? `<div class="summary-row"><span>${escapeHtml(getTranslation("giftcardpaid"))}${giftCardCodesLabel ? ` (${escapeHtml(giftCardCodesLabel)})` : ""}</span><span>-${formatPrice(giftCardPaidVal)}</span></div>` : ""}
            ${walletPaidVal > 0 ? `<div class="summary-row"><span>${escapeHtml(getTranslation("walletpaid"))}</span><span>-${formatPrice(walletPaidVal)}</span></div>` : ""}
            ${remainingPaidVal > 0 ? `<div class="summary-row"><span>${escapeHtml(remainingMethodLabel)}</span><span>${formatPrice(remainingPaidVal)}</span></div>` : ""}
          `
      : ""
    }
        ${cashbackEarnedVal > 0
      ? `
            <div class="summary-row" style="color: #15803d; font-weight: 700;">
              <span>${escapeHtml(getTranslation("cashbackearned"))}</span>
              <span>+${formatPrice(cashbackEarnedVal)} (${escapeHtml(getTranslation("addedtowallet"))})</span>
            </div>
          `
      : ""
    }
        ${effectiveRefund > 0 ? `
          <div class="summary-row refund-deduction-row">
            <span>${escapeHtml(getTranslation("refundamount"))}</span>
            <span>-${formatPrice(effectiveRefund)}</span>
          </div>
          <div class="summary-row net-total-row">
            <span>${escapeHtml(getTranslation("nettotal") || getTranslation("netamountpaid"))}</span>
            <span>${formatPrice(netTotalDisplay)}</span>
          </div>
        ` : ""}
      </div>

      <!-- Footer Card -->
      <div class="footer">
        <p><strong>${escapeHtml(getTranslation("thankyouforyourorder"))}</strong></p>
        <p>${escapeHtml(getTranslation("computerbasedgeneratedinvoice"))}</p>
      </div>
    </div>
  `;
};

/**
 * Directly downloads the Order Invoice matching UserApp design as a high-quality PDF in the browser.
 */
export const downloadOrderInvoicePDF = async (
  orderData,
  dateFormat = "DD/MM/YYYY",
  timeFormat = "hh:mm A",
  timeZone = "Asia/Kolkata",
  translations = {}
) => {
  if (!orderData) {
    throw new Error("Order data is required to download invoice");
  }

  // 1. First priority: Use base64 logo provided directly by backend with orderData
  let logoBase64 = getLogoBase64FromOrder(orderData);

  // 2. Second priority: If backend didn't supply base64, attempt to load logourl as base64
  if (!logoBase64 && orderData?.logourl) {
    logoBase64 = await loadLogoAsBase64(orderData.logourl);
  }

  const styles = generateInvoiceStyles();
  const body = generateInvoiceBodyHTML(
    orderData,
    dateFormat,
    timeFormat,
    timeZone,
    translations,
    new Date().toISOString(),
    logoBase64
  );

  // Use a completely isolated off-screen iframe to prevent ANY style leakage into the Order Details page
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
          <meta charset="UTF-8">
          <style>
            html, body {
              margin: 0;
              padding: 0;
              background-color: #ffffff;
            }
            ${styles}
          </style>
        </head>
        <body>
          ${body}
        </body>
      </html>
    `);
    iframeDoc.close();

    // Ensure all images (including base64 logo) are fully painted and decoded before html2canvas capture
    const images = Array.from(iframeDoc.images || []);
    if (images.length > 0) {
      await Promise.all(
        images.map((img) => {
          if (img.complete) {
            if (typeof img.decode === "function") {
              return img.decode().catch(() => { });
            }
            return Promise.resolve();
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

    // Wait for layout, fonts, and images to paint inside the iframe
    await new Promise((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(resolve))
    );
    await new Promise((resolve) => setTimeout(resolve, 150));

    const targetElement = iframeDoc.querySelector(".invoice-wrapper") || iframeDoc.body;
    const captureHeight = targetElement.scrollHeight || targetElement.offsetHeight || 900;

    const canvas = await html2canvas(targetElement, {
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

    const pageW = doc.internal.pageSize.getWidth(); // 210
    const pageH = doc.internal.pageSize.getHeight(); // 297
    const margin = 8; // 8mm padding on top, bottom, left, right
    const contentW = pageW - margin * 2; // 194
    const contentH = pageH - margin * 2; // 281

    const imgW = contentW;
    const imgH = (canvas.height * imgW) / canvas.width;

    if (imgH <= contentH) {
      // Single page: draw centered with top/left/right/bottom padding
      const imgData = canvas.toDataURL("image/png", 1.0);
      doc.addImage(imgData, "PNG", margin, margin, imgW, imgH, undefined, "FAST");
    } else {
      // Multi-page slice
      const pageHeightPx = Math.floor((contentH / imgW) * canvas.width);
      const totalPages = Math.ceil(canvas.height / pageHeightPx);

      for (let i = 0; i < totalPages; i++) {
        if (i > 0) {
          doc.addPage();
        }
        const sourceY = i * pageHeightPx;
        const sourceHeight = Math.min(pageHeightPx, canvas.height - sourceY);

        const pageCanvas = document.createElement("canvas");
        pageCanvas.width = canvas.width;
        pageCanvas.height = sourceHeight;
        const pctx = pageCanvas.getContext("2d");
        pctx.fillStyle = "#ffffff";
        pctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        pctx.drawImage(
          canvas,
          0,
          sourceY,
          canvas.width,
          sourceHeight,
          0,
          0,
          canvas.width,
          sourceHeight
        );

        const pageImgData = pageCanvas.toDataURL("image/png", 1.0);
        const pageImgH = (sourceHeight * imgW) / canvas.width;
        doc.addImage(pageImgData, "PNG", margin, margin, imgW, pageImgH, undefined, "FAST");
      }
    }

    const orderIdentifier =
      orderData.orderno ||
      orderData.orderNo ||
      orderData.invoiceNo ||
      String(orderData._id || "order").slice(-6);
    const safeOrderNo = String(orderIdentifier).replace(/[^\w-]/g, "");
    const fileName = `Invoice_Order_${safeOrderNo || translations.receipt}.pdf`;

    doc.save(fileName);
    return true;
  } finally {
    if (document.body.contains(iframe)) {
      document.body.removeChild(iframe);
    }
  }
};
