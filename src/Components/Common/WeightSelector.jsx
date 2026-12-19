import { useState } from "react";
import ScaleOutlinedIcon from "@mui/icons-material/ScaleOutlined";
import {
  formatWeightPresetLabel,
  getDefaultWeightForUnit,
  getMinimumWeightForUnit,
  getWeightPresets,
  normalizeWeightUnit,
  roundWeightQuantity,
} from "../../utils/weightUtils.js";
import "../../Scss/Components/General/dishmodals.scss";

/**
 * Reusable weight preset chips + numeric input control for weighted items.
 * Used across DishAddonModal, DishDetailModal, and CartPage.
 */
export const WeightSelector = ({
  unit = "kg",
  weight,
  onChange,
  translations = {},
  disabled = false,
}) => {
  const normalizedUnit = normalizeWeightUnit(unit);
  const presets = getWeightPresets(normalizedUnit);
  const minWeight = getMinimumWeightForUnit(normalizedUnit);
  const [isFocused, setIsFocused] = useState(false);
  const [draftText, setDraftText] = useState("");

  const displayValue = isFocused
    ? draftText
    : Number(weight) > 0
      ? String(weight)
      : "";

  const handlePresetClick = (preset) => {
    if (disabled) return;
    setDraftText(String(preset));
    onChange?.(preset);
  };

  const handleInputFocus = () => {
    setDraftText(Number(weight) > 0 ? String(weight) : "");
    setIsFocused(true);
  };

  const handleInputChange = (e) => {
    if (disabled) return;
    const raw = e.target.value;
    setDraftText(raw);
    if (raw === "" || raw === ".") {
      onChange?.(0);
      return;
    }
    const parsed = roundWeightQuantity(raw, normalizedUnit);
    onChange?.(parsed > 0 ? parsed : 0);
  };

  const handleInputBlur = () => {
    setIsFocused(false);
    const parsed = roundWeightQuantity(draftText, normalizedUnit);
    if (parsed >= minWeight) {
      onChange?.(parsed);
    }
  };

  return (
    <div className="weight-selector-block">
      <div className="weight-selector-header">
        <span className="weight-selector-label">
          <ScaleOutlinedIcon className="weight-selector-icon" />
          <span>
            {translations.selectweight} ({normalizedUnit})
          </span>
        </span>
      </div>

      <div className="weight-presets-row">
        {presets.map((preset) => {
          const isActive = Math.abs(Number(weight || 0) - preset) < 0.0001;
          return (
            <button
              key={preset}
              type="button"
              disabled={disabled}
              className={`weight-preset-chip ${isActive ? "is-active" : ""}`}
              onClick={() => handlePresetClick(preset)}
            >
              {formatWeightPresetLabel(preset, normalizedUnit)}
            </button>
          );
        })}
      </div>

      <div className="weight-custom-input-wrap">
        <input
          type="number"
          inputMode={normalizedUnit === "g" ? "numeric" : "decimal"}
          step={normalizedUnit === "g" ? "1" : "0.05"}
          min={minWeight}
          value={displayValue}
          disabled={disabled}
          onFocus={handleInputFocus}
          onChange={handleInputChange}
          onBlur={handleInputBlur}
          placeholder={String(getDefaultWeightForUnit(normalizedUnit))}
          aria-label={`${translations.selectweight} (${normalizedUnit})`}
          className="weight-custom-input"
        />
        <span className="weight-input-unit-tag">{normalizedUnit}</span>
      </div>
    </div>
  );
};
