import { useState, useEffect, useCallback } from "react";
import ArrowBackIcon from "@mui/icons-material/ArrowBack";
import StorefrontIcon from "@mui/icons-material/Storefront";
import LocationOnOutlinedIcon from "@mui/icons-material/LocationOnOutlined";
import PhoneOutlinedIcon from "@mui/icons-material/PhoneOutlined";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import TableRestaurantIcon from "@mui/icons-material/TableRestaurant";
import GroupsOutlinedIcon from "@mui/icons-material/GroupsOutlined";
import NotesOutlinedIcon from "@mui/icons-material/NotesOutlined";
import PublicIcon from "@mui/icons-material/Public";
import HistoryIcon from "@mui/icons-material/History";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import ScheduleIcon from "@mui/icons-material/Schedule";
import EventSeatIcon from "@mui/icons-material/EventSeat";
import PersonOffOutlinedIcon from "@mui/icons-material/PersonOffOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import RefreshIcon from "@mui/icons-material/Refresh";
import CloseIcon from "@mui/icons-material/Close";
import CheckCircleIcon from "@mui/icons-material/CheckCircle";
import PaymentOutlinedIcon from "@mui/icons-material/PaymentOutlined";
import CircularProgress from "@mui/material/CircularProgress";

import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import {
  getReservationStatusConfig,
  getDepositStatusLabel,
  formatReservationDate,
  formatReservationTime,
  formatReservationDateTime,
  getStoredDateFormat,
  getStoredTimeFormat,
  getStoredTimeZone,
} from "./reservationHelpers.js";
import { loadRazorpayCheckoutScript } from "../../utils/loadRazorpayScript.js";
import ReservationStatusHistoryModal from "./ReservationStatusHistoryModal.jsx";
import ReservationCancelModal from "./ReservationCancelModal.jsx";
import HandleUnauthorized from "../../utils/HandleUnauthorized.jsx";
import "../../Scss/Pages/Reservation/reservationdetails.scss";

const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

const StatusIcon = ({ iconType, fontSize = "inherit" }) => {
  switch (iconType) {
    case "schedule":
      return <ScheduleIcon fontSize={fontSize} />;
    case "check":
      return <CheckCircleOutlinedIcon fontSize={fontSize} />;
    case "seat":
      return <EventSeatIcon fontSize={fontSize} />;
    case "cancel":
      return <CancelOutlinedIcon fontSize={fontSize} />;
    case "person_off":
      return <PersonOffOutlinedIcon fontSize={fontSize} />;
    default:
      return <InfoOutlinedIcon fontSize={fontSize} />;
  }
};

/**
 * Modern Skeleton Shimmer for Reservation Details
 */
