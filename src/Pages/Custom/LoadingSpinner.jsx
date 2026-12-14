import CircularProgress from "@mui/material/CircularProgress";
import {
  HomeSkeleton,
  ReservationListSkeleton,
  ReservationDetailSkeleton,
  CatalogSkeleton,
  OrderListSkeleton,
  OrderDetailSkeleton,
  CartSkeleton,
  CheckoutSkeleton,
  AddressListSkeleton,
  ReviewsListSkeleton,
  NotificationsListSkeleton,
  ProfileSkeleton,
  SettingsSkeleton,
  AboutSkeleton,
  PolicySkeleton,
  SigninSkeleton,
  DetailSkeleton,
  GiftCardsSkeleton,
  CashbackWalletSkeleton,
  RewardsSkeleton,
  DefaultPageSkeleton,
} from "./RoutePageSkeletons.jsx";

/**
 * Universal loading fallback component for Suspense route-level transitions,
 * dispatching to the skeleton layout matching each route or view.
 */
const LoadingSpinner = ({ type = "page", size = 36, showBreadcrumb = true }) => {
  if (type === "spinner") {
    return (
      <div className="loading-spinner-fallback">
        <CircularProgress
          size={size}
          sx={{ color: "var(--primary-color, #028802)" }}
        />
      </div>
    );
  }

  switch (type) {
    case "home":
      return <HomeSkeleton />;
    case "reservation":
      return <ReservationListSkeleton showBreadcrumb={showBreadcrumb} />;
    case "reservation-detail":
      return <ReservationDetailSkeleton showBreadcrumb={showBreadcrumb} />;
    case "menu":
    case "offers":
      return <CatalogSkeleton variant={type} />;
    case "orders":
      return <OrderListSkeleton showBreadcrumb={showBreadcrumb} />;
    case "order-detail":
      return <OrderDetailSkeleton showBreadcrumb={showBreadcrumb} />;
    case "cart":
      return <CartSkeleton />;
    case "checkout":
      return <CheckoutSkeleton />;
    case "addresses":
      return <AddressListSkeleton />;
    case "reviews":
      return <ReviewsListSkeleton />;
    case "notifications":
      return <NotificationsListSkeleton />;
    case "profile":
      return <ProfileSkeleton showBreadcrumb={showBreadcrumb} />;
    case "settings":
      return <SettingsSkeleton />;
    case "about":
      return <AboutSkeleton />;
    case "policy":
      return <PolicySkeleton showBreadcrumb={showBreadcrumb} />;
    case "signin":
      return <SigninSkeleton />;
    case "detail":
      return <DetailSkeleton />;
    case "giftcards":
      return <GiftCardsSkeleton showBreadcrumb={showBreadcrumb} />;
    case "cashback":
      return <CashbackWalletSkeleton showBreadcrumb={showBreadcrumb} />;
    case "rewards":
      return <RewardsSkeleton showBreadcrumb={showBreadcrumb} />;
    default:
      return <DefaultPageSkeleton />;
  }
};

export default LoadingSpinner;
