import ScheduleIcon from "@mui/icons-material/Schedule";
import PaymentOutlinedIcon from "@mui/icons-material/PaymentOutlined";
import TimerOffOutlinedIcon from "@mui/icons-material/TimerOffOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import EventSeatIcon from "@mui/icons-material/EventSeat";
import TaskAltIcon from "@mui/icons-material/TaskAlt";
import CancelOutlinedIcon from "@mui/icons-material/CancelOutlined";
import PersonOffOutlinedIcon from "@mui/icons-material/PersonOffOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

/**
 * Shared reservation status icon matching getReservationStatusConfig() iconType tokens.
 */
const ReservationStatusIcon = ({ iconType, fontSize = "inherit" }) => {
  switch (iconType) {
    case "schedule":
      return <ScheduleIcon fontSize={fontSize} />;
    case "payments":
      return <PaymentOutlinedIcon fontSize={fontSize} />;
    case "expired":
      return <TimerOffOutlinedIcon fontSize={fontSize} />;
    case "check":
      return <CheckCircleOutlinedIcon fontSize={fontSize} />;
    case "seat":
      return <EventSeatIcon fontSize={fontSize} />;
    case "completed":
      return <TaskAltIcon fontSize={fontSize} />;
    case "cancel":
      return <CancelOutlinedIcon fontSize={fontSize} />;
    case "person_off":
      return <PersonOffOutlinedIcon fontSize={fontSize} />;
    default:
      return <InfoOutlinedIcon fontSize={fontSize} />;
  }
};

export default ReservationStatusIcon;
