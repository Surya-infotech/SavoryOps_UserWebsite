import { isDineInOrderType } from "../Pages/Orders/orderHelpers.js";

const adminPanelBackendPath =
  (typeof import.meta !== "undefined" && import.meta.env?.VITE_BACKEND_URL) || "";

/**
 * Verifies a scanned table QR token or encrypted string with the backend.
 */
const verifyTableQrWithBackend = async (rawQrData) => {
  if (!adminPanelBackendPath || !rawQrData || typeof rawQrData !== "string") return null;
  try {
    const response = await fetch(`${adminPanelBackendPath}/Customer/Home/VerifyTableQR`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user": "admin",
      },
      body: JSON.stringify({ qrData: rawQrData.trim() }),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch (error) {
    console.error("Error verifying table QR with backend:", error);
    return null;
  }
};

/**
 * Resolves the dine-in order type name from the branch's enabled order types.
 */
const resolveDineInOrderType = (orderTypes = []) => {
  if (Array.isArray(orderTypes)) {
    const enabled = orderTypes.filter((ot) => ot && ot.isEnabled !== false);
    const dine = enabled.find((ot) => isDineInOrderType(ot.ordertypename || ot.name));
    if (dine) return dine.ordertypename || dine.name;
    if (enabled.length > 0) return enabled[0].ordertypename || enabled[0].name;
  }
  return "Dine-in";
};

/**
 * Fetch table and branch details from the backend given ownerId, branchId, and tableId.
 */
const fetchTableAndBranchDetails = async (ownerId, branchId, tableId) => {
  if (!adminPanelBackendPath || !ownerId || !branchId || !tableId) {
    return null;
  }

  try {
    const response = await fetch(
      `${adminPanelBackendPath}/Customer/Home/GetTableDetails/${ownerId}/${branchId}/${tableId}`,
      {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "x-user": "admin",
        },
      }
    );

    if (!response.ok) {
      console.warn("GetTableDetails failed with status:", response.status);
      return null;
    }

    const data = await response.json();
    return data;
  } catch (error) {
    console.error("Error fetching table details from backend:", error);
    return null;
  }
};

/**
 * Applies the table, branch, and dine-in settings to localStorage and dispatches
 * corresponding global custom events so Navbar, Cart, Menu, and other pages update immediately.
 */
const applyTableAndBranchSettings = ({
  branchDetails,
  tableDetails,
  fallbackTableNo,
  fallbackBranchId,
  owner_id,
}) => {
  const tableno =
    tableDetails?.tableno != null
      ? String(tableDetails.tableno)
      : fallbackTableNo
        ? String(fallbackTableNo)
        : null;

  const tableid = tableDetails?._id != null ? String(tableDetails._id) : null;

  // 1. Save Table & QR Owner Details
  localStorage.removeItem("selectedTable");
  if (tableno) {
    localStorage.setItem("selectedTableNo", tableno);
  }
  if (tableid) {
    localStorage.setItem("selectedTableId", tableid);
  }
  if (owner_id) {
    localStorage.setItem("owner_id", String(owner_id));
    localStorage.setItem("qrcodescanner", "true");
  }

  // 2. Clear previous order references
  localStorage.removeItem("currentOrderId");
  localStorage.removeItem("currentOrderNo");
  localStorage.removeItem("orderType");

  // 3. Save Branch Details
  let resolvedBranch = branchDetails || null;
  if (resolvedBranch) {
    const branchId = resolvedBranch._id || resolvedBranch.branchid || fallbackBranchId;
    if (branchId) {
      localStorage.setItem("selectedBranchId", String(branchId));
    }
    if (resolvedBranch.branchid != null) {
      localStorage.setItem("selectedBranchid", String(resolvedBranch.branchid));
    }
    if (resolvedBranch.ownerid != null) {
      localStorage.setItem("ownerid", String(resolvedBranch.ownerid));
    }
    if (resolvedBranch.branchname) {
      localStorage.setItem("selectedBranchName", resolvedBranch.branchname);
    }
    if (typeof window !== "undefined") {
      window.__selectedBranch = resolvedBranch;
      if (resolvedBranch.branchSetting) {
        window.__branchSetting = resolvedBranch.branchSetting;
      }
    }
  } else if (fallbackBranchId) {
    localStorage.setItem("selectedBranchId", String(fallbackBranchId));
  }

  // 4. Update Order Type to Dine-in
  const dineInType = resolveDineInOrderType(resolvedBranch?.ordertypes);
  localStorage.setItem("selectedOrderType", dineInType);

  // 5. Dispatch Custom Events for immediate reactivity across the app
  if (typeof window !== "undefined") {
    if (resolvedBranch) {
      window.dispatchEvent(
        new CustomEvent("branchChange", {
          detail: resolvedBranch,
        })
      );
      if (resolvedBranch.branchSetting) {
        window.dispatchEvent(
          new CustomEvent("branchSettingChange", {
            detail: resolvedBranch.branchSetting,
          })
        );
      }
    }

    window.dispatchEvent(
      new CustomEvent("orderTypeChange", {
        detail: { orderType: dineInType, isQrScan: true },
      })
    );

    if (tableno) {
      window.dispatchEvent(
        new CustomEvent("tableChange", {
          detail: {
            tableNo: tableno,
            tableId: tableid,
            tableno,
            tableid,
            ownerId: owner_id ? String(owner_id) : null,
            branchId:
              resolvedBranch?.branchid != null
                ? String(resolvedBranch.branchid)
                : resolvedBranch?._id || fallbackBranchId || null,
          },
        })
      );
    }
  }

  return {
    tableno,
    tableid,
    ownerId: owner_id ? String(owner_id) : null,
    branch: resolvedBranch,
    orderType: dineInType,
  };
};

