import { createContext, useContext } from "react";

export const SnackbarContext = createContext({
  showSnackbar: () => {},
});

export const useSnackbar = () => useContext(SnackbarContext);
