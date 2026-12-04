import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import CloseIcon from "@mui/icons-material/Close";
import EventSeatIcon from "@mui/icons-material/EventSeat";
import BoltIcon from "@mui/icons-material/Bolt";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import NotesOutlinedIcon from "@mui/icons-material/NotesOutlined";
import PublicIcon from "@mui/icons-material/Public";
import CircularProgress from "@mui/material/CircularProgress";

import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import { useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import { getActiveBranch } from "../../utils/formatCurrency.js";
import { formatTime12h, getStoredTimeZone, getTodayDateInputString } from "./reservationHelpers.js";
import Dropdown from "../../Components/Dropdown/Dropdown.jsx";
import FloorPlanPicker from "./FloorPlanPicker.jsx";
import HandleUnauthorized from "../../utils/HandleUnauthorized.jsx";
import "../../Scss/Pages/Reservation/addreservationmodal.scss";

const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;
const customerTokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;

const loadRazorpayCheckoutScript = () =>
  new Promise((resolve) => {
    if (typeof window !== "undefined" && typeof window.Razorpay === "function") {
      resolve(true);
      return;
    }
    const existing = document.getElementById("razorpay-checkout-js");
    if (existing) {
      existing.addEventListener("load", () => resolve(typeof window.Razorpay === "function"), { once: true });
      existing.addEventListener("error", () => resolve(false), { once: true });
      return;
    }
    const script = document.createElement("script");
    script.id = "razorpay-checkout-js";
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.onload = () => resolve(typeof window.Razorpay === "function");
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });

const AddReservationModal = ({ isOpen, onClose, onSuccess, customerTimeZone = "" }) => {
  const { translations = {} } = useLanguage();
  const { showSnackbar } = useSnackbar();
  const { business } = useWebsiteStatus();

  const initialCustomerTz = customerTimeZone || getStoredTimeZone();

  // Form State
  const [selectedBranch, setSelectedBranch] = useState(null);
  const [reservationType, setReservationType] = useState("pickspot"); // "pickspot" | "quickseat"
  const [selectedTable, setSelectedTable] = useState(null);
  const [customerTimezone, setCustomerTimezone] = useState(initialCustomerTz);
  const [selectedDate, setSelectedDate] = useState(() => getTodayDateInputString(initialCustomerTz));
  const [selectedTime, setSelectedTime] = useState("19:00");
  const [guestCount, setGuestCount] = useState("2");
  const [specialNotes, setSpecialNotes] = useState("");
  const userEditedDateRef = useRef(false);

  const minDateStr = useMemo(
    () => getTodayDateInputString(customerTimezone || customerTimeZone),
    [customerTimezone, customerTimeZone]
  );

  // Data State
  const [allBranches, setAllBranches] = useState([]);
  const [floorAreas, setFloorAreas] = useState([]);
  const [allTables, setAllTables] = useState([]);
  const [reservationSettings, setReservationSettings] = useState(null);
  const [slotErrorMessage, setSlotErrorMessage] = useState("");
  const [branchTimezone, setBranchTimezone] = useState("");
  const [loadingBranches, setLoadingBranches] = useState(false);
  const [loadingTables, setLoadingTables] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [depositQuote, setDepositQuote] = useState(null);
  const [loadingQuote, setLoadingQuote] = useState(false);
  const [availableGateways, setAvailableGateways] = useState([]);
  const [selectedProvider, setSelectedProvider] = useState("");

  // Field validation errors
  const [errors, setErrors] = useState({});

  // Fetch all reservation-enabled branches
  const fetchBranches = useCallback(async () => {
    setLoadingBranches(true);
    try {
      const response = await fetch(
        `${adminPanelBackendPath}/Main/GetTablereservationBranch`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "x-user": "admin",
          },
        }
      );
      if (response.ok) {
        const data = await response.json();
        const branchesArray = Array.isArray(data) ? data : [];
        setAllBranches(branchesArray);

        // Filter branches matching current website business if available
        const currentBizId = business?.businessid || business?._id;
        const bizBranches = currentBizId
          ? branchesArray.filter(
            (b) =>
              String(b.businessid) === String(currentBizId) ||
              (business?.businessname &&
                b.businessname?.toLowerCase() ===
                business.businessname.toLowerCase())
          )
          : branchesArray;

        const candidateBranches =
          bizBranches.length > 0 ? bizBranches : branchesArray;

        // Auto select current active branch from site or first branch
        const activeSiteBranch = getActiveBranch();
        const activeBranchId =
          activeSiteBranch?._id ||
          activeSiteBranch?.branchid ||
          localStorage.getItem("selectedBranchId");

        const matchedBranch =
          candidateBranches.find(
            (b) =>
              String(b.branchid) === String(activeBranchId) ||
              String(b._id) === String(activeBranchId)
          ) || candidateBranches[0];

        if (matchedBranch) {
          setSelectedBranch(matchedBranch);
        }
      }
    } catch (err) {
      console.error("Error fetching reservation branches:", err);
      showSnackbar(
        translations.somethingWentWrong,
        "error"
      );
    } finally {
      setLoadingBranches(false);
    }
  }, [business, showSnackbar, translations.somethingWentWrong]);

  // Reset form and resolve customer misc DateTime timezone when opening modal
  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    const baseTz = customerTimeZone || getStoredTimeZone();
    const timer = setTimeout(() => {
      userEditedDateRef.current = false;
      setCustomerTimezone(baseTz);
      setSelectedDate(getTodayDateInputString(baseTz));
      setSelectedTime("19:00");
      setGuestCount("2");
      setSpecialNotes("");
      setSelectedTable(null);
      setSlotErrorMessage("");
      setDepositQuote(null);
      setAvailableGateways([]);
      setSelectedProvider("");
      setErrors({});
      fetchBranches();
    }, 0);

    const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : null;
    const token = typeof localStorage !== "undefined" ? localStorage.getItem(customerTokenName) : null;
    if (customerId && token && adminPanelBackendPath) {
      fetch(`${adminPanelBackendPath}/Website/Setting/GetDateTime/${customerId}`, {
        method: "GET",
        headers: {
          "Content-Type": "application/json",
          "x-user": "customer",
          Authorization: `Bearer ${token}`,
        },
      })
        .then((res) => (res.ok ? res.json().catch(() => null) : null))
        .then((data) => {
          if (!active || !data) return;
          const loadedTz = data.timezone || data.timeZone;
          if (loadedTz) {
            setCustomerTimezone(loadedTz);
            const nextTodayStr = getTodayDateInputString(loadedTz);
            setSelectedDate((prev) => {
              if (!userEditedDateRef.current) return nextTodayStr;
              return prev && prev < nextTodayStr ? nextTodayStr : prev;
            });
          }
        })
        .catch(() => { });
    }

    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [isOpen, fetchBranches, customerTimeZone]);

  // Filter available branches for display
  const availableBranches = useMemo(() => {
    if (allBranches.length === 0) return [];
    const currentBizId = business?.businessid || business?._id;
    if (currentBizId) {
      const matched = allBranches.filter(
        (b) =>
          String(b.businessid) === String(currentBizId) ||
          (business?.businessname &&
            b.businessname?.toLowerCase() ===
            business.businessname.toLowerCase())
      );
      if (matched.length > 0) return matched;
    }
    return allBranches;
  }, [allBranches, business]);

  // Branch options formatted for Dropdown
  const branchOptions = useMemo(() => {
    return availableBranches.map((branch) => ({
      ...branch,
      displayLabel: branch.branchname || branch.name || "",
    }));
  }, [availableBranches]);

  // When selected branch changes, load branch hours/timezone and tables
  // Fetch branch working hours and timezone
  const fetchBranchHours = useCallback(async (branchId, ownerId) => {
    setBranchTimezone("");
    try {
      const response = await fetch(
        `${adminPanelBackendPath}/Owner/Main/GetBranchHoursTableReservation/${ownerId}/${branchId}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "x-user": "admin",
          },
        }
      );
      if (response.ok) {
        const data = await response.json();
        const timezone = data?.branchHours?.timezone || "";
        setBranchTimezone(timezone);
      }
    } catch (err) {
      console.error("Error fetching branch hours:", err);
    }
  }, []);

  // Fetch slot-aware floor availability for branch + date + time + guest count
  const fetchFloorAvailability = useCallback(async (branchId, ownerId, dateStr, timeStr, guestsVal) => {
    if (!branchId || !ownerId || !dateStr || !timeStr) return;
    setLoadingTables(true);
    setSlotErrorMessage("");
    try {
      const params = new URLSearchParams({
        date: dateStr,
        time: timeStr,
        guests: String(Number(guestsVal) || 0),
      });
      const response = await fetch(
        `${adminPanelBackendPath}/Owner/ManageTable/GetTablereservationTable/${branchId}/${ownerId}?${params.toString()}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "x-user": "admin",
          },
        }
      );
      const data = await response.json().catch(() => null);
      if (response.ok && data) {
        if (data.reservationSettings) {
          setReservationSettings(data.reservationSettings);
          if (data.reservationSettings.allowCustomerTablePick === false) {
            setReservationType("quickseat");
          }
        }
        if (Array.isArray(data)) {
          setAllTables(data);
          setFloorAreas([]);
        } else {
          const nextTables = Array.isArray(data.tables) ? data.tables : [];
          setAllTables(nextTables);
          setFloorAreas(Array.isArray(data.areas) ? data.areas : []);
          if (data.timezone) setBranchTimezone(data.timezone);
          setSelectedTable((prev) => {
            if (!prev) return null;
            const refreshed = nextTables.find((t) => Number(t.tableid) === Number(prev.tableid));
            return refreshed && refreshed.slotState === "available" ? refreshed : null;
          });
        }
      } else {
        setAllTables([]);
        setFloorAreas([]);
        setSelectedTable(null);
        if (data?.reservationSettings) {
          setReservationSettings(data.reservationSettings);
          if (data.reservationSettings.allowCustomerTablePick === false) {
            setReservationType("quickseat");
          }
        }
        setSlotErrorMessage(data?.message || "");
      }
    } catch (err) {
      console.error("Error fetching floor availability:", err);
      setAllTables([]);
      setFloorAreas([]);
      setSelectedTable(null);
    } finally {
      setLoadingTables(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      if (selectedBranch?.branchid && selectedBranch?.ownerid) {
        fetchBranchHours(selectedBranch.branchid, selectedBranch.ownerid);
      } else {
        setBranchTimezone("");
        setAllTables([]);
        setFloorAreas([]);
        setSelectedTable(null);
        setSlotErrorMessage("");
      }
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedBranch, fetchBranchHours]);

  useEffect(() => {
    if (!isOpen || !selectedBranch?.branchid || !selectedBranch?.ownerid) return;
    if (!selectedDate || !selectedTime) return;
    const timer = setTimeout(() => {
      fetchFloorAvailability(
        selectedBranch.branchid,
        selectedBranch.ownerid,
        selectedDate,
        selectedTime,
        guestCount
      );
    }, 0);
    return () => clearTimeout(timer);
  }, [isOpen, selectedBranch, selectedDate, selectedTime, guestCount, fetchFloorAvailability]);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      if (cancelled) return;
      if (!isOpen || !selectedBranch?.branchid || !selectedBranch?.ownerid || !selectedDate || !selectedTime) {
        setDepositQuote(null);
        setAvailableGateways([]);
        return;
      }
      const customerId = typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : null;
      const formattedTime = formatTime12h(selectedTime);
      setLoadingQuote(true);
      fetch(
        `${adminPanelBackendPath}/Website/Profile/DepositQuote${customerId ? `/${customerId}` : ""}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-user": "customer" },
          body: JSON.stringify({
            ownerid: selectedBranch.ownerid,
            branchid: selectedBranch.branchid,
            guestCount: parseInt(guestCount, 10) || 1,
            areaId: reservationType === "pickspot" && selectedTable ? selectedTable.areaid : null,
            reservationDate: selectedDate,
            reservationTime: formattedTime,
            timezone: branchTimezone || "UTC",
          }),
        }
      )
        .then((res) => (res.ok ? res.json().catch(() => null) : null))
        .then((data) => {
          if (cancelled || !data) return;
          setDepositQuote(data.quote || null);
          const gws = Array.isArray(data.gateways) ? data.gateways : [];
          setAvailableGateways(gws);
          setSelectedProvider((prev) => (prev && gws.some((g) => g.id === prev) ? prev : gws[0]?.id || ""));
        })
        .catch(() => {
          if (!cancelled) {
            setDepositQuote(null);
            setAvailableGateways([]);
          }
        })
        .finally(() => {
          if (!cancelled) setLoadingQuote(false);
        });
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [isOpen, selectedBranch, selectedDate, selectedTime, guestCount, reservationType, selectedTable, branchTimezone]);

  // Form Validation
  const validateForm = () => {
    const newErrors = {};

    if (!selectedBranch) {
      newErrors.branch = translations.pleaseselectbranchfirst;
    }

    if (!selectedDate) {
      newErrors.date = translations.pleaseselectdate;
    }

    if (!selectedTime) {
      newErrors.time = translations.pleaseselecttime;
    }

    if (!guestCount || Number(guestCount) < 1) {
      newErrors.guests = translations.pleaseenterguest;
    }

    if (reservationType === "pickspot" && !selectedTable) {
      newErrors.table = translations.pleaseselecttable;
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Submit Reservation
  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!validateForm() || isSubmitting) return;

    const customerId = localStorage.getItem(customerIdName);
    if (!customerId) {
      showSnackbar(translations.pleasesignin, "warning");
      return;
    }

    setIsSubmitting(true);
    try {
      const formattedTime = formatTime12h(selectedTime);

      if (depositQuote?.required && availableGateways.length === 0) {
        showSnackbar(translations.nogatewayconfigured || "Online payment gateway is not configured for deposit checkout.", "error");
        setIsSubmitting(false);
        return;
      }
      if (depositQuote?.required && !selectedProvider) {
        showSnackbar(translations.selectpaymentprovider || "Please select a payment method.", "error");
        setIsSubmitting(false);
        return;
      }

      const reservationData = {
        businessid: selectedBranch.businessid || business?.businessid,
        businessname: selectedBranch.businessname || business?.businessname,
        branchid: selectedBranch.branchid,
        branchname: selectedBranch.branchname,
        branchphonenumber: selectedBranch.phone || "",
        ownerid: selectedBranch.ownerid,
        reservationtype: reservationType,
        reservationdate: selectedDate, // YYYY-MM-DD
        reservationtime: formattedTime, // 07:30 PM
        timezone: branchTimezone || "UTC",
        guest: parseInt(guestCount, 10),
        specialnotes: specialNotes.trim(),
        channel: "website",
        ...(depositQuote?.required && selectedProvider ? {
          provider: selectedProvider,
          successUrl: `${window.location.origin}/reservation`,
          cancelUrl: `${window.location.origin}/reservation`,
        } : {}),
        ...(reservationType === "pickspot" && selectedTable
          ? {
            areaid: selectedTable.areaid,
            areaname: selectedTable.areaname,
            tableid: selectedTable.tableid,
            tableno: selectedTable.tableno,
            capacity: selectedTable.capacity,
          }
          : {}),
      };

      const response = await fetch(
        `${adminPanelBackendPath}/Website/Profile/AddTableReservation/${customerId}`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-user": "admin",
          },
          body: JSON.stringify(reservationData),
        }
      );

      const result = await response.json().catch(() => null);
      if (HandleUnauthorized(result)) {
        setIsSubmitting(false);
        return;
      }

      if (response.ok && result?.requiresDeposit && result?.session) {
        const { transactionRef, provider, session } = result;
        if (provider === "stripe" && session.checkoutUrl) {
          window.location.href = session.checkoutUrl;
          return;
        }
        if (provider === "paypal" && session.approvalUrl) {
          window.location.href = session.approvalUrl;
          return;
        }
        if (provider === "razorpay" && session.providerOrderId) {
          const loaded = await loadRazorpayCheckoutScript();
          if (!loaded) {
            showSnackbar(translations.paymentfailed || "Unable to load Razorpay checkout.", "error");
            setIsSubmitting(false);
            return;
          }
          const rzp = new window.Razorpay({
            key: session.publicKey,
            order_id: session.providerOrderId,
            currency: session.currency,
            name: selectedBranch.businessname || business?.businessname || "SavoryOps",
            description: `Table Reservation Deposit (${transactionRef})`,
            handler: async (rzpResponse) => {
              try {
                setIsSubmitting(true);
                const verifyRes = await fetch(
                  `${adminPanelBackendPath}/Website/Profile/VerifyReservationDepositPayment`,
                  {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "x-user": "admin" },
                    body: JSON.stringify({
                      ownerId: selectedBranch.ownerid,
                      transactionRef,
                      verificationPayload: rzpResponse,
                    }),
                  }
                );
                const verifyData = await verifyRes.json().catch(() => ({}));
                if (verifyRes.ok) {
                  showSnackbar(
                    translations.depositpaidbookingconfirmed || "Deposit paid and reservation confirmed!",
                    "success"
                  );
                  if (onSuccess) onSuccess();
                  onClose();
                } else {
                  showSnackbar(verifyData?.message || translations.paymentfailed || "Payment verification failed.", "error");
                }
              } catch {
                showSnackbar(translations.paymentfailed || "Payment verification failed.", "error");
              } finally {
                setIsSubmitting(false);
              }
            },
            modal: {
              ondismiss: () => {
                setIsSubmitting(false);
                showSnackbar(
                  translations.depositpaymentpendinghint || "Deposit payment cancelled. Complete it within the hold window before expiry.",
                  "warning"
                );
                if (onSuccess) onSuccess();
              },
            },
            theme: { color: "#028802" },
          });
          rzp.on("payment.failed", (failRes) => {
            setIsSubmitting(false);
            showSnackbar(failRes?.error?.description || translations.paymentfailed || "Payment failed.", "error");
          });
          rzp.open();
          return;
        }
        showSnackbar(translations.paymentfailed || "Unsupported payment session.", "error");
        setIsSubmitting(false);
        return;
      }

      if (response.ok) {
        showSnackbar(
          translations.tablereservationsavedsuccessfully,
          "success"
        );
        if (onSuccess) onSuccess();
        onClose();
      } else {
        showSnackbar(
          result?.message ||
          translations.somethingWentWrong,
          "error"
        );
        if (response.status === 409 && selectedBranch?.branchid && selectedBranch?.ownerid) {
          setSelectedTable(null);
          fetchFloorAvailability(
            selectedBranch.branchid,
            selectedBranch.ownerid,
            selectedDate,
            selectedTime,
            guestCount
          );
        }
      }
    } catch (err) {
      console.error("Error saving reservation:", err);
      showSnackbar(
        translations.somethingWentWrong,
        "error"
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="add-reservation-modal-overlay reservation-modal-overlay" onClick={onClose}>
      <div
        className="add-reservation-modal-card reservation-modal-card add-reservation-modal"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="add-reservation-modal-header modal-header">
          <h2 className="add-reservation-modal-title modal-title">
            {translations.addreservation}
          </h2>
          <button
            type="button"
            className="add-reservation-modal-close-btn modal-close-btn"
            onClick={onClose}
            aria-label={translations.close}
          >
            <CloseIcon />
          </button>
        </div>

        {/* Modal Form */}
        <form onSubmit={handleSubmit} className="add-reservation-form reservation-form">
          <div className="add-reservation-modal-body modal-scroll-body reservation-modal-body">
            {/* 1. Branch Selector */}
            <div className="add-reservation-form-group form-group branch-form-group">
              {loadingBranches ? (
                <div className="field-loading-placeholder">
                  <CircularProgress size={18} />
                  <span>{translations.loadingbranches}</span>
                </div>
              ) : availableBranches.length === 0 ? (
                <div className="notice-chip">
                  {translations.nobranchfound}
                </div>
              ) : (
                <Dropdown
                  id="reservation-branch-dropdown"
                  label={translations.branch}
                  required={true}
                  placeholder={translations.selectbranchplaceholder}
                  options={branchOptions}
                  labelKey="displayLabel"
                  valueKey="branchid"
                  selectedValue={selectedBranch?.branchid || ""}
                  onValueChange={(newBranchId) => {
                    const found = availableBranches.find(
                      (b) => String(b.branchid) === String(newBranchId)
                    );
                    setSelectedBranch(found || null);
                    setErrors((prev) => ({ ...prev, branch: null }));
                  }}
                  showSearch={true}
                />
              )}
              {errors.branch && (
                <span className="field-error-msg">{errors.branch}</span>
              )}
            </div>

            {/* 2. Date, Time & Guests Row */}
            <div className="add-reservation-form-grid-row form-grid-row">
              <div className="add-reservation-form-group form-group">
                <label className="add-reservation-form-label form-label">
                  <CalendarMonthOutlinedIcon
                    fontSize="small"
                    className="label-icon"
                  />
                  <span>{translations.date}</span>
                </label>
                <input
                  type="date"
                  className={`add-reservation-input form-input ${errors.date ? "has-error" : ""}`}
                  min={minDateStr}
                  value={selectedDate}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    userEditedDateRef.current = true;
                    setSelectedDate(nextVal && nextVal < minDateStr ? minDateStr : nextVal);
                    setErrors((prev) => ({ ...prev, date: null }));
                  }}
                  required
                />
                {errors.date && (
                  <span className="field-error-msg error-message">{errors.date}</span>
                )}
              </div>

              <div className="add-reservation-form-group form-group">
                <label className="add-reservation-form-label form-label">
                  <AccessTimeIcon fontSize="small" className="label-icon" />
                  <span>{translations.time}</span>
                </label>
                <input
                  type="time"
                  className={`add-reservation-input form-input ${errors.time ? "has-error" : ""}`}
                  value={selectedTime}
                  onChange={(e) => {
                    setSelectedTime(e.target.value);
                    setErrors((prev) => ({ ...prev, time: null }));
                  }}
                  required
                />
                {errors.time && (
                  <span className="field-error-msg error-message">{errors.time}</span>
                )}
              </div>
            </div>

            {/* Guest Count (for both modes so floor plan matches seat capacity) */}
            <div className="add-reservation-form-group form-group guest-form-group">
              <label className="add-reservation-form-label form-label" htmlFor="reservation-guests-input">
                <GroupsOutlinedIcon fontSize="small" className="label-icon" />
                <span>{translations.guest}</span>
              </label>
              <input
                id="reservation-guests-input"
                type="number"
                className={`add-reservation-input form-input guest-input ${errors.guests ? "has-error" : ""}`}
                min="1"
                max="100"
                placeholder={translations.enterguestcount}
                value={guestCount}
                onKeyDown={(e) => {
                  if (["e", "E", "+", "-", "."].includes(e.key)) {
                    e.preventDefault();
                  }
                }}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === "") {
                    setGuestCount("");
                  } else {
                    const num = parseInt(val, 10);
                    setGuestCount(isNaN(num) || num <= 0 ? "" : String(num));
                  }
                  setErrors((prev) => ({ ...prev, guests: null }));
                }}
              />
              {errors.guests && (
                <span className="field-error-msg error-message">{errors.guests}</span>
              )}
            </div>

            {/* Timezone Indicator */}
            {branchTimezone && (
              <div className="add-reservation-timezone-badge branch-timezone-badge">
                <PublicIcon fontSize="inherit" />
                <span>{branchTimezone}</span>
              </div>
            )}

            {/* 3. Reservation Type Selector (Pick Spot Floor Plan vs Quick Seat) */}
            {reservationSettings?.allowCustomerTablePick !== false && (
              <div className="add-reservation-form-group form-group">
                <label className="add-reservation-form-label form-label">
                  <span>{translations.reservationtype}</span>
                </label>
                <div className="add-reservation-type-container type-toggle-container">
                  <button
                    type="button"
                    className={`add-reservation-type-card type-toggle-card ${reservationType === "pickspot" ? "active" : ""}`}
                    onClick={() => {
                      setReservationType("pickspot");
                      setErrors((prev) => ({ ...prev, table: null }));
                    }}
                  >
                    <div className="type-icon-circle">
                      <EventSeatIcon />
                    </div>
                    <div className="type-text-meta">
                      <span className="type-name">{translations.pickspot}</span>
                    </div>
                  </button>

                  <button
                    type="button"
                    className={`add-reservation-type-card type-toggle-card ${reservationType === "quickseat" ? "active" : ""}`}
                    onClick={() => {
                      setReservationType("quickseat");
                      setErrors((prev) => ({ ...prev, table: null }));
                    }}
                  >
                    <div className="type-icon-circle quick">
                      <BoltIcon />
                    </div>
                    <div className="type-text-meta">
                      <span className="type-name">{translations.quickseat}</span>
                    </div>
                  </button>
                </div>
              </div>
            )}

            {/* 4. Interactive Floor Plan Table Picker (when Pick Spot is selected) */}
            {reservationType === "pickspot" && reservationSettings?.allowCustomerTablePick !== false && (
              <div className="add-reservation-form-group form-group">
                <label className="add-reservation-form-label form-label">
                  <EventSeatIcon fontSize="small" className="label-icon" />
                  <span>{translations.selecttablefloorplan}</span>
                </label>
                <FloorPlanPicker
                  areas={floorAreas}
                  tables={allTables}
                  selectedTable={selectedTable}
                  onSelectTable={(tbl) => {
                    setSelectedTable(tbl);
                    setErrors((prev) => ({ ...prev, table: null }));
                  }}
                  onSelectSuggestedTime={(time24h) => {
                    setSelectedTime(time24h);
                    setErrors((prev) => ({ ...prev, time: null }));
                  }}
                  loading={loadingTables}
                  slotErrorMessage={slotErrorMessage}
                  translations={translations}
                />
                {errors.table && (
                  <span className="field-error-msg error-message">{errors.table}</span>
                )}
              </div>
            )}

            {/* 5. Special Notes */}
            <div className="add-reservation-form-group form-group">
              <label className="add-reservation-form-label form-label">
                <NotesOutlinedIcon fontSize="small" className="label-icon" />
                <span>{translations.specialnotes}</span>
              </label>
              <textarea
                className="add-reservation-textarea form-textarea"
                rows={3}
                placeholder={
                  translations.enterspecialnotes
                }
                value={specialNotes}
                onChange={(e) => setSpecialNotes(e.target.value)}
                maxLength={400}
              />
            </div>

            {/* 6. Deposit Quote & Payment Banner (Phase 2) */}
            {(loadingQuote || depositQuote?.required || depositQuote?.waivedByMembership) && (
              <div className={`reservation-deposit-quote-box ${depositQuote?.waivedByMembership ? "is-waived" : ""}`}>
                {loadingQuote ? (
                  <div className="deposit-quote-loading">
                    <CircularProgress size={16} />
                    <span>{translations.checkingdepositpolicy || "Checking deposit policy..."}</span>
                  </div>
                ) : depositQuote?.waivedByMembership ? (
                  <div className="deposit-quote-waived">
                    <strong>{translations.vipdepositwaived || "VIP Deposit Waived"}</strong>
                    <p>{depositQuote.policyText}</p>
                  </div>
                ) : depositQuote?.required ? (
                  <>
                    <div className="deposit-quote-head">
                      <span>{translations.bookingdepositrequired || "Advance Booking Deposit Required"}</span>
                      <strong>
                        {depositQuote.currencySymbol}{Number(depositQuote.amount || 0).toFixed(depositQuote.decimal ?? 2)}
                      </strong>
                    </div>
                    <p className="deposit-quote-policy">{depositQuote.policyText}</p>
                    {availableGateways.length > 0 && (
                      <div className="deposit-gateway-pills">
                        {availableGateways.map((gw) => (
                          <button
                            key={gw.id}
                            type="button"
                            className={`deposit-gw-pill ${selectedProvider === gw.id ? "active" : ""}`}
                            onClick={() => setSelectedProvider(gw.id)}
                          >
                            {gw.name}
                          </button>
                        ))}
                      </div>
                    )}
                  </>
                ) : null}
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="add-reservation-modal-footer modal-footer modal-footer-sticky">
            <button
              type="button"
              className="add-reservation-cancel-btn modal-cancel-btn cancel-ghost-btn"
              onClick={onClose}
              disabled={isSubmitting}
            >
              {translations.cancel}
            </button>
            <button
              type="submit"
              className="add-reservation-submit-btn modal-submit-btn submit-confirm-btn"
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <>
                  <CircularProgress size={18} color="inherit" />
                  <span>
                    {translations.savingreservation}
                  </span>
                </>
              ) : depositQuote?.required ? (
                <span>
                  {`Pay ${depositQuote.currencySymbol}${Number(depositQuote.amount || 0).toFixed(depositQuote.decimal ?? 2)} & Confirm`}
                </span>
              ) : (
                <span>
                  {translations.confirmbooking}
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default AddReservationModal;