const ReservationDetailsShimmer = () => (
  <div className="reservation-details-container reservation-details-shimmer">
    {/* Nav Header Shimmer */}
    <div className="reservation-details-nav-header">
      <div
        className="shimmer-line reservation-title-shimmer"
        style={{ width: 220, height: 34, borderRadius: 8 }}
      />
      <div
        className="shimmer-pill reservation-btn-shimmer"
        style={{ width: 190, height: 38, borderRadius: 9999 }}
      />
    </div>

    {/* Content Shimmer */}
    <div className="reservation-details-main-content">
      {/* Overview Card Shimmer */}
      <div className="detail-card shimmer-card overview-shimmer">
        <div className="shimmer-accent-bar green" />
        <div className="shimmer-header-row">
          <div className="shimmer-badges-row">
            <div className="shimmer-pill status-pill-shimmer" />
            <div className="shimmer-pill payment-pill-shimmer" />
          </div>
          <div className="shimmer-line date-shimmer" />
        </div>
        <div className="shimmer-grid">
          {[1, 2, 3].map((i) => (
            <div key={i} className="shimmer-info-row">
              <div className="shimmer-icon-box" />
              <div className="shimmer-text-col">
                <div className="shimmer-line text-val" />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Booking Information Shimmer */}
      <div
        className="reservation-details-section shimmer-section"
        style={{ marginTop: "1.5rem" }}
      >
        <div className="section-header-outside shimmer-section-header">
          <div className="shimmer-line header-title" style={{ width: 160 }} />
        </div>
        <div className="detail-card shimmer-card" style={{ height: 120 }}>
          <div className="shimmer-accent-bar primary" />
        </div>
      </div>
    </div>
  </div>
);

const ReservationDetails = ({
  reservationId,
  initialReservation = null,
  dateFormat,
  timeFormat,
  timeZone,
  onBack,
  onReservationUpdated,
}) => {
  const { translations = {}, isRtl } = useLanguage();
  const { showSnackbar } = useSnackbar();

  const [reservation, setReservation] = useState(initialReservation);
  const [loading, setLoading] = useState(!initialReservation && Boolean(reservationId));
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const [depositQuoteInfo, setDepositQuoteInfo] = useState(null);
  const [depositGateways, setDepositGateways] = useState([]);
  const [selectedDepositProvider, setSelectedDepositProvider] = useState("");
  const [loadingDepositGateways, setLoadingDepositGateways] = useState(false);
  const [isSubmittingDepositPayment, setIsSubmittingDepositPayment] = useState(false);

  const dtSettings = reservation?.dateTimeSettings;
  const activeDateFormat = dtSettings?.dateformat || dateFormat || getStoredDateFormat();
  const activeTimeFormat = dtSettings?.timeformat || timeFormat || getStoredTimeFormat();
  const activeTimeZone = dtSettings?.timezone || timeZone || reservation?.timezone || getStoredTimeZone();
  const bookingSlotTimeZone = reservation?.timezone || activeTimeZone;

  // Fetch full details
  const fetchDetails = useCallback(async () => {
    if (!reservationId) return;
    setLoading(true);
    try {
      const response = await fetch(
        `${adminPanelBackendPath}/Website/Profile/GetTableReservationDetails/${reservationId}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "x-user": "customer",
          },
        }
      );

      const data = await response.json().catch(() => null);
      if (HandleUnauthorized(data)) {
        setLoading(false);
        return;
      }

      if (response.ok) {
        setReservation(data);
      } else {
        showSnackbar(
          translations.reservationnotfound,
          "error"
        );
      }
    } catch (err) {
      console.error("Error fetching reservation details:", err);
      showSnackbar(
        translations.somethingWentWrong,
        "error"
      );
    } finally {
      setLoading(false);
    }
  }, [reservationId, showSnackbar, translations]);

  const loadPendingDepositOptions = useCallback(async (resObj) => {
    if (!resObj?.ownerid || !resObj?.branchid) return;
    setLoadingDepositGateways(true);
    try {
      const storedCustomerId =
        typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : null;
      const quoteCustomerId = storedCustomerId || resObj.customerid || "";
      const res = await fetch(
        `${adminPanelBackendPath}/Website/Profile/DepositQuote${quoteCustomerId ? `/${quoteCustomerId}` : ""}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-user": "admin" },
          body: JSON.stringify({
            ownerid: resObj.ownerid,
            branchid: resObj.branchid,
            guestCount: Number(resObj.guest) || 1,
            areaId: resObj.areaid || null,
            reservationDate: resObj.reservationdate || "",
            reservationTime: resObj.reservationtime || "",
            timezone: resObj.timezone || "UTC",
          }),
        }
      );
      const data = res.ok ? await res.json().catch(() => null) : null;
      if (!data) {
        setDepositQuoteInfo(null);
        setDepositGateways([]);
        setSelectedDepositProvider("");
        return;
      }
      setDepositQuoteInfo(data.quote || null);
      const gws = Array.isArray(data.gateways) ? data.gateways : [];
      setDepositGateways(gws);
      const preferredProvider = String(resObj.deposit?.paymentProvider || "").toLowerCase();
      setSelectedDepositProvider((prev) => {
        if (prev && gws.some((g) => g.id === prev)) return prev;
        if (preferredProvider && gws.some((g) => g.id === preferredProvider)) return preferredProvider;
        return gws[0]?.id || "";
      });
    } catch {
      setDepositQuoteInfo(null);
      setDepositGateways([]);
      setSelectedDepositProvider("");
    } finally {
      setLoadingDepositGateways(false);
    }
  }, []);

  const handleOpenDepositModal = () => {
    setIsDepositModalOpen(true);
    loadPendingDepositOptions(reservation);
  };

  const handleConfirmDepositPayment = async () => {
    if (isSubmittingDepositPayment || !reservation?._id) return;
    if (depositGateways.length === 0) {
      showSnackbar(translations.nogatewayconfigured, "error");
      return;
    }
    if (!selectedDepositProvider) {
      showSnackbar(translations.selectpaymentmethod, "error");
      return;
    }

    setIsSubmittingDepositPayment(true);
    try {
      const res = await fetch(
        `${adminPanelBackendPath}/Website/Profile/RetryReservationDepositSession/${reservation._id}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-user": "admin" },
          body: JSON.stringify({
            provider: selectedDepositProvider,
            channel: "website",
            successUrl: `${window.location.origin}/reservation`,
            cancelUrl: `${window.location.origin}/reservation`,
          }),
        }
      );
      const d = await res.json().catch(() => ({}));
      if (!res.ok) {
        showSnackbar(d?.message || translations.unabletostartpaymentsession, "error");
        setIsSubmittingDepositPayment(false);
        return;
      }
      if (d?.provider === "razorpay" && d?.session?.providerOrderId) {
        const loaded = await loadRazorpayCheckoutScript();
        if (!loaded) {
          showSnackbar(translations.unabletoloadrazorpay, "error");
          setIsSubmittingDepositPayment(false);
          return;
        }
        const rzp = new window.Razorpay({
          key: d.session.publicKey,
          order_id: d.session.providerOrderId,
          currency: d.session.currency,
          name: reservation.businessname || "SavoryOps",
          description: `${translations.bookingdeposit} (${d.transactionRef})`,
          handler: async (rzpResponse) => {
            try {
              const verifyRes = await fetch(
                `${adminPanelBackendPath}/Website/Profile/VerifyReservationDepositPayment`,
                {
                  method: "POST",
                  headers: { "Content-Type": "application/json", "x-user": "admin" },
                  body: JSON.stringify({
                    ownerId: reservation.ownerid,
                    transactionRef: d.transactionRef,
                    verificationPayload: rzpResponse,
                  }),
                }
              );
              const verifyData = await verifyRes.json().catch(() => ({}));
              if (verifyRes.ok) {
                showSnackbar(translations.depositpaidbookingconfirmed, "success");
                setIsDepositModalOpen(false);
                await fetchDetails();
                if (onReservationUpdated) onReservationUpdated();
              } else {
                showSnackbar(verifyData?.message || translations.unabletoverifypayment, "error");
              }
            } catch {
              showSnackbar(translations.unabletoverifypayment, "error");
            } finally {
              setIsSubmittingDepositPayment(false);
            }
          },
          modal: {
            ondismiss: () => {
              setIsSubmittingDepositPayment(false);
              showSnackbar(translations.depositpaymentpendinghint, "warning");
            },
          },
          theme: { color: "#028802" },
        });
        rzp.on("payment.failed", (failRes) => {
          setIsSubmittingDepositPayment(false);
          showSnackbar(failRes?.error?.description || translations.paymentfailed, "error");
        });
        rzp.open();
        return;
      }
      const redirectTarget = d?.session?.checkoutUrl || d?.session?.approvalUrl || d?.session?.hostedCheckoutUrl;
      if (redirectTarget) {
        window.location.href = redirectTarget;
        return;
      }
      showSnackbar(translations.unsupportedgatewaysession, "error");
      setIsSubmittingDepositPayment(false);
    } catch {
      showSnackbar(translations.somethingWentWrong, "error");
      setIsSubmittingDepositPayment(false);
    }
  };

  useEffect(() => {
    if (!reservationId) return;
    const timer = setTimeout(() => {
      setIsCancelModalOpen(false);
      setIsDepositModalOpen(false);
      fetchDetails();
    }, 0);
    return () => clearTimeout(timer);
  }, [reservationId, fetchDetails]);

  // Handle Cancel Reservation
  const handleCancelReservation = async (reason) => {
    if (!reason?.trim()) {
      showSnackbar(
        translations.pleaseentercancellationreason,
        "warning"
      );
      return;
    }

    setIsCancelling(true);
    try {
      const response = await fetch(
        `${adminPanelBackendPath}/Website/Profile/CancelTableReservation/${reservationId}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            "x-user": "admin",
          },
          body: JSON.stringify({
            cancellationreason: reason.trim(),
          }),
        }
      );

      const resData = await response.json().catch(() => null);
      if (HandleUnauthorized(resData)) {
        setIsCancelling(false);
        return;
      }

      if (response.ok) {
        if (resData?.refundFailed) {
          showSnackbar(
            resData.refundError || resData.message || translations.reservationcancelled,
            "warning"
          );
        } else {
          const refundedAmt = Number(resData?.cancellationRefund?.refundAmount || 0);
          const cur = resData?.cancellationRefund?.currency || reservation?.deposit?.currency || "";
          showSnackbar(
            refundedAmt > 0
              ? `${translations.reservationcancelled} (${translations.refund}: ${cur} ${refundedAmt.toFixed(2)})`
              : translations.reservationcancelled,
            "success"
          );
        }
        setIsCancelModalOpen(false);
        await fetchDetails();
        if (onReservationUpdated) onReservationUpdated();
      } else {
        showSnackbar(
          resData?.message ||
          translations.somethingWentWrong,
          "error"
        );
      }
    } catch (err) {
      console.error("Error cancelling reservation:", err);
      showSnackbar(
        translations.somethingWentWrong,
        "error"
      );
    } finally {
      setIsCancelling(false);
    }
  };

  if (loading && !reservation) {
    return <ReservationDetailsShimmer />;
  }

  if (!reservation) {
    return (
      <div className={`reservation-details-container ${isRtl ? "is-rtl" : ""}`}>
        <div className="reservation-details-empty-state reservations-empty-state">
          <div className="empty-icon-wrap error">
            <CancelOutlinedIcon className="empty-icon" />
          </div>
          <h2 className="empty-title">
            {translations.reservationnotfound}
          </h2>
          <p className="empty-subtitle">
            {translations.reservationnotfounddesc}
          </p>
          <div className="empty-actions">
            <button
              type="button"
              className="empty-add-btn secondary"
              onClick={onBack}
            >
              <ArrowBackIcon fontSize="small" />
              <span>
                {translations.backtoreservations}
              </span>
            </button>
            <button
              type="button"
              className="empty-add-btn primary"
              onClick={fetchDetails}
            >
              <RefreshIcon fontSize="small" />
              <span>{translations.taptoretry}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const statusConfig = getReservationStatusConfig(
    reservation?.status,
    translations
  );

  const statusNorm = String(reservation?.status || "")
    .toLowerCase()
    .replace(/[-\s_]/g, "");
  const isRejected = statusNorm === "rejected";
  const reasonText =
    reservation?.cancelreason ||
    reservation?.rejectionreason ||
    reservation?.rejectreason;

  const isCancellable =
    reservation?.status &&
    ["pending", "pendingpayment", "confirmed"].includes(statusNorm);

  const overviewDateTime = reservation.createdAtDateTimeFormatted
    || (reservation.createdAt
      ? formatReservationDateTime(
        reservation.createdAt,
        activeDateFormat,
        activeTimeFormat,
        activeTimeZone
      )
      : `${reservation.reservationdateFormatted || formatReservationDate(
        reservation.reservationdate,
        activeDateFormat,
        bookingSlotTimeZone
      )} ${reservation.reservationtimeFormatted || formatReservationTime(
        reservation.reservationtime,
        activeTimeFormat,
        bookingSlotTimeZone
      )}`);

  return (
    <div
      className={`reservation-details-container ${isRtl ? "is-rtl" : ""}`}
    >
      {/* Top Header Bar */}
      <div className="reservation-details-nav-header">
        <div className="header-reservation-title">
          <h2>
            {translations.reservationNo} #{reservation.reservationid}
          </h2>
        </div>

        <div className="header-actions">
          {(reservation.membershipVip?.memberCode || reservation.membership?.memberCode) && (
            <span
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                padding: "4px 10px",
                borderRadius: 999,
                fontSize: 12,
                fontWeight: 700,
                color: "#fff",
                backgroundColor: (reservation.membershipVip || reservation.membership)?.badgeColor || "#0d9488",
              }}
            >
              {(reservation.membershipVip || reservation.membership)?.badgeText || "VIP"} ·{" "}
              {(reservation.membershipVip || reservation.membership)?.planname || translations.member}
            </span>
          )}
          <button
            type="button"
            className="history-btn"
            onClick={() => setIsHistoryModalOpen(true)}
            title={
              translations.reservationstatushistory
            }
          >
            <HistoryIcon fontSize="small" />
            <span>
              {translations.reservationstatushistory}
            </span>
          </button>
        </div>
      </div>

      {/* Main Content Layout */}
      <div className="reservation-details-main-content">
        {/* Top Status & Meta Overview Card - Exact Match with Order Overview Card */}
        <div className="detail-card overview-card">
          <div className="card-top-accent green" />
          <div className="overview-card-header">
            <div className="overview-badges-wrap">
              <span
                className="status-badge"
                style={{
                  backgroundColor: `${statusConfig.color}18`,
                  color: statusConfig.color,
                  borderColor: `${statusConfig.color}40`,
                }}
              >
                <StatusIcon iconType={statusConfig.iconType} />
                <span>{statusConfig.label}</span>
              </span>

              <span
                className="payment-badge"
                style={{
                  backgroundColor: "#02880218",
                  color: "#028802",
                  borderColor: "#02880240",
                }}
              >
                <EventSeatIcon fontSize="inherit" />
                <span>
                  {reservation.reservationtype === "quickseat"
                    ? translations.quickseat
                    : translations.pickspot}
                </span>
              </span>

              {reservation?.deposit?.required && (
                <span
                  className="payment-badge"
                  style={{
                    backgroundColor: reservation.deposit.status === "paid" || reservation.deposit.status === "applied_to_bill"
                      ? "#d1fae5"
                      : reservation.deposit.status === "refunded" || reservation.deposit.status === "partially_refunded"
                        ? "#e0e7ff"
                        : reservation.deposit.status === "forfeited"
                          ? "#fee2e2"
                          : reservation.deposit.status === "pending_payment"
                            ? "#ffedd5"
                            : "#f1f5f9",
                    color: reservation.deposit.status === "paid" || reservation.deposit.status === "applied_to_bill"
                      ? "#065f46"
                      : reservation.deposit.status === "refunded" || reservation.deposit.status === "partially_refunded"
                        ? "#3730a3"
                        : reservation.deposit.status === "forfeited"
                          ? "#991b1b"
                          : reservation.deposit.status === "pending_payment"
                            ? "#c2410c"
                            : "#475569",
                    borderColor: "#cbd5e1",
                  }}
                >
                  <span>
                    {`${translations.bookingdeposit}: ${reservation.deposit.currency || ""} ${Number(reservation.deposit.amount || 0).toFixed(2)} · ${getDepositStatusLabel(reservation.deposit.status, translations)}${Number(reservation.deposit.refundedAmount) > 0 ? ` (${reservation.deposit.currency || ""} ${Number(reservation.deposit.refundedAmount).toFixed(2)})` : ""}`}
                  </span>
                </span>
              )}
            </div>

            <div className="overview-header-date">
              <CalendarMonthOutlinedIcon fontSize="small" />
              <span>{overviewDateTime}</span>
            </div>
          </div>

          <div className="overview-card-body">
            <div className="overview-info-grid">
              {/* Business Name */}
              <div className="info-row">
                <div className="info-icon-wrap primary">
                  <StorefrontIcon fontSize="small" />
                </div>
                <div className="info-text">
                  <span>{reservation.businessname || "SavoryOps"}</span>
                </div>
              </div>

              {/* Branch Name */}
              <div className="info-row">
                <div className="info-icon-wrap secondary">
                  <LocationOnOutlinedIcon fontSize="small" />
                </div>
                <div className="info-text">
                  <span>{reservation.branchname}</span>
                </div>
              </div>

              {/* Branch Phone / Type */}
              {reservation.branchphone ? (
                <div className="info-row">
                  <div
                    className="info-icon-wrap"
                    style={{
                      backgroundColor: "rgba(2, 136, 2, 0.12)",
                      color: "#028802",
                    }}
                  >
                    <PhoneOutlinedIcon fontSize="small" />
                  </div>
                  <div className="info-text">
                    <a
                      href={`tel:${reservation.branchphone}`}
                      style={{ textDecoration: "none", color: "inherit" }}
                    >
                      <span>{reservation.branchphone}</span>
                    </a>
                  </div>
                </div>
              ) : (
                <div className="info-row">
                  <div
                    className="info-icon-wrap"
                    style={{
                      backgroundColor: "rgba(2, 136, 2, 0.12)",
                      color: "#028802",
                    }}
                  >
                    <TableRestaurantIcon fontSize="small" />
                  </div>
                  <div className="info-text">
                    <span>
                      {reservation.reservationtype === "quickseat"
                        ? translations.quickseat
                        : translations.pickspot}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Booking Information Section - Outside Header + Detail Card */}
        <div className="reservation-details-section">
          <div className="section-header-outside">
            <div className="section-header-left">
              <TableRestaurantIcon className="section-header-icon" />
              <h3>{translations.bookingdetails}</h3>
            </div>
          </div>
          <div className="detail-card booking-info-card">
            <div className="card-top-accent green" />
            <div
              className="booking-info-content"
              style={{ padding: "1.25rem" }}
            >
              <div
                className={`booking-info-grid ${reservation.reservationtype === "pickspot"
                  ? "five-items"
                  : "four-items"
                  }`}
              >
                {/* Date */}
                <div className="booking-tile">
                  <div className="tile-icon-wrap blue">
                    <CalendarMonthOutlinedIcon fontSize="small" />
                  </div>
                  <div className="tile-text">
                    <span>
                      {reservation.reservationdateFormatted ||
                        formatReservationDate(
                          reservation.reservationdate,
                          activeDateFormat,
                          bookingSlotTimeZone
                        )}
                    </span>
                  </div>
                </div>

                {/* Time */}
                <div className="booking-tile">
                  <div className="tile-icon-wrap amber">
                    <AccessTimeIcon fontSize="small" />
                  </div>
                  <div className="tile-text">
                    <span>
                      {reservation.reservationtimeFormatted ||
                        formatReservationTime(
                          reservation.reservationtime,
                          activeTimeFormat,
                          bookingSlotTimeZone
                        )}
                    </span>
                  </div>
                </div>

                {/* Seating Details */}
                {(reservation.areaname || reservation.tableno || (Array.isArray(reservation.assignedTables) && reservation.assignedTables.length > 0)) && (
                  <>
                    <div className="booking-tile">
                      <div className="tile-icon-wrap indigo">
                        <EventSeatIcon fontSize="small" />
                      </div>
                      <div className="tile-text">
                        <span>{reservation.areaname || translations.mainarea}</span>
                      </div>
                    </div>

                    {reservation.tableno && (
                      <div className="booking-tile">
                        <div className="tile-icon-wrap green">
                          <TableRestaurantIcon fontSize="small" />
                        </div>
                        <div className="tile-text">
                          <span className="table-highlight">
                            {reservation.tableno}
                          </span>
                          {reservation.capacity ? (
                            <span className="cap-badge">
                              {reservation.capacity} {translations.seats}
                            </span>
                          ) : null}
                        </div>
                      </div>
                    )}
                  </>
                )}

                {reservation.guest ? (
                  <div className="booking-tile">
                    <div className="tile-icon-wrap green">
                      <GroupsOutlinedIcon fontSize="small" />
                    </div>
                    <div className="tile-text">
                      <span className="guest-highlight">
                        {reservation.guest || 1}{" "}
                        {reservation.guest === 1 ? translations.guest : translations.guests}
                      </span>
                    </div>
                  </div>
                ) : null}

                {/* Timezone */}
                {reservation.timezone && (
                  <div className="booking-tile">
                    <div className="tile-icon-wrap teal">
                      <PublicIcon fontSize="small" />
                    </div>
                    <div className="tile-text">
                      <span className="text-muted">
                        {reservation.timezone}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Special Requests Section (if any) */}
        {reservation.specialnotes && (
          <div className="reservation-details-section">
            <div className="section-header-outside">
              <div className="section-header-left">
                <NotesOutlinedIcon className="section-header-icon" />
                <h3>{translations.specialnotes}</h3>
              </div>
            </div>
            <div className="detail-card">
              <div
                style={{
                  padding: "1.25rem",
                  color: "#334155",
                  fontSize: "0.95rem",
                  lineHeight: 1.6,
                }}
              >
                {reservation.specialnotes}
              </div>
            </div>
          </div>
        )}

        {/* Cancellation or Rejection Reason Section */}
        {reasonText && (
          <div className="reservation-details-section">
            <div className="section-header-outside">
              <div className="section-header-left">
                <CancelOutlinedIcon className="section-header-icon red" />
                <h3>
                  {isRejected
                    ? translations.rejectionreason
                    : translations.cancellationreason}
                </h3>
              </div>
            </div>
            <div className="detail-card">
              <div
                style={{
                  padding: "1.25rem",
                  color: "#dc2626",
                  fontSize: "0.95rem",
                  lineHeight: 1.6,
                  backgroundColor: "#fff5f5",
                }}
              >
                {reasonText}
              </div>
            </div>
          </div>
        )}

        {/* Pending Deposit Completion Row */}
        {reservation?.deposit?.status === "pending_payment" && !["cancelled", "canceled", "rejected", "expired", "completed", "noshow"].includes(statusNorm) && (
          <div className="cancel-reservation-action-row" style={{ marginBottom: 12 }}>
            <button
              type="button"
              className="cancel-reservation-btn"
              style={{ backgroundColor: "#028802", borderColor: "#028802", color: "#fff" }}
              onClick={handleOpenDepositModal}
            >
              <PaymentOutlinedIcon className="cancel-btn-icon" style={{ color: "#fff" }} />
              <span>
                {`${translations.completedepositpayment} (${reservation.deposit.currency || ""} ${Number(reservation.deposit.amount || 0).toFixed(2)})`}
              </span>
            </button>
          </div>
        )}

        {/* Cancel Reservation Action Row (when Pending or Confirmed) */}
        {isCancellable && (
          <div className="cancel-reservation-action-row">
            <button
              type="button"
              className="cancel-reservation-btn"
              onClick={() => setIsCancelModalOpen(true)}
              title={translations.cancelreservation}
            >
              <CancelOutlinedIcon className="cancel-btn-icon" />
              <span>
                {translations.cancelreservation}
              </span>
            </button>
          </div>
        )}
      </div>

      {/* Reservation Status History Modal */}
      <ReservationStatusHistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        reservation={reservation}
        dateFormat={activeDateFormat}
        timeFormat={activeTimeFormat}
        timeZone={activeTimeZone}
        translations={translations}
      />

      {/* Reservation Cancel Confirmation Modal */}
      <ReservationCancelModal
        isOpen={isCancelModalOpen}
        onClose={() => setIsCancelModalOpen(false)}
        onConfirm={handleCancelReservation}
        reservationNo={reservation.reservationid}
        refundPreview={reservation.cancellationRefundPreview || null}
        isCancelling={isCancelling}
        translations={translations}
      />

      {/* Complete Deposit Payment Gateway Selector Modal */}
      {isDepositModalOpen && (
        <div
          className="reservation-deposit-modal-overlay"
          onClick={() => !isSubmittingDepositPayment && setIsDepositModalOpen(false)}
        >
          <div
            className="reservation-deposit-modal-card"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="deposit-modal-header">
              <h3>{translations.completedepositpayment}</h3>
              <button
                type="button"
                className="deposit-modal-close-btn"
                aria-label={translations.close}
                disabled={isSubmittingDepositPayment}
                onClick={() => setIsDepositModalOpen(false)}
              >
                <CloseIcon fontSize="small" />
              </button>
            </div>

            <div className="deposit-modal-summary">
              <div className="deposit-modal-amount-row">
                <span>{translations.bookingdeposit}</span>
                <strong>
                  {`${depositQuoteInfo?.currencySymbol || reservation.deposit?.currency || ""} ${Number(reservation.deposit?.amount || 0).toFixed(depositQuoteInfo?.decimal ?? 2)}`}
                </strong>
              </div>
              {depositQuoteInfo?.policyText && (
                <p className="deposit-modal-policy">{depositQuoteInfo.policyText}</p>
              )}
            </div>

            <div className="deposit-modal-gateways">
              <span className="deposit-modal-gateways-label">
                {translations.selectpaymentprovider}
              </span>
              {loadingDepositGateways ? (
                <div className="deposit-modal-loading">
                  <CircularProgress size={18} />
                  <span>{translations.checkingdepositpolicy}</span>
                </div>
              ) : depositGateways.length === 0 ? (
                <p className="deposit-modal-warning">
                  {translations.nogatewayconfigured}
                </p>
              ) : (
                <div className="deposit-modal-gateway-list">
                  {depositGateways.map((gw) => {
                    const isSelected = selectedDepositProvider === gw.id;
                    return (
                      <button
                        key={gw.id}
                        type="button"
                        className={`deposit-modal-gateway-option ${isSelected ? "selected" : ""}`}
                        onClick={() => setSelectedDepositProvider(gw.id)}
                      >
                        <span className="gateway-name">{translations[gw.id] || gw.name}</span>
                        {isSelected && <CheckCircleIcon className="gateway-check-icon" fontSize="small" />}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="deposit-modal-footer">
              <button
                type="button"
                className="deposit-modal-cancel-btn"
                disabled={isSubmittingDepositPayment}
                onClick={() => setIsDepositModalOpen(false)}
              >
                {translations.cancel}
              </button>
              <button
                type="button"
                className="deposit-modal-pay-btn"
                disabled={
                  isSubmittingDepositPayment ||
                  loadingDepositGateways ||
                  depositGateways.length === 0 ||
                  !selectedDepositProvider
                }
                onClick={handleConfirmDepositPayment}
              >
                {isSubmittingDepositPayment ? (
                  <>
                    <CircularProgress size={16} color="inherit" />
                    <span>{translations.processingpayment}</span>
                  </>
                ) : (
                  <span>
                    {`${translations.pay} ${depositQuoteInfo?.currencySymbol || reservation.deposit?.currency || ""} ${Number(reservation.deposit?.amount || 0).toFixed(depositQuoteInfo?.decimal ?? 2)} ${translations.andconfirm}`}
                  </span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ReservationDetails;