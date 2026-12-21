import { useState, useEffect, useMemo } from "react";
import CloseIcon from "@mui/icons-material/Close";
import AccessTimeIcon from "@mui/icons-material/AccessTime";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import { useLanguage } from "../../Context/useLanguage.js";
import { useSnackbar } from "../../Context/useSnackbar.js";
import { formatPriceFromBranch } from "../../utils/formatCurrency.js";
import { addItemToCart } from "../../utils/cartService.js";
import { calculateItemPrice } from "../../utils/priceCalculator.js";
import {
  getDefaultWeightForUnit,
  getMinimumWeightForUnit,
  isWeightedItem,
  normalizeWeightUnit,
  roundWeightQuantity,
} from "../../utils/weightUtils.js";
import { DietIndicator } from "./DishCard.jsx";
import { WeightSelector } from "./WeightSelector.jsx";
import "../../Scss/Components/General/dishmodals.scss";

/**
 * Centralized Quick Add-on Customization Popup Modal
 * Used in MenuPage and HomeMenuShowcase
 */
export const DishAddonModal = ({
  item,
  onClose,
  selectedBranch,
  posPayload,
  branchSetting,
  selectedOrderType,
  initialQuantity = 1,
  onAddToCart,
}) => {
  const { translations = {} } = useLanguage();
  const { showSnackbar } = useSnackbar();

  const isDeal = Boolean(
    item?.isDeal ||
    item?.bundletype ||
    item?.dealsbundlesid
  );
  const isWeighted = !isDeal && isWeightedItem(item);
  const weightUnit = normalizeWeightUnit(item?.weightUnit);

  const defaultQuantity = isWeighted ? getDefaultWeightForUnit(weightUnit) : initialQuantity || 1;
  const [quantity, setQuantity] = useState(defaultQuantity);
  const [selectedAddonIds, setSelectedAddonIds] = useState([]);
  const [prevSyncKey, setPrevSyncKey] = useState({ item, initialQuantity, isWeighted, weightUnit });

  if (
    prevSyncKey.item !== item ||
    prevSyncKey.initialQuantity !== initialQuantity ||
    prevSyncKey.isWeighted !== isWeighted ||
    prevSyncKey.weightUnit !== weightUnit
  ) {
    setPrevSyncKey({ item, initialQuantity, isWeighted, weightUnit });
    setQuantity(defaultQuantity);
    setSelectedAddonIds([]);
  }

  // Close on Escape key
  useEffect(() => {
    if (!item) return;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [item, onClose]);

  const effectiveSettings = posPayload || branchSetting;

  const effectivePrice = useMemo(() => {
    if (!item) return 0;
    return calculateItemPrice(item, effectiveSettings, selectedOrderType);
  }, [item, effectiveSettings, selectedOrderType]);

  const addonsTotal = useMemo(() => {
    if (!item?.addons) return 0;
    return item.addons
      .filter((a) => selectedAddonIds.includes(a.addonid || a._id || a.id))
      .reduce((sum, a) => sum + Number(a.price ?? a.addonprice ?? 0), 0);
  }, [item, selectedAddonIds]);

  const grandTotal = useMemo(() => {
    if (isWeighted) {
      return effectivePrice * (Number(quantity) || 0) + addonsTotal;
    }
    return (effectivePrice + addonsTotal) * quantity;
  }, [effectivePrice, addonsTotal, quantity, isWeighted]);

  // Determine Veg / Non-Veg directly from database itemtype field ("Veg" / "Non Veg")
  const rawType = String(item?.itemtype || item?.itemType || "").trim().toLowerCase();
  const isNonVeg = rawType.includes("non") || item?.isNonVeg === true || (item?.isVeg === false && item?.isVeg !== undefined);
  const isVeg = !isNonVeg && (rawType.includes("veg") || item?.isVeg === true);
  const showDiet = Boolean(isVeg || isNonVeg || item?.hasDiet);

  const isDealScheduleAvailable = (it) => {
    if (!it) return false;
    if (it.isAvailable !== undefined) return Boolean(it.isAvailable);
    const badge = String(it.availabilityBadge || "").trim().toLowerCase();
    if (badge) return badge === "available" || badge === "available today" || badge === "limited offer";
    return true;
  };
  const isAvail = !isDeal || isDealScheduleAvailable(item);

  if (!item) return null;

  const toggleAddon = (addonKey) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonKey)
        ? prev.filter((id) => id !== addonKey)
        : [...prev, addonKey]
    );
  };

  const handleConfirm = () => {
    if (isDeal && !isAvail) {
      showSnackbar(
        `${item.title || translations.thisdeal} ${translations.iscurrentlyunavailable} (${item.availabilityBadge || translations.unavailable})`,
        "warning"
      );
      return;
    }
    if (isWeighted) {
      const minW = getMinimumWeightForUnit(weightUnit);
      const parsedW = roundWeightQuantity(quantity, weightUnit);
      if (!parsedW || parsedW < minW) {
        showSnackbar(translations.invalidweightwarning, "warning");
        return;
      }
    }

    const selectedAddons = (item.addons || []).map((addon) => {
      const addonKey = addon.addonid || addon._id || addon.id;
      const isSelected = selectedAddonIds.includes(addonKey);
      return {
        addonid: addon.addonid || addonKey,
        addonname: addon.addonname || addon.name,
        price: Number(addon.price ?? addon.addonprice ?? 0),
        selected: isSelected,
      };
    });

    const finalQuantity = isWeighted ? roundWeightQuantity(quantity, weightUnit) : quantity;
    const itemWithPrice = { ...item, price: effectivePrice };
    const cartOptions = {
      addons: selectedAddons,
      availableAddons: item.addons || [],
      quantity: finalQuantity,
      image: item.image || item.imageUrl,
      description: item.desc || item.description,
      showToast: showSnackbar,
    };

    if (typeof onAddToCart === "function") {
      onAddToCart(itemWithPrice, cartOptions);
    } else {
      addItemToCart(itemWithPrice, cartOptions);
    }
    onClose?.();
  };

  const prepTime = item.preparationtime
    ? `${item.preparationtime} ${translations.min}`
    : item.prepTime || "";

  return (
    <div
      className="dish-modal-overlay addon-modal-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="addon-modal-item-title"
    >
      <div className="addon-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="addon-modal-header">
          <div className="addon-header-main">
            <div className="addon-header-title-row">
              {showDiet && (
                <DietIndicator isVeg={isVeg} className="addon-header-diet" />
              )}
              <h3 id="addon-modal-item-title" className="addon-modal-item-title">
                {item.title}
              </h3>
            </div>
            <div className="addon-modal-price-meta">
              <span className="addon-base-price">
                {formatPriceFromBranch(effectivePrice, selectedBranch)}
                {isWeighted ? `/${weightUnit}` : ""}
              </span>
              {isWeighted && (
                <span className="addon-weight-tag">
                  {translations.byweight}
                </span>
              )}
              {prepTime && (
                <span className="addon-prep-time">
                  <AccessTimeIcon fontSize="inherit" /> {prepTime}
                </span>
              )}
              {isDeal && (item.availabilityBadge || item.isAvailable !== undefined) && (
                <span className={`dish-status-badge dish-status-badge--${item.statusColor || (isAvail ? "success" : "warning")}`}>
                  {item.availabilityBadge || (isAvail ? translations.available : translations.unavailable)}
                </span>
              )}
            </div>
          </div>

          {item.image && (
            <div className="addon-modal-thumb-box">
              <img src={item.image} alt={item.title} className="addon-modal-thumb" />
            </div>
          )}

          <button
            type="button"
            className="addon-modal-close-btn"
            onClick={onClose}
            aria-label={translations.close}
          >
            <CloseIcon />
          </button>
        </div>

        {/* Description if present */}
        {item.desc && <p className="addon-modal-desc">{item.desc}</p>}

        {/* Weight Selection Section */}
        {isWeighted && (
          <div className="addon-weight-section">
            <WeightSelector
              unit={weightUnit}
              weight={quantity}
              onChange={setQuantity}
              translations={translations}
            />
          </div>
        )}

        {/* Add-ons Selection Section */}
        {item.addons && item.addons.length > 0 && (
          <div className="addon-selection-section">
            <div className="dish-modal-addons-box">
              <h5>{translations.customizableaddons}</h5>
              <div className="addons-list">
                {item.addons.map((addon) => {
                  const addonKey = addon.addonid || addon._id || addon.id;
                  const isChecked = selectedAddonIds.includes(addonKey);
                  return (
                    <label
                      key={addonKey}
                      className={`addon-item-row ${isChecked ? "is-selected" : ""}`}
                    >
                      <div className="addon-check-label">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleAddon(addonKey)}
                          className="addon-checkbox-input"
                        />
                        <span>{addon.addonname || addon.name}</span>
                      </div>
                      <span className="addon-price">
                        +{formatPriceFromBranch(addon.price, selectedBranch)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Modal Bottom Sticky Footer */}
        <div className="addon-modal-footer">
          {!isWeighted && (
            <div className="addon-quantity-control">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={quantity <= 1}
                aria-label={translations.decreasequantity}
              >
                -
              </button>
              <span className="addon-qty-val">{quantity}</span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                aria-label={translations.increasequantity}
              >
                +
              </button>
            </div>
          )}

          <button
            type="button"
            className={`addon-add-cart-btn ${!isAvail ? "is-disabled" : ""}`}
            onClick={handleConfirm}
            disabled={!isAvail}
            aria-label={translations.addtocart}
            title={!isAvail ? (item.availabilityBadge || translations.unavailable) : translations.addtocart}
          >
            <ShoppingCartOutlinedIcon className="confirm-btn-icon" fontSize="small" />
            <span className="addon-total-price">
              {formatPriceFromBranch(grandTotal, selectedBranch)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};

export default DishAddonModal;

