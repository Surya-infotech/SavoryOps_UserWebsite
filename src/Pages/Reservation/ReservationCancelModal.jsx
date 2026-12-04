import { useState } from "react";
import CloseIcon from "@mui/icons-material/Close";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import CircularProgress from "@mui/material/CircularProgress";
import { useLanguage } from "../../Context/useLanguage.js";
import "../../Scss/Pages/Reservation/reservationcancelmodal.scss";

const ReservationCancelDialog = ({
  onClose,
  onConfirm,
  reservationNo,
  refundPreview = null,
  isCancelling,
  translations = {},
}) => {
  const { isRtl } = useLanguage();
  const [reason, setReason] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!reason.trim()) return;
    onConfirm(reason.trim());
  };

  return (
    <div
      className={`cancel-reservation-modal-overlay ${isRtl ? "is-rtl" : ""}`}
      onClick={() => !isCancelling && onClose()}
    >
      <div
        className="cancel-reservation-modal-dialog"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="cancel-reservation-title"
      >
        <div className="modal-header">
          <div className="modal-title-wrap">
            <div className="modal-header-icon-box danger">
              <CancelOutlinedIcon className="modal-header-icon" />
            </div>
            <div className="modal-title-text">
              <h3 id="cancel-reservation-title">
                {translations.cancelreservation}
              </h3>
              {reservationNo && (
                <span className="modal-orderno-badge">
                  {translations.reservationNo} #{reservationNo}
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            className="modal-close-btn"
            onClick={onClose}
            aria-label={translations.close}
            disabled={isCancelling}
          >
            <CloseIcon fontSize="small" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="cancel-modal-body">
          <div className="cancel-modal-warning">
            <WarningAmberIcon fontSize="small" />
            <span>
              {translations.cancellationconfirmdesc}
            </span>
          </div>

          {refundPreview?.depositRequired && refundPreview?.depositStatus === "paid" && Number(refundPreview?.paidAmount) > 0 && (
            <div
              style={{
                padding: "10px 12px",
                borderRadius: 8,
                marginBottom: 14,
                fontSize: 13,
                lineHeight: 1.45,
                backgroundColor: Number(refundPreview.policyRefundAmount) > 0 ? "#ecfdf5" : "#fef2f2",
                border: `1px solid ${Number(refundPreview.policyRefundAmount) > 0 ? "#a7f3d0" : "#fecaca"}`,
                color: Number(refundPreview.policyRefundAmount) > 0 ? "#065f46" : "#991b1b",
              }}
            >
              <strong>
                {Number(refundPreview.policyRefundAmount) > 0
                  ? `${translations.depositrefundeligible || "Refund Eligible"} (${refundPreview.policyRefundPercent}%): ${refundPreview.currency || ""} ${Number(refundPreview.policyRefundAmount).toFixed(2)}`
                  : (translations.depositforfeitednotice || "Outside refund window: your booking deposit will be forfeited.")}
              </strong>
            </div>
          )}

          <div className="cancel-reason-field">
            <label htmlFor="cancel-reason-textarea">
              {translations.cancellationreason}
              <span className="required-star">*</span>
            </label>
            <textarea
              id="cancel-reason-textarea"
              className="cancel-reason-textarea"
              rows={3}
              placeholder={
                translations.entercancellationreason
              }
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              required
              disabled={isCancelling}
              autoFocus
            />
          </div>

          <div className="modal-footer-actions">
            <button
              type="button"
              className="dismiss-btn"
              onClick={onClose}
              disabled={isCancelling}
            >
              {translations.keepbooking}
            </button>
            <button
              type="submit"
              className="confirm-danger-btn"
              disabled={isCancelling || !reason.trim()}
            >
              {isCancelling ? (
                <>
                  <CircularProgress size={16} color="inherit" />
                  <span>
                    {translations.cancellingreservation}
                  </span>
                </>
              ) : (
                <span>
                  {translations.confirmcancellation}
                </span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

const ReservationCancelModal = ({ isOpen, ...props }) => {
  if (!isOpen) return null;
  return <ReservationCancelDialog {...props} />;
};

export default ReservationCancelModal;

