import React from "react";
import { LanguageContext } from "../../Context/languageContext.core.js";
import "../../Scss/Pages/Custom/errorboundary.scss";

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
        <div className="error-boundary-screen">
          <h2 className="error-boundary-title">
            {translations.somethingWentWrong}
          </h2>
          <p className="error-boundary-message">
            {translations.unexpecteddisplayerror}
          </p>
          <button
            type="button"
            onClick={this.handleReset}
            className="error-boundary-reload-btn"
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
