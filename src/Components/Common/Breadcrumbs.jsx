import { Link } from "react-router-dom";
import HomeOutlinedIcon from "@mui/icons-material/HomeOutlined";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import { useLanguage } from "../../Context/useLanguage.js";
import "../../Scss/Components/breadcrumbs.scss";

/**
 * Reusable Breadcrumbs Component
 *
 * Usage:
 * <Breadcrumbs currentPage="About Us" />
 *
 * OR
 *
 * <Breadcrumbs
 *   items={[
 *     { label: "Home", path: "/" },
 *     { label: "Settings", path: "/settings" },
 *     { label: "Date & Time" },
 *   ]}
 * />
 */
const Breadcrumbs = ({
  items,
  currentPage,
  showHomeIcon = true,
  separator = null,
  variant = "pill", // "pill" (default) | "inline"
  className = "",
  containerClassName = "",
  noContainer = false,
}) => {
  const { translations = {}, isRtl } = useLanguage();

  // If items array is not passed, generate standard Home -> currentPage
  const breadcrumbList = items || [
    { label: translations.home, path: "/" },
    ...(currentPage ? [{ label: currentPage }] : []),
  ];

  const breadcrumbsNav = (
    <nav
      className={`app-breadcrumbs app-breadcrumbs--${variant} ${isRtl ? "is-rtl" : ""} ${className}`}
      aria-label={translations.breadcrumb}
    >
      <ol className="breadcrumbs-list">
        {breadcrumbList.map((item, index) => {
          const isLast = index === breadcrumbList.length - 1;
          const isFirst = index === 0;

          return (
            <li
              key={item.label || index}
              className={`breadcrumb-item ${isLast ? "is-current" : ""}`}
            >
              {index > 0 && (
                <span className="breadcrumb-separator" aria-hidden="true">
                  {separator || (
                    <ChevronRightIcon className="breadcrumb-separator-icon" />
                  )}
                </span>
              )}

              {isLast || !item.path ? (
                <span className="breadcrumb-text" aria-current="page">
                  {isFirst && showHomeIcon && (
                    <HomeOutlinedIcon className="breadcrumb-home-icon" />
                  )}
                  <span>{item.label}</span>
                </span>
              ) : (
                <Link to={item.path} state={item.state} className="breadcrumb-link">
                  {isFirst && showHomeIcon && (
                    <HomeOutlinedIcon className="breadcrumb-home-icon" />
                  )}
                  <span>{item.label}</span>
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );

  if (noContainer) {
    return breadcrumbsNav;
  }

  return (
    <div
      className={`site-breadcrumb-container ${isRtl ? "is-rtl" : ""} ${containerClassName}`}
    >
      {breadcrumbsNav}
    </div>
  );
};

export default Breadcrumbs;
