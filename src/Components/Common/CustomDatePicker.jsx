import { useEffect, useId, useMemo, useRef, useState } from "react";
import CalendarMonthOutlinedIcon from "@mui/icons-material/CalendarMonthOutlined";
import KeyboardArrowDownIcon from "@mui/icons-material/KeyboardArrowDown";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import LockOutlinedIcon from "@mui/icons-material/LockOutlined";
import { useLanguage } from "../../Context/useLanguage.js";
import { getHtmlLangCode } from "../../constants/languages.js";
import "../../Scss/Components/General/customdatepicker.scss";

const pad2 = (n) => String(n).padStart(2, "0");

const toYmd = (year, monthIndex, day) => `${year}-${pad2(monthIndex + 1)}-${pad2(day)}`;

const parseYmd = (ymd) => {
  if (!ymd || typeof ymd !== "string") return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (!Number.isFinite(year) || monthIndex < 0 || monthIndex > 11 || day < 1 || day > 31) {
    return null;
  }
  return { year, monthIndex, day };
};

const getTodayYmd = () => {
  const now = new Date();
  return toYmd(now.getFullYear(), now.getMonth(), now.getDate());
};

/**
 * Reusable custom calendar date picker aligned with the application's green design system.
 */
const CustomDatePicker = ({
  id,
  value = "",
  onChange,
  min,
  max,
  placeholder,
  disabled = false,
  locked = false,
  hasError = false,
  icon: TriggerIcon = CalendarMonthOutlinedIcon,
  className = "",
}) => {
  const { language, translations = {}, isRtl } = useLanguage();
  const locale = getHtmlLangCode(language);
  const generatedId = useId();
  const instanceId = id || generatedId;

  const wrapperRef = useRef(null);
  const popoverRef = useRef(null);

  const parsedValue = useMemo(() => parseYmd(value), [value]);
  const todayYmd = getTodayYmd();
  const parsedToday = useMemo(() => parseYmd(todayYmd), [todayYmd]);
  const parsedMin = useMemo(() => parseYmd(min), [min]);
  const parsedMax = useMemo(() => parseYmd(max), [max]);

  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [viewMode, setViewMode] = useState("days"); // "days" | "months" | "years"
  const [viewYear, setViewYear] = useState(
    () => (parsedValue || parsedToday).year
  );
  const [viewMonth, setViewMonth] = useState(
    () => (parsedValue || parsedToday).monthIndex
  );
  const [yearPageStart, setYearPageStart] = useState(
    () => Math.floor((parsedValue || parsedToday).year / 12) * 12
  );

  // Integrate with Dropdown & CustomCountrySelect close-other-dropdowns broadcast
  useEffect(() => {
    const handleCloseOthers = (e) => {
      if (e.detail?.id !== instanceId) {
        setIsOpen(false);
      }
    };
    window.addEventListener("close-other-dropdowns", handleCloseOthers);
    return () => window.removeEventListener("close-other-dropdowns", handleCloseOthers);
  }, [instanceId]);

  // Close on click outside or Escape key
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleClickOutside = (event) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  // Clamp horizontal popover placement inside viewport
  useEffect(() => {
    if (!isOpen || !popoverRef.current) return;
    const menu = popoverRef.current;
    menu.style.left = "";
    menu.style.right = "";
    const rect = menu.getBoundingClientRect();
    const viewportWidth = window.innerWidth;
    if (rect.right > viewportWidth - 12) {
      menu.style.left = "auto";
      menu.style.right = "0";
    } else if (rect.left < 12) {
      menu.style.right = "auto";
      menu.style.left = "0";
    }
  }, [isOpen, viewMode]);

  const toggleOpen = () => {
    if (disabled || locked) return;
    if (!isOpen) {
      const anchor = parsedValue || parsedMin || parsedToday;
      setViewYear(anchor.year);
      setViewMonth(anchor.monthIndex);
      setYearPageStart(Math.floor(anchor.year / 12) * 12);
      setViewMode("days");
      window.dispatchEvent(
        new CustomEvent("close-other-dropdowns", { detail: { id: instanceId } })
      );
      if (wrapperRef.current) {
        const rect = wrapperRef.current.getBoundingClientRect();
        const spaceBelow = window.innerHeight - rect.bottom;
        const spaceAbove = rect.top;
        setOpenUpward(spaceBelow < 340 && spaceAbove > spaceBelow);
      }
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  const weekdayLabels = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { weekday: "short" });
    return Array.from({ length: 7 }, (_, i) =>
      formatter.format(new Date(2023, 0, 1 + i, 12, 0, 0))
    );
  }, [locale]);

  const monthShortLabels = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { month: "short" });
    return Array.from({ length: 12 }, (_, m) =>
      formatter.format(new Date(2024, m, 15, 12, 0, 0))
    );
  }, [locale]);

  const monthYearLabel = useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, {
      month: "long",
      year: "numeric",
    });
    return formatter.format(new Date(viewYear, viewMonth, 15, 12, 0, 0));
  }, [locale, viewYear, viewMonth]);

  const formattedDisplay = useMemo(() => {
    if (!parsedValue) return "";
    const formatter = new Intl.DateTimeFormat(locale, {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
    return formatter.format(
      new Date(parsedValue.year, parsedValue.monthIndex, parsedValue.day, 12, 0, 0)
    );
  }, [locale, parsedValue]);

  const calendarCells = useMemo(() => {
    const firstWeekday = new Date(viewYear, viewMonth, 1, 12, 0, 0).getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0, 12, 0, 0).getDate();
    const prevMonthYear = viewMonth === 0 ? viewYear - 1 : viewYear;
    const prevMonthIndex = viewMonth === 0 ? 11 : viewMonth - 1;
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0, 12, 0, 0).getDate();

    const cells = [];
    for (let i = firstWeekday - 1; i >= 0; i -= 1) {
      const day = daysInPrevMonth - i;
      cells.push({
        day,
        ymd: toYmd(prevMonthYear, prevMonthIndex, day),
        isOutside: true,
      });
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      cells.push({
        day,
        ymd: toYmd(viewYear, viewMonth, day),
        isOutside: false,
      });
    }
    const nextMonthYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    const nextMonthIndex = viewMonth === 11 ? 0 : viewMonth + 1;
    let nextDay = 1;
    while (cells.length < 42) {
      cells.push({
        day: nextDay,
        ymd: toYmd(nextMonthYear, nextMonthIndex, nextDay),
        isOutside: true,
      });
      nextDay += 1;
    }
    return cells;
  }, [viewYear, viewMonth]);

  const isDateDisabled = (ymd) => {
    if (min && ymd < min) return true;
    if (max && ymd > max) return true;
    return false;
  };

  const handleSelectDate = (ymd) => {
    if (isDateDisabled(ymd)) return;
    onChange?.(ymd);
    setIsOpen(false);
  };

  const handleClear = (e) => {
    e.stopPropagation();
    onChange?.("");
    setIsOpen(false);
  };

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const isTodayDisabled = isDateDisabled(todayYmd);
  const isDisabledOrLocked = disabled || locked;
  const yearRange = useMemo(
    () => Array.from({ length: 12 }, (_, idx) => yearPageStart + idx),
    [yearPageStart]
  );

  const handleHeaderPrev = () => {
    if (viewMode === "days") handlePrevMonth();
    else if (viewMode === "months") setViewYear((y) => y - 1);
    else setYearPageStart((y) => y - 12);
  };

  const handleHeaderNext = () => {
    if (viewMode === "days") handleNextMonth();
    else if (viewMode === "months") setViewYear((y) => y + 1);
    else setYearPageStart((y) => y + 12);
  };

  const handleHeaderCycleMode = () => {
    if (viewMode === "days") {
      setViewMode("months");
    } else if (viewMode === "months") {
      setYearPageStart(Math.floor(viewYear / 12) * 12);
      setViewMode("years");
    } else {
      setViewMode("days");
    }
  };

  return (
    <div
      ref={wrapperRef}
      className={`custom-date-picker ${isOpen ? "is-open" : ""} ${locked ? "is-locked" : ""} ${hasError ? "has-error" : ""} ${isRtl ? "is-rtl" : ""} ${className}`}
    >
      <button
        id={id}
        type="button"
        className="custom-date-trigger"
        onClick={toggleOpen}
        disabled={isDisabledOrLocked}
        aria-expanded={isOpen}
        aria-haspopup="dialog"
      >
        <TriggerIcon className="date-trigger-icon" />
        <span className={`date-trigger-value ${!formattedDisplay ? "is-placeholder" : ""}`}>
          {formattedDisplay || placeholder || translations.pleaseselectdate}
        </span>
        {(locked || (value && !isDisabledOrLocked)) && (
          <span className="date-trigger-actions">
            {locked ? (
              <LockOutlinedIcon className="date-lock-icon" />
            ) : (
              <span
                role="button"
                tabIndex={-1}
                className="date-clear-icon-btn"
                onClick={handleClear}
                aria-label={translations.clear}
                title={translations.clear}
              >
                <CloseIcon fontSize="inherit" />
              </span>
            )}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          ref={popoverRef}
          role="dialog"
          aria-label={translations.date}
          className={`custom-date-popover ${openUpward ? "open-upward" : ""}`}
        >
          <div className="cdp-header">
            <button
              type="button"
              className="cdp-nav-btn"
              onClick={handleHeaderPrev}
              aria-label={translations.previous}
            >
              {isRtl ? <ChevronRightIcon fontSize="small" /> : <ChevronLeftIcon fontSize="small" />}
            </button>

            <button
              type="button"
              className="cdp-period-btn"
              onClick={handleHeaderCycleMode}
            >
              {viewMode === "days"
                ? monthYearLabel
                : viewMode === "months"
                  ? viewYear
                  : `${yearPageStart} – ${yearPageStart + 11}`}
              <KeyboardArrowDownIcon
                className={`cdp-period-arrow ${viewMode !== "days" ? "open" : ""}`}
              />
            </button>

            <button
              type="button"
              className="cdp-nav-btn"
              onClick={handleHeaderNext}
              aria-label={translations.next}
            >
              {isRtl ? <ChevronLeftIcon fontSize="small" /> : <ChevronRightIcon fontSize="small" />}
            </button>
          </div>

          {viewMode === "days" ? (
            <>
              <div className="cdp-weekdays">
                {weekdayLabels.map((wd, idx) => (
                  <span key={`${wd}-${idx}`} className="cdp-weekday">
                    {wd}
                  </span>
                ))}
              </div>
              <div className="cdp-days-grid">
                {calendarCells.map((cell) => {
                  const isSelected = cell.ymd === value;
                  const isToday = cell.ymd === todayYmd;
                  const isDisabledCell = isDateDisabled(cell.ymd);
                  return (
                    <button
                      key={cell.ymd}
                      type="button"
                      disabled={isDisabledCell}
                      onClick={() => handleSelectDate(cell.ymd)}
                      className={`cdp-day-cell ${cell.isOutside ? "is-outside" : ""} ${isToday ? "is-today" : ""} ${isSelected ? "is-selected" : ""}`}
                    >
                      {cell.day}
                    </button>
                  );
                })}
              </div>
            </>
          ) : viewMode === "months" ? (
            <div className="cdp-months-grid">
              {monthShortLabels.map((label, mIdx) => {
                const isSelectedMonth = mIdx === viewMonth;
                const isMonthDisabled =
                  (parsedMin && (viewYear < parsedMin.year || (viewYear === parsedMin.year && mIdx < parsedMin.monthIndex))) ||
                  (parsedMax && (viewYear > parsedMax.year || (viewYear === parsedMax.year && mIdx > parsedMax.monthIndex)));
                return (
                  <button
                    key={`${label}-${mIdx}`}
                    type="button"
                    disabled={Boolean(isMonthDisabled)}
                    className={`cdp-month-cell ${isSelectedMonth ? "is-selected" : ""}`}
                    onClick={() => {
                      setViewMonth(mIdx);
                      setViewMode("days");
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="cdp-months-grid">
              {yearRange.map((yr) => {
                const isSelectedYear = yr === viewYear;
                const isYearDisabled =
                  (parsedMin && yr < parsedMin.year) ||
                  (parsedMax && yr > parsedMax.year);
                return (
                  <button
                    key={yr}
                    type="button"
                    disabled={Boolean(isYearDisabled)}
                    className={`cdp-month-cell ${isSelectedYear ? "is-selected" : ""}`}
                    onClick={() => {
                      setViewYear(yr);
                      setViewMode("months");
                    }}
                  >
                    {yr}
                  </button>
                );
              })}
            </div>
          )}

          <div className="cdp-footer">
            <button
              type="button"
              className="cdp-footer-btn is-muted"
              onClick={handleClear}
              disabled={!value}
            >
              {translations.clear}
            </button>
            <button
              type="button"
              className="cdp-footer-btn is-primary"
              disabled={isTodayDisabled}
              onClick={() => handleSelectDate(todayYmd)}
            >
              {translations.today}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default CustomDatePicker;
