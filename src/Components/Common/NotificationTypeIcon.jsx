import RestaurantMenuOutlinedIcon from "@mui/icons-material/RestaurantMenuOutlined";
import TableRestaurantOutlinedIcon from "@mui/icons-material/TableRestaurantOutlined";
import LocalOfferOutlinedIcon from "@mui/icons-material/LocalOfferOutlined";
import EventAvailableOutlinedIcon from "@mui/icons-material/EventAvailableOutlined";
import StarsOutlinedIcon from "@mui/icons-material/StarsOutlined";
import CardMembershipOutlinedIcon from "@mui/icons-material/CardMembershipOutlined";
import CardGiftcardOutlinedIcon from "@mui/icons-material/CardGiftcardOutlined";
import AccountBalanceWalletOutlinedIcon from "@mui/icons-material/AccountBalanceWalletOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";

const NOTIFICATION_ICON_MAP = {
  order: RestaurantMenuOutlinedIcon,
  table: TableRestaurantOutlinedIcon,
  offer: LocalOfferOutlinedIcon,
  reservation: EventAvailableOutlinedIcon,
  reward: StarsOutlinedIcon,
  membership: CardMembershipOutlinedIcon,
  giftcard: CardGiftcardOutlinedIcon,
  cashback: AccountBalanceWalletOutlinedIcon,
};

/**
 * Renders the Material UI icon matching a normalized notification category.
 */
const NotificationTypeIcon = ({ type = "general", baseClass = "notif-page-type-icon" }) => {
  const key = NOTIFICATION_ICON_MAP[type] ? type : "general";
  const IconComponent = NOTIFICATION_ICON_MAP[key] || InfoOutlinedIcon;
  return <IconComponent className={`${baseClass} ${key}-icon`} />;
};

export default NotificationTypeIcon;
