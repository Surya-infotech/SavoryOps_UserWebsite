import { useState, useEffect, useMemo } from "react";
import CloseIcon from "@mui/icons-material/Close";
import ShoppingCartOutlinedIcon from "@mui/icons-material/ShoppingCartOutlined";
import CheckCircleOutlinedIcon from "@mui/icons-material/CheckCircleOutlined";
import AllInclusiveRoundedIcon from "@mui/icons-material/AllInclusiveRounded";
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
 * Centralized Full Dish & Deal Details Modal
 * Used in MenuPage, HomeMenuShowcase, and OffersPage
 */
export const DishDetailModal = ({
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

  const isComboItem = Boolean(
    item?.bundletype === "combo" ||
    item?.bundletype === "unlimited" ||
    item?.isDeal
  );
  const isWeighted = !isComboItem && isWeightedItem(item);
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

  const isDealScheduleAvailable = (it) => {
    if (!it) return false;
    if (it.isAvailable !== undefined) return Boolean(it.isAvailable);
    const badge = String(it.availabilityBadge || "").trim().toLowerCase();
    if (badge) return badge === "available" || badge === "available today" || badge === "limited offer";
    return true;
  };
  const isAvail = !isComboItem || isDealScheduleAvailable(item);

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

  if (!item) return null;

  const toggleAddon = (addonKey) => {
    setSelectedAddonIds((prev) =>
      prev.includes(addonKey)
        ? prev.filter((id) => id !== addonKey)
        : [...prev, addonKey]
    );
  };

  const handleConfirm = () => {
    if (isComboItem && !isAvail) {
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

  const includedItems =
    Array.isArray(item.items) && item.items.length > 0 && typeof item.items[0] === "object"
      ? item.items
      : (Array.isArray(item.includedItems) && item.includedItems.length > 0
          ? item.includedItems
          : (Array.isArray(item.items) ? item.items : []));
  const prepTime = item.preparationtime ? `${item.preparationtime} ${translations.min}` : (item.prepTime || "");

  return (
    <div className="dish-modal-overlay" onClick={onClose} role="dialog" aria-modal="true">
      <div className="dish-modal-container" onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={`dish-modal-close-btn ${!item.image ? "no-img" : ""}`}
          onClick={onClose}
          aria-label={translations.close}
        >
          <CloseIcon fontSize="small" />
        </button>

        {/* Hero Image */}
        {item.image ? (
          <div className="dish-modal-hero">
            <img src={item.image} alt={item.title} />
            {showDiet && (
              <DietIndicator isVeg={isVeg} className="dish-modal-diet-badge" />
            )}
          </div>
        ) : (
          <div className="dish-modal-no-img-diet">
            {showDiet && (
              <DietIndicator isVeg={isVeg} className="dish-modal-diet-badge" />
            )}
          </div>
        )}

        <div className="dish-modal-body">
          <div className="dish-modal-header">
            <div>
              <h3 className="dish-modal-title">{item.title}</h3>
              <div className="dish-modal-tags">
                {!isComboItem && item.categoryname && <span className="tag-badge">{item.categoryname}</span>}
                {!isComboItem && item.tag && item.tag !== item.categoryname && <span className="tag-badge">{item.tag}</span>}
                {item.menuname && <span className="tag-badge">{item.menuname}</span>}
                {item.bundletype && (
                  <span className={`tag-badge deal-ribbon-badge ${item.bundletype}`}>
                    {item.bundletype === "combo" ? (translations.combo) : (translations.unlimited)}
                  </span>
                )}
                {isComboItem && (item.availabilityBadge || item.isAvailable !== undefined) && (
                  <span
                    className={`tag-badge dish-status-badge dish-status-badge--${item.statusColor || (isAvail ? "success" : "warning")}`}
                  >
                    {item.availabilityBadge || (isAvail ? translations.available : translations.unavailable)}
                  </span>
                )}
                {isComboItem && item.sessionBadge && (
                  <span className="tag-badge dish-session-badge">
                    {item.sessionBadge}
                  </span>
                )}
                {prepTime && <span className="tag-badge">⏱ {prepTime}</span>}
                {showDiet && (
                  <span className="tag-badge">
                    {isVeg ? (translations.veg) : (translations.nonveg)}
                  </span>
                )}
                {isWeighted && (
                  <span className="tag-badge tag-badge--weight">
                    {translations.byweight} ({weightUnit})
                  </span>
                )}
              </div>
            </div>

            <span className="dish-modal-price">
              {formatPriceFromBranch(effectivePrice, selectedBranch)}
              {isWeighted ? `/${weightUnit}` : ""}
            </span>
          </div>

          {item.desc && <p className="dish-modal-desc">{item.desc}</p>}

          {/* Weight Selection */}
          {isWeighted && (
            <WeightSelector
              unit={weightUnit}
              weight={quantity}
              onChange={setQuantity}
              translations={translations}
            />
          )}

          {/* Included Items for Combos/Deals */}
          {isComboItem && includedItems.length > 0 && (
            <div className="dish-modal-addons-box">
              <h5>{translations.includeditems}</h5>
              <div className="addons-list">
                {includedItems.map((it, idx) => {
                  const itemName = typeof it === "string" ? it : (it.itemname || it.name || it.title || "");
                  const isItemUnlimited = Boolean(it?.isunlimited);
                  const qty = it?.quantity;

                  return (
                    <div key={idx} className="addon-item-row not-selectable">
                      <div className="addon-check-label">
                        <CheckCircleOutlinedIcon className="included-item-check-icon" />
                        <span>{itemName}</span>
                      </div>
                      {isItemUnlimited ? (
                        <span
                          className="addon-price addon-unlimited-pill"
                          title={translations.unlimited}
                          aria-label={translations.unlimited}
                        >
                          <AllInclusiveRoundedIcon className="addon-unlimited-icon" />
                        </span>
                      ) : (
                        qty && <span className="addon-price">x{qty}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Customizable Addons */}
          {item.addons && item.addons.length > 0 && (
            <div className="dish-modal-addons-box">
              <h5>
                {isComboItem
                  ? (translations.addons)
                  : (translations.customizableaddons)}
              </h5>
              <div className="addons-list">
                {item.addons.map((addon) => {
                  const addonKey = addon.addonid || addon._id || addon.id;

                  if (isComboItem) {
                    return (
                      <div key={addonKey} className="addon-item-row not-selectable">
                        <div className="addon-check-label">
                          <span>• {addon.addonname || addon.name}</span>
                        </div>
                        {addon.price && Number(addon.price) > 0 && (
                          <span className="addon-price">
                            +{formatPriceFromBranch(addon.price, selectedBranch)}
                          </span>
                        )}
                      </div>
                    );
                  }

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
          )}

          {/* Modal Footer with Quantity Counter (hidden on combo/unlimited/deals) */}
          {!isComboItem && (
            <div className="dish-modal-footer">
              {!isWeighted && (
                <div className="quantity-counter">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    aria-label={translations.decreasequantity}
                  >
                    -
                  </button>
                  <span>{quantity}</span>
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
                className="confirm-add-btn"
                onClick={handleConfirm}
                aria-label={translations.addtocart}
              >
                <ShoppingCartOutlinedIcon className="confirm-btn-icon" />
                <span>{formatPriceFromBranch(grandTotal, selectedBranch)}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DishDetailModal;