/**
 * Master parser and processor for any scanned QR code text or URL.
 * Handles:
 * 1. URLs containing ?data=... or ?qr=... (AES encrypted ownerId&branchId&tableId)
 * 2. Raw encrypted strings
 * 3. Raw 3-part strings: ownerId&branchId&tableId
 * 4. URLs with explicit ?table=... or ?tableno=... and optional ?branch=...
 * 5. Simple plain-text table names like "Table 14" or "14"
 */
export const processTableQrCode = async (scannedText, translations = {}) => {
  if (!scannedText || typeof scannedText !== "string") {
    return { success: false, message: translations.invalidqrcode };
  }

  const trimmed = scannedText.trim();

  // Step A: Extract URL query parameters if it's a URL
  let encryptedPayload = null;
  let urlTableParam = null;
  let urlBranchParam = null;

  try {
    if (trimmed.startsWith("http://") || trimmed.startsWith("https://") || trimmed.includes("?")) {
      const parsedUrl = new URL(trimmed.startsWith("http") ? trimmed : `http://dummy.com/${trimmed}`);
      const dataParam = parsedUrl.searchParams.get("data") || parsedUrl.searchParams.get("qr");
      if (dataParam) {
        encryptedPayload = dataParam;
      }
      urlTableParam = parsedUrl.searchParams.get("table") || parsedUrl.searchParams.get("tableno");
      urlBranchParam =
        parsedUrl.searchParams.get("branch") ||
        parsedUrl.searchParams.get("branchid") ||
        parsedUrl.searchParams.get("branchId");
    }
  } catch {
    // Not a parseable URL, continue
  }

  // Step B: Verify signed/encrypted QR token on the backend (no client-side secret)
  const candidateToken = encryptedPayload || trimmed;
  let verifiedApiData = null;
  if (candidateToken && !trimmed.includes("&")) {
    verifiedApiData = await verifyTableQrWithBackend(trimmed);
    if (!verifiedApiData && encryptedPayload) {
      verifiedApiData = await verifyTableQrWithBackend(encryptedPayload);
    }
  }

  if (verifiedApiData && verifiedApiData.tableDetails) {
    const applied = applyTableAndBranchSettings({
      branchDetails: verifiedApiData.branchDetails,
      tableDetails: verifiedApiData.tableDetails,
      owner_id: verifiedApiData.ownerId,
    });

    return {
      success: true,
      tableNo: applied.tableno,
      tableId: applied.tableid,
      ownerId: applied.ownerId,
      branch: applied.branch,
      branchName: applied.branch?.branchname || "",
    };
  }

  // Step C: Check explicit 3-part plain payload ownerId&branchId&tableId if present
  const candidatePayload = trimmed.includes("&") ? trimmed : null;
  if (candidatePayload && candidatePayload.includes("&")) {
    const parts = candidatePayload.split("&").map((p) => p.trim());
    if (parts.length === 3) {
      const [ownerId, branchId, tableId] = parts;
      const apiData = await fetchTableAndBranchDetails(ownerId, branchId, tableId);

      if (apiData && apiData.tableDetails) {
        const applied = applyTableAndBranchSettings({
          branchDetails: apiData.branchDetails,
          tableDetails: apiData.tableDetails,
          owner_id: ownerId,
        });

        return {
          success: true,
          tableNo: applied.tableno,
          tableId: applied.tableid,
          ownerId: applied.ownerId,
          branch: applied.branch,
          branchName: applied.branch?.branchname || "",
        };
      }
    }
  }

  // Step D: Handle explicit table param in URL (?table=14 or ?tableno=14)
  if (urlTableParam) {
    const cleanTable = urlTableParam.replace(/^(table|tbl)[\s:#\-_]*/i, "").trim() || urlTableParam.trim();
    const applied = applyTableAndBranchSettings({
      fallbackTableNo: cleanTable,
      fallbackBranchId: urlBranchParam,
    });

    return {
      success: true,
      tableNo: cleanTable,
      branch: applied.branch,
      branchName: applied.branch?.branchname || "",
    };
  }

  // Step E: Handle plain string like "Table 14" or "14"
  const cleanTable = trimmed.replace(/^(table|tbl)[\s:#\-_]*/i, "").trim();
  if (cleanTable && /^[a-zA-Z0-9_\-\s]{1,20}$/.test(cleanTable)) {
    const applied = applyTableAndBranchSettings({
      fallbackTableNo: cleanTable,
    });

    return {
      success: true,
      tableNo: cleanTable,
      branch: applied.branch,
      branchName: applied.branch?.branchname || "",
    };
  }

  return {
    success: false,
    message: translations.unrecognizedqrcodeformat,
  };
};

/**
 * Clears table details from localStorage and dispatches a tableChange event.
 */
export const clearSelectedTable = () => {
  if (typeof localStorage !== "undefined") {
    localStorage.removeItem("selectedTable");
    localStorage.removeItem("selectedTableNo");
    localStorage.removeItem("selectedTableId");
    localStorage.removeItem("qrcodescanner");
  }
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("tableChange", { detail: null }));
  }
};