import { render } from "@testing-library/react";
import { App } from "../src/App";

export function renderApp(path = "/mood") {
  window.history.replaceState({}, "", path);
  return render(<App />);
}
