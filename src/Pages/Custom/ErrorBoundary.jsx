import React from "react";
import { LanguageContext } from "../../Context/languageContext.core.js";

class ErrorBoundary extends React.Component {
  static contextType = LanguageContext;
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env?.DEV) {
      console.error("[ErrorBoundary]", error, errorInfo);
    }
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      const translations = this.context?.translations || {};
      return (
        <div
          style={{
            minHeight: "60vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: "24px",
            textAlign: "center",
            fontFamily: "system-ui, -apple-system, sans-serif",
          }}
        >
          <h2 style={{ marginBottom: "8px", fontSize: "1.25rem", fontWeight: 700, color: "#111827" }}>
            {translations.somethingWentWrong}
          </h2>
          <p style={{ marginBottom: "20px", maxWidth: "420px", fontSize: "0.95rem", color: "#4b5563" }}>
            {translations.unexpecteddisplayerror}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            style={{
              backgroundColor: "var(--primary-color, #16a34a)",
              color: "#ffffff",
              border: "none",
              borderRadius: "8px",
              padding: "10px 20px",
              fontSize: "0.95rem",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {translations.reloadpage}
          </button>
        </div>
      );
    }

    return this.props.children;
  }
}

export default ErrorBoundary;
