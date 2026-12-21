import { useMemo, useEffect } from "react";
import DOMPurify from "dompurify";
import { Link, useParams } from "react-router-dom";
import PolicyOutlinedIcon from "@mui/icons-material/PolicyOutlined";
import ShieldOutlinedIcon from "@mui/icons-material/ShieldOutlined";
import AccessTimeOutlinedIcon from "@mui/icons-material/AccessTimeOutlined";
import RestaurantIcon from "@mui/icons-material/Restaurant";
import { useWebsiteStatus } from "./websiteStatusContext.js";
import { useLanguage } from "../../Context/useLanguage.js";
import Breadcrumbs from "../../Components/Common/Breadcrumbs.jsx";
import LoadingSpinner from "../Custom/LoadingSpinner.jsx";
import "../../Scss/Pages/Partials/policypage.scss";

const PolicyPage = () => {
  const { policyId } = useParams();
  const { business, policies = [], loading } = useWebsiteStatus();
  const { translations = {}, isRtl } = useLanguage();

  const policyTypeLabels = {
    general: translations.generalpolicy,
    order: translations.orderdeliverypolicy,
    table_reservation: translations.tablereservationpolicy,
  };

  // Active policies for this business
  const activePolicies = useMemo(() => {
    return (policies || []).filter((p) => p.status !== false);
  }, [policies]);

  // Find targeted policy by title, slug, policyType, ID, or policyid
  const currentPolicy = useMemo(() => {
    if (!activePolicies.length) return null;

    if (!policyId) {
      // Default to first general policy, or first available policy
      const firstGeneral = activePolicies.find((p) => p.policyType === "general");
      return firstGeneral || activePolicies[0];
    }

    let decodedId = "";
    try {
      decodedId = decodeURIComponent(String(policyId)).trim().toLowerCase();
    } catch {
      decodedId = String(policyId).trim().toLowerCase();
    }
    const cleanId = String(policyId).trim().toLowerCase();

    // 1. Direct title match (case-insensitive) e.g. "Order Cancellation Policy", "Terms & Condition"
    let found = activePolicies.find(
      (p) => p.title?.trim().toLowerCase() === decodedId || p.title?.trim().toLowerCase() === cleanId
    );
    if (found) return found;

    // 2. Title slug match (e.g. "terms-condition", "privacy-policy")
    found = activePolicies.find((p) => {
      const slug = p.title?.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
      return slug === decodedId || slug === cleanId;
    });
    if (found) return found;

    // 3. Match policyType (e.g. "general", "order", "table_reservation")
    found = activePolicies.find(
      (p) => p.policyType?.toLowerCase() === decodedId || p.policyType?.toLowerCase() === cleanId
    );
    if (found) return found;

    // 4. Fallback: match MongoDB _id or numeric policyid
    found = activePolicies.find(
      (p) => String(p._id) === cleanId || String(p.policyid) === cleanId
    );
    if (found) return found;

    return activePolicies[0] || null;
  }, [activePolicies, policyId]);

  const businessName = business?.businessname || "";
  const logoUrl = business?.imageUrl;

  // Update document title for policy page
  useEffect(() => {
    if (businessName) {
      const policyTitle = currentPolicy?.title || translations.termsofservice;
      document.title = `${policyTitle} | ${businessName}`;
    }
  }, [currentPolicy, businessName, translations]);

  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    try {
      const date = new Date(dateStr);
      return date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "long",
        day: "numeric",
      });
    } catch {
      return dateStr;
    }
  };

  const cleanContent = useMemo(() => {
    if (!currentPolicy?.content) return "";
    let html = currentPolicy.content;
    // Replace non-breaking spaces (&nbsp; and \u00a0) with regular spaces so text wraps properly
    html = html.replace(/&nbsp;/gi, " ").replace(/\u00a0/g, " ");
    return DOMPurify.sanitize(html, { USE_PROFILES: { html: true } });
  }, [currentPolicy?.content]);

  return (
    <div className={`policy-page-wrapper ${isRtl ? "is-rtl" : ""}`}>
      {/* Site-wide Unified Breadcrumbs */}
      <Breadcrumbs
        currentPage={currentPolicy ? currentPolicy.title : translations.termsofservice}
      />

      <div className="policy-container">
        {loading ? (
          <LoadingSpinner type="policy" showBreadcrumb={false} />
        ) : (
        <>
        {/* Multi-Policy Navigation Tabs */}
        {activePolicies.length > 1 && (
          <div className="policy-tabs-bar no-print">
            <div className="policy-tabs-scroll">
              {activePolicies.map((p) => {
                const isActive = currentPolicy && (currentPolicy._id === p._id || currentPolicy.policyid === p.policyid);
                return (
                  <Link
                    key={p._id || p.policyid}
                    to={`/policy/${encodeURIComponent(p.title.toLowerCase())}`}
                    className={`policy-tab-chip ${isActive ? "active" : ""}`}
                  >
                    <PolicyOutlinedIcon fontSize="inherit" />
                    <span>{p.title}</span>
                  </Link>
                );
              })}
            </div>
          </div>
        )}

        {/* Hero Header */}
        <header className="policy-hero-header">
          <div className="policy-hero-top">
            <div className="policy-icon-badge">
              <ShieldOutlinedIcon />
            </div>
            <div className="policy-hero-meta">
              <div className="policy-badges-row">
                <span className="policy-type-badge">
                  {currentPolicy ? policyTypeLabels[currentPolicy.policyType] || currentPolicy.policyType : translations.officialpolicy}
                </span>
                {currentPolicy?.updatedAt && (
                  <span className="policy-updated-badge">
                    <AccessTimeOutlinedIcon fontSize="inherit" />
                    <span>{translations.updated} {formatDate(currentPolicy.updatedAt)}</span>
                  </span>
                )}
              </div>
              {businessName && (
                <p className="policy-business-tag">
                  {businessName} • {translations.officialrestaurantpolicy}
                </p>
              )}
            </div>
          </div>
        </header>

        {/* Main Policy Content Card */}
        <main className="policy-content-card">
          {currentPolicy ? (
            <>
              {cleanContent ? (
                <div
                  className="policy-html-body"
                  dangerouslySetInnerHTML={{ __html: cleanContent }}
                />
              ) : (
                <div className="policy-empty-body">
                  <p>{translations.nowrittenterms}</p>
                </div>
              )}

              {/* Bottom Card Footer */}
              <div className="policy-card-footer">
                <div className="policy-footer-brand">
                  {logoUrl ? (
                    <img
                      src={logoUrl}
                      alt={businessName}
                      className="policy-footer-logo"
                      onError={(e) => {
                        e.target.style.display = "none";
                      }}
                    />
                  ) : (
                    <div className="policy-footer-logo-fallback">
                      <RestaurantIcon fontSize="small" />
                    </div>
                  )}
                  <div className="brand-info">
                    <strong>{businessName}</strong>
                    <span>{translations.committedtotransparent}</span>
                  </div>
                </div>

                <div className="policy-footer-contact">
                  {business?.email && (
                    <a href={`mailto:${business.email}`} className="contact-link">
                      {business.email}
                    </a>
                  )}
                </div>
              </div>
            </>
          ) : (
            <div className="policy-not-found-state">
              <ShieldOutlinedIcon className="not-found-icon" />
              <h2>{translations.pagenotfound}</h2>
              <p>{translations.pagenotfoundmsg}</p>
              <Link to="/" className="policy-home-btn">
                {translations.returntohome}
              </Link>
            </div>
          )}
        </main>
        </>
        )}
      </div>
    </div>
  );
};

export default PolicyPage;