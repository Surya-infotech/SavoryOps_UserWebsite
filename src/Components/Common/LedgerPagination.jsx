import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import Dropdown from "../Dropdown/Dropdown.jsx";
import { useLanguage } from "../../Context/useLanguage.js";
import "../../Scss/Components/ledgerpagination.scss";

const ROW_LIMIT_OPTIONS = [10, 15, 25, 50].map((n) => ({ value: n, label: String(n) }));

const buildPageNumbers = (currentPage, totalPages) => {
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, currentPage - 1);
  const right = Math.min(totalPages - 1, currentPage + 1);
  if (left > 2) pages.push("ellipsis-left");
  for (let p = left; p <= right; p += 1) pages.push(p);
  if (right < totalPages - 1) pages.push("ellipsis-right");
  pages.push(totalPages);
  return pages;
};

/**
 * Shared footer pagination bar for customer ledger tables (range summary, rows-per-page selector, and page buttons).
 */
const LedgerPagination = ({
  page = 1,
  rowsPerPage = 15,
  totalRecords = 0,
  totalPages = 1,
  loading = false,
  onPageChange,
  onRowsPerPageChange,
}) => {
  const { translations = {}, isRtl } = useLanguage();

  if (totalRecords <= 0) return null;

  const safeTotalPages = Math.max(1, Number(totalPages) || 1);
  const startEntry = (page - 1) * rowsPerPage + 1;
  const endEntry = Math.min(page * rowsPerPage, totalRecords);
  const rangeSummary = (translations.showingentries || "")
    .replace("{{start}}", String(startEntry))
    .replace("{{end}}", String(endEntry))
    .replace("{{total}}", String(totalRecords));
  const pageItems = buildPageNumbers(page, safeTotalPages);

  return (
    <div className={`ledger-pagination ${isRtl ? "is-rtl" : ""}`.trim()}>
      <span className="ledger-range-text">{rangeSummary}</span>

      <div className="ledger-pagination-controls">
        <div className="ledger-rows-control">
          <span className="ledger-rows-label">{translations.rowsperpage}</span>
          <Dropdown
            className="ledger-rows-dropdown"
            options={ROW_LIMIT_OPTIONS}
            selectedValue={rowsPerPage}
            onValueChange={onRowsPerPageChange}
            showSearch={false}
            direction="up"
          />
        </div>

        {safeTotalPages > 1 && (
          <div className="pg-btns">
            <button
              type="button"
              className="pg-nav-btn"
              disabled={page <= 1 || loading}
              onClick={() => onPageChange?.(page - 1)}
            >
              <ChevronLeftIcon fontSize="small" className="pg-nav-icon" />
              <span>{translations.previous}</span>
            </button>

            <div className="pg-numbers">
              {pageItems.map((item) =>
                typeof item === "string" ? (
                  <span key={item} className="pg-ellipsis">
                    ...
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    className={`pg-num-btn ${item === page ? "active" : ""}`}
                    disabled={loading}
                    onClick={() => onPageChange?.(item)}
                  >
                    {item}
                  </button>
                )
              )}
            </div>

            <button
              type="button"
              className="pg-nav-btn"
              disabled={page >= safeTotalPages || loading}
              onClick={() => onPageChange?.(page + 1)}
            >
              <span>{translations.next}</span>
              <ChevronRightIcon fontSize="small" className="pg-nav-icon" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default LedgerPagination;
