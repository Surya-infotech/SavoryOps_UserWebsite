import { useState, useEffect, useCallback, lazy, Suspense, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import LoadingSpinner from "../Custom/LoadingSpinner.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/SnackbarContext.jsx";
import { useWebsiteStatus } from "../Partials/UnderMaintenance.jsx";
import {
  getStoredDateFormat,
  getStoredTimeFormat,
  getStoredTimeZone,
} from "./reservationHelpers.js";
import HandleUnauthorized from "../../utils/HandleUnauthorized.jsx";
import { getSwrCache, setSwrCache } from "../../utils/swrCache.js";
import { saveScrollPosition } from "../../utils/scrollRestoration.js";
import "../../Scss/Pages/Reservation/reservationpage.scss";

const ReservationList = lazy(() => import("./ReservationList.jsx"));
const AddReservationModal = lazy(() => import("./AddReservationModal.jsx"));
const ReservationDetails = lazy(() => import("./ReservationDetails.jsx"));

const adminPanelBackendPath = import.meta.env.VITE_BACKEND_URL;
const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

const ReservationPage = () => {
  const { reservationId: paramReservationId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { translations = {}, isRtl } = useLanguage();
  const { showSnackbar } = useSnackbar();
  const { business } = useWebsiteStatus();
  const handledPaymentReturnRef = useRef("");
  const businessDisplayName = business?.businessname || "";

  // Selected reservation id from param or query param
  const selectedReservationId = paramReservationId || searchParams.get("id") || null;

  const initialCustomerId =
    typeof localStorage !== "undefined" ? localStorage.getItem(customerIdName) : null;
  const cachedReservations = initialCustomerId
    ? getSwrCache(`reservations:${initialCustomerId}`)
    : undefined;
  const [reservations, setReservations] = useState(cachedReservations || []);
  const [loading, setLoading] = useState(!cachedReservations);

  // Date and Time formats from user preferences/localStorage
  const [dateFormat, setDateFormat] = useState(getStoredDateFormat);
  const [timeFormat, setTimeFormat] = useState(getStoredTimeFormat);
  const [timeZone, setTimeZone] = useState(getStoredTimeZone);

  // Listen for date & time format changes
  useEffect(() => {
    const handleDateTimeSettingsChange = (e) => {
      if (e?.detail) {
        if (e.detail.dateFormat) setDateFormat(e.detail.dateFormat);
        if (e.detail.timeFormat) setTimeFormat(e.detail.timeFormat);
        if (e.detail.timezone || e.detail.timeZone) {
          setTimeZone(e.detail.timezone || e.detail.timeZone);
        }
      } else {
        setDateFormat(getStoredDateFormat());
        setTimeFormat(getStoredTimeFormat());
        setTimeZone(getStoredTimeZone());
      }
    };

    window.addEventListener("dateTimeSettingsChange", handleDateTimeSettingsChange);
    window.addEventListener("storage", handleDateTimeSettingsChange);

    return () => {
      window.removeEventListener("dateTimeSettingsChange", handleDateTimeSettingsChange);
      window.removeEventListener("storage", handleDateTimeSettingsChange);
    };
  }, []);

  // Modals state
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [selectedReservation, setSelectedReservation] = useState(null);

  // Set document title
  useEffect(() => {
    const pageTitle = selectedReservationId
      ? translations.reservationdetails
      : translations.tablereservation;
    if (businessDisplayName) {
      document.title = `${pageTitle} | ${businessDisplayName}`;
    } else {
      document.title = pageTitle;
    }
  }, [selectedReservationId, translations, businessDisplayName]);

  // Fetch reservations from server
  const fetchReservations = useCallback(async () => {
    const customerId = localStorage.getItem(customerIdName);
    if (!customerId) {
      setLoading(false);
      return;
    }

    const key = `reservations:${customerId}`;
    const hasCached = Boolean(getSwrCache(key));
    if (!hasCached) setLoading(true);
    try {
      const response = await fetch(
        `${adminPanelBackendPath}/Website/Profile/GetTableReservation/${customerId}`,
        {
          method: "GET",
          headers: {
            "Content-Type": "application/json",
            "x-user": "customer",
          },
        }
      );

      const data = await response.json().catch(() => null);
      if (HandleUnauthorized(data, null, navigate)) {
        setLoading(false);
        return;
      }

      if (response.ok) {
        const list = Array.isArray(data) ? data : [];
        setSwrCache(key, list);
        setReservations(list);
        const dtSettings = list[0]?.dateTimeSettings;
        if (dtSettings) {
          if (dtSettings.dateformat) setDateFormat(dtSettings.dateformat);
          if (dtSettings.timeformat) setTimeFormat(dtSettings.timeformat);
          if (dtSettings.timezone) setTimeZone(dtSettings.timezone);
        }
      } else if (!hasCached) {
        setReservations([]);
      }
    } catch (err) {
      console.error("Error fetching reservations:", err);
      if (!hasCached) setReservations([]);
    } finally {
      setLoading(false);
    }
  }, [navigate]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchReservations();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchReservations]);

  useEffect(() => {
    const paymentStatus = searchParams.get("payment_status");
    const txn = searchParams.get("txn");
    if (!paymentStatus || !txn) return;
    const key = `${paymentStatus}:${txn}`;
    if (handledPaymentReturnRef.current === key) return;
    handledPaymentReturnRef.current = key;

    const cleanParams = () => {
      const next = new URLSearchParams(searchParams);
      ["payment_status", "provider", "txn", "session_id", "token", "PayerID"].forEach((k) => next.delete(k));
      setSearchParams(next, { replace: true });
    };

    if (paymentStatus === "cancel") {
      showSnackbar(translations.depositpaymentcancelled, "warning");
      cleanParams();
      return;
    }

    if (paymentStatus === "success") {
      fetch(`${adminPanelBackendPath}/Website/Profile/VerifyReservationDepositPayment`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user": "admin" },
        body: JSON.stringify({
          transactionRef: txn,
          sessionId: searchParams.get("session_id") || "",
          token: searchParams.get("token") || "",
        }),
      })
        .then((res) => res.json().then((d) => ({ ok: res.ok, d })).catch(() => ({ ok: false, d: {} })))
        .then(({ ok, d }) => {
          if (ok) {
            showSnackbar(
              d?.message || translations.depositpaidbookingconfirmed,
              "success"
            );
            fetchReservations();
          } else {
            showSnackbar(d?.message || translations.unabletoverifypayment, "error");
          }
        })
        .catch(() => {
          showSnackbar(translations.unabletoverifypayment, "error");
        })
        .finally(cleanParams);
    }
  }, [searchParams, setSearchParams, showSnackbar, fetchReservations, translations]);

  const handleSelectReservation = (reservation) => {
    saveScrollPosition("/reservation");
    setSelectedReservation(reservation);
    const id = reservation?._id || reservation?.reservationid;
    navigate(`/reservationdetails/${id}`);
  };

  const handleBackToList = () => {
    setSelectedReservation(null);
    navigate("/reservation", { state: { restoreScroll: true } });
  };

  const matchedReservation =
    selectedReservation ||
    (selectedReservationId
      ? reservations.find(
        (r) =>
          r._id === selectedReservationId ||
          String(r.reservationid) === String(selectedReservationId)
      )
      : null);

  const breadcrumbItems = selectedReservationId
    ? [
      { label: translations.home, path: "/" },
      {
        label: translations.tablereservation,
        path: "/reservation",
        state: { restoreScroll: true },
      },
      { label: translations.reservationdetails },
    ]
    : [
      { label: translations.home, path: "/" },
      { label: translations.tablereservation },
    ];

  return (
    <div className={`reservation-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
      {/* Site-wide Unified Breadcrumbs */}
      <Breadcrumbs items={breadcrumbItems} />

      <div className="reservation-page-container">
        <Suspense
          fallback={
            <LoadingSpinner
              type={selectedReservationId ? "reservation-detail" : "reservation"}
              showBreadcrumb={false}
            />
          }
        >
          {selectedReservationId ? (
            <ReservationDetails
              reservationId={selectedReservationId}
              initialReservation={matchedReservation}
              dateFormat={dateFormat}
              timeFormat={timeFormat}
              timeZone={timeZone}
              onBack={handleBackToList}
              onReservationUpdated={() => {
                fetchReservations();
              }}
            />
          ) : (
            <ReservationList
              reservations={reservations}
              loading={loading}
              dateFormat={dateFormat}
              timeFormat={timeFormat}
              timeZone={timeZone}
              onSelectReservation={handleSelectReservation}
              onOpenAddModal={() => setIsAddModalOpen(true)}
            />
          )}
        </Suspense>
      </div>

      {/* Add Table Reservation Modal */}
      {isAddModalOpen && (
        <Suspense fallback={null}>
          <AddReservationModal
            isOpen={isAddModalOpen}
            customerTimeZone={timeZone}
            onClose={() => setIsAddModalOpen(false)}
            onSuccess={() => {
              fetchReservations();
            }}
          />
        </Suspense>
      )}
    </div>
  );
};

export default ReservationPage;