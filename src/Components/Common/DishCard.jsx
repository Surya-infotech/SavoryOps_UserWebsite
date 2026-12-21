import AccessTimeIcon from "@mui/icons-material/AccessTime";
import AddIcon from "@mui/icons-material/Add";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import { useLanguage } from "../../Context/useLanguage.js";
import { formatPriceFromBranch } from "../../utils/formatCurrency.js";
import { isWeightedItem, normalizeWeightUnit } from "../../utils/weightUtils.js";
import "../../Scss/Components/General/dishcard.scss";

/**
 * Standard Veg/Non-Veg FSSAI-compliant diet badge using pure CSS (No SVG)
 */
export const DietIndicator = ({ isVeg, className = "" }) => {
  const { translations = {} } = useLanguage();

  return (
    <span
      className={`dish-diet-badge ${isVeg ? "veg" : "non-veg"} ${className}`}
      title={isVeg ? translations.veg : translations.nonveg}
      aria-label={isVeg ? translations.veg : translations.nonveg}
    >
      <span className="diet-box">
        <span className="diet-dot" />
      </span>
    </span>
  );
};

/**
 * Centralized Dish, Combo & Unlimited Meal Card Component
 * Single source of truth for cards across Home, Menu, and Offers pages.
 */
const DishCard = ({
  dish,
  priceFormatted,
  selectedBranch,
  count = 0,
  onCardClick,
  onAddToCart,
  onOpenAddonModal,
  className = "",
}) => {
  const { translations = {} } = useLanguage();

  if (!dish) return null;

  const bundleTypeLower = (dish.bundletype || "").toLowerCase();
  const isDeal = Boolean(
    dish.isDeal ||
    dish.bundletype ||
    dish.dealsbundlesid ||
    dish.isCombo ||
    dish.isUnlimited
  );
  const isCombo = isDeal && (bundleTypeLower === "combo" || dish.isCombo);
  const isUnlimited = isDeal && (bundleTypeLower === "unlimited" || dish.isUnlimited);
  const canShowActions = !isDeal || isCombo;
  const isWeighted = !isDeal && isWeightedItem(dish);
  const weightUnit = normalizeWeightUnit(dish.weightUnit);

  const isDealScheduleAvailable = (item) => {
    if (!item) return false;
    if (item.isAvailable !== undefined) return Boolean(item.isAvailable);
    const badge = String(item.availabilityBadge || "").trim().toLowerCase();
    if (badge) return badge === "available" || badge === "available today" || badge === "limited offer";
    return true;
  };
  const isAvail = !isDeal || isDealScheduleAvailable(dish);

  const formattedPrice =
    priceFormatted ||
    (selectedBranch ? formatPriceFromBranch(dish.price, selectedBranch) : `$${Number(dish.price || 0).toFixed(2)}`);

  // Preparation time parsing
  const rawPrep = dish.preparationtime || dish.prepTime;
  let formattedPrepTime = null;
  if (rawPrep) {
    const prepStr = String(rawPrep).trim();
    if (prepStr) {
      if (/\d+\s*(min|mins|m)/i.test(prepStr)) {
        formattedPrepTime = prepStr;
      } else if (Number(prepStr) > 0) {
        formattedPrepTime = `${prepStr} ${translations.min}`;
      }
    }
  }

  // Items included count for deals
  const includedCount =
    dish.includedCount ??
    (Array.isArray(dish.items) ? dish.items.length : 0);

  const cardClasses = [
    "dish-card",
    className,
    isDeal ? "deal-card" : "",
    isCombo ? "combo-card" : "",
    isUnlimited ? "unlimited-card" : "",
    !isAvail ? "is-unavailable" : "",
  ]
    .filter(Boolean)
    .join(" ");

  const handleCardClick = () => {
    if (typeof onCardClick === "function") {
      onCardClick(dish);
    }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      handleCardClick();
    }
  };

  const handleAddonClick = (e) => {
    e.stopPropagation();
    if (!isAvail) return;
    if (typeof onOpenAddonModal === "function") {
      onOpenAddonModal(e, dish);
    }
  };

  const handleCartClick = (e) => {
    e.stopPropagation();
    if (!isAvail) return;
    if (typeof onAddToCart === "function") {
      onAddToCart(e, dish);
    }
  };

  // Determine Veg / Non-Veg directly from database itemtype field ("Veg" / "Non Veg")
  const rawType = String(dish.itemtype || dish.itemType || "").trim().toLowerCase();
  const isNonVeg = rawType.includes("non") || dish.isNonVeg === true || (dish.isVeg === false && dish.isVeg !== undefined);
  const isVeg = !isNonVeg && (rawType.includes("veg") || dish.isVeg === true);
  const showDiet = Boolean(isVeg || isNonVeg || dish.hasDiet);

  return (
    <div
      className={cardClasses}
      onClick={handleCardClick}
      tabIndex={0}
      role="button"
      aria-label={`${translations.viewdetails}: ${dish.title}`}
      onKeyDown={handleKeyDown}
    >
      {/* 1. Image Box */}
      <div className="dish-img-box">
        <img
          src={dish.image}
          alt={dish.title}
          className="dish-img"
          loading="lazy"
        />

        {/* Ribbon Badge or Tag Badge */}
        {isDeal ? (
          isUnlimited ? (
            <span className="deal-ribbon-badge unlimited">
              {translations.unlimited}
            </span>
          ) : isCombo ? (
            <span className="deal-ribbon-badge combo">
              {translations.combo}
            </span>
          ) : dish.bundletype ? (
            <span className={`deal-ribbon-badge ${dish.bundletype}`}>
              {dish.bundletype.toUpperCase()}
            </span>
          ) : null
        ) : (
          (dish.categoryname || dish.tag) && (
            <span className="dish-tag-badge">{dish.categoryname || dish.tag}</span>
          )
        )}

        {/* Preparation Time */}
        {formattedPrepTime && (
          <span className="dish-prep-time">
            <AccessTimeIcon fontSize="inherit" />
            {formattedPrepTime}
          </span>
        )}

        {/* Availability Badge for Deals */}
        {isDeal && (dish.availabilityBadge || dish.isAvailable !== undefined) && (
          <div className="dish-card-badge-row">
            <span
              className={`dish-status-badge dish-status-badge--${dish.statusColor || (isAvail ? "success" : "warning")}`}
            >
              {dish.availabilityBadge || (isAvail ? translations.available : translations.unavailable)}
            </span>
          </div>
        )}

        {/* Diet Indicator */}
        {showDiet && <DietIndicator isVeg={isVeg} />}
      </div>

      {/* 2. Dish Content Body */}
      <div className="dish-content">
        <h3 className="dish-title" title={dish.title}>
          {dish.title}
        </h3>

        {dish.desc && (
          <p className="dish-desc" title={dish.desc}>
            {dish.desc}
          </p>
        )}

        {/* Included Items Pill for Deals */}
        {isDeal && includedCount > 0 && (
          <div className="deal-items-preview-row">
            <span className="deal-items-pill">
              🍽️ {includedCount}{" "}
              {includedCount === 1
                ? translations.itemincluded
                : translations.itemsincluded}
            </span>
          </div>
        )}

        {/* 3. Card Footer */}
        <div className="dish-footer-row">
          <div className="dish-price-group">
            <span className="dish-price">
              {formattedPrice}
              {isWeighted && <span className="dish-price-unit">/{weightUnit}</span>}
            </span>
            {isWeighted && (
              <span className="dish-weight-badge">
                {translations.byweight}
              </span>
            )}
          </div>

          <div className="dish-card-actions">
            {/* Customizable Add-on Button (shown on regular dishes and combo deals) */}
            {canShowActions && dish.addons && dish.addons.length > 0 && typeof onOpenAddonModal === "function" && (
              <button
                type="button"
                className="dish-addon-btn"
                onClick={handleAddonClick}
                disabled={!isAvail}
                title={!isAvail ? (dish.availabilityBadge || translations.unavailable) : `${translations.addons} - ${dish.title}`}
                aria-label={`${dish.title} ${translations.addons}`}
              >
                <AddIcon className="addon-btn-icon" />
              </button>
            )}

            {/* Direct Add to Cart Button (shown on regular dishes and combo deals) */}
            {canShowActions && typeof onAddToCart === "function" && (
              <button
                type="button"
                className={`dish-add-btn ${count > 0 ? "added" : ""}`}
                onClick={handleCartClick}
                disabled={!isAvail}
                aria-label={translations.addtocart}
                title={
                  !isAvail
                    ? (dish.availabilityBadge || translations.unavailable)
                    : count > 0
                      ? `${translations.added} (${count})`
                      : translations.addtocart
                }
              >
                <ShoppingCartOutlinedIcon fontSize="small" />
                {count > 0 && <span className="dish-btn-count-badge">{count}</span>}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DishCard;
export { default as DishDetailModal } from "./DishDetailModal.jsx";
export { default as DishAddonModal } from "./DishAddonModal.jsx";