import { createContext, lazy, Suspense, useContext } from "react";
import { Route, Routes, Navigate, useLocation } from "react-router-dom";
import LoadingSpinner from "../Pages/Custom/LoadingSpinner.jsx";
import { getSkeletonTypeForPath } from "../utils/routeSkeleton.js";
import { useWebsiteStatus } from "../Pages/Partials/websiteStatusContext.js";

// Lazy-loaded route pages
const HomePage = lazy(() => import("../Pages/Home/HomePage.jsx"));
const SigninPage = lazy(() => import("../Pages/Partials/SigninPage.jsx"));
const PolicyPage = lazy(() => import("../Pages/Partials/PolicyPage.jsx"));
const PageNotFound = lazy(() => import("../Pages/Partials/PageNotFound.jsx"));
const SettingsPage = lazy(() => import("../Pages/Settings/SettingsPage.jsx"));
const ProfilePage = lazy(() => import("../Pages/Profile/ProfilePage.jsx"));
const ManageAddressPage = lazy(() => import("../Pages/Profile/ManageAddressPage.jsx"));
const MyReviewsPage = lazy(() => import("../Pages/Profile/MyReviewsPage.jsx"));
const AboutPage = lazy(() => import("../Pages/About/AboutPage.jsx"));
const MenuPage = lazy(() => import("../Pages/Menu/MenuPage.jsx"));
const OffersPage = lazy(() => import("../Pages/Offers/OffersPage.jsx"));
const MembershipPage = lazy(() => import("../Pages/Membership/MembershipPage.jsx"));
const MembershipHistoryPage = lazy(() => import("../Pages/Membership/MembershipHistoryPage.jsx"));
const RewardsPage = lazy(() => import("../Pages/Rewards/RewardsPage.jsx"));
const GiftCardsPage = lazy(() => import("../Pages/GiftCards/GiftCardsPage.jsx"));
const CashbackWalletPage = lazy(() => import("../Pages/Cashback/CashbackWalletPage.jsx"));
const CartPage = lazy(() => import("../Pages/Cart/CartPage.jsx"));
const CheckoutPage = lazy(() => import("../Pages/Cart/CheckoutPage.jsx"));
const OrdersPage = lazy(() => import("../Pages/Orders/OrdersPage.jsx"));
const ReservationPage = lazy(() => import("../Pages/Reservation/ReservationPage.jsx"));
const NotificationsPage = lazy(() => import("../Pages/Notifications/NotificationsPage.jsx"));

const customerTokenName = import.meta.env.VITE_CUSTOMERTOKEN_NAME;
const customerIdName = import.meta.env.VITE_CUSTOMERID_NAME;

const AuthCheckingContext = createContext(false);

const ProtectedRoute = ({ children, skeletonType = "page" }) => {
  const location = useLocation();
  const authChecking = useContext(AuthCheckingContext);
  const token = localStorage.getItem(customerTokenName);
  const customerId = localStorage.getItem(customerIdName);

  if ((!token || !customerId) && authChecking) {
    return <LoadingSpinner type={skeletonType} />;
  }

  if (!token || !customerId) {
    return <Navigate to="/signin" state={{ from: location.pathname }} replace />;
  }

  return children;
};

const RewardsProtectedRoute = ({ children }) => {
  const { loading, rewardsEnabled } = useWebsiteStatus();

  if (loading) {
    return <LoadingSpinner type="rewards" />;
  }

  if (!rewardsEnabled) {
    return <Navigate to="/" replace />;
  }

  return children;
};

const withRouteSkeleton = (element, type, isProtected = false) => {
  const suspended = (
    <Suspense fallback={<LoadingSpinner type={type} />}>{element}</Suspense>
  );
  return isProtected ? <ProtectedRoute skeletonType={type}>{suspended}</ProtectedRoute> : suspended;
};

const HomeRouter = ({ authChecking = false }) => {
  const location = useLocation();
  const routeSkeletonType = getSkeletonTypeForPath(location.pathname, location.search);
  const reservationSkeletonType =
    routeSkeletonType === "reservation-detail" ? "reservation-detail" : "reservation";
  const ordersSkeletonType =
    routeSkeletonType === "order-detail" ? "order-detail" : "orders";

  return (
    <AuthCheckingContext.Provider value={authChecking}>
      <Suspense fallback={<LoadingSpinner type={routeSkeletonType} />}>
        <Routes>
          <Route path="/" element={withRouteSkeleton(<HomePage />, "home")} />
          <Route path="/signin" element={withRouteSkeleton(<SigninPage />, "signin")} />
          <Route path="/policy/:policyId" element={withRouteSkeleton(<PolicyPage />, "policy")} />
          <Route path="/policy" element={withRouteSkeleton(<PolicyPage />, "policy")} />
          <Route path="/menu" element={withRouteSkeleton(<MenuPage />, "menu")} />
          <Route path="/cart" element={withRouteSkeleton(<CartPage />, "cart")} />
          <Route path="/checkout" element={withRouteSkeleton(<CheckoutPage />, "checkout", true)} />
          <Route path="/offers" element={withRouteSkeleton(<OffersPage />, "offers")} />
          <Route path="/membership" element={withRouteSkeleton(<MembershipPage />, "offers")} />
          <Route path="/membershiphistory" element={withRouteSkeleton(<MembershipHistoryPage />, "offers", true)} />
          <Route
            path="/rewards"
            element={
              <RewardsProtectedRoute>
                {withRouteSkeleton(<RewardsPage />, "rewards", true)}
              </RewardsProtectedRoute>
            }
          />
          <Route path="/giftcards" element={withRouteSkeleton(<GiftCardsPage />, "giftcards", true)} />
          <Route path="/cashback" element={withRouteSkeleton(<CashbackWalletPage />, "cashback", true)} />
          <Route path="/wallet" element={withRouteSkeleton(<CashbackWalletPage />, "cashback", true)} />
          <Route
            path="/reservation"
            element={withRouteSkeleton(<ReservationPage />, reservationSkeletonType, true)}
          />
          <Route
            path="/reservation/:reservationId"
            element={withRouteSkeleton(<ReservationPage />, "reservation-detail", true)}
          />
          <Route
            path="/reservationdetails/:reservationId"
            element={withRouteSkeleton(<ReservationPage />, "reservation-detail", true)}
          />
          <Route path="/about" element={withRouteSkeleton(<AboutPage />, "about")} />
          <Route
            path="/orders"
            element={withRouteSkeleton(<OrdersPage />, ordersSkeletonType, true)}
          />
          <Route
            path="/orderdetails/:orderId"
            element={withRouteSkeleton(<OrdersPage />, "order-detail", true)}
          />
          <Route
            path="/orders/:orderId"
            element={withRouteSkeleton(<OrdersPage />, "order-detail", true)}
          />
          <Route path="/settings" element={withRouteSkeleton(<SettingsPage />, "settings", true)} />
          <Route path="/profile" element={withRouteSkeleton(<ProfilePage />, "profile", true)} />
          <Route
            path="/manage-address"
            element={withRouteSkeleton(<ManageAddressPage />, "addresses", true)}
          />
          <Route path="/my-reviews" element={withRouteSkeleton(<MyReviewsPage />, "reviews", true)} />
          <Route
            path="/notifications"
            element={withRouteSkeleton(<NotificationsPage />, "notifications")}
          />
          <Route path="*" element={withRouteSkeleton(<PageNotFound />, "page")} />
        </Routes>
      </Suspense>
    </AuthCheckingContext.Provider>
  );
};

export default HomeRouter;