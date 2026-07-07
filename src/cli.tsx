#!/usr/bin/env node
import { render } from "ink";
import { App } from "./App.js";
import { IS_RELEASE_BUILD } from "./config.js";
import { closeOwningTerminalWindowOnExit } from "./lib/terminalWindow.js";

async function main(): Promise<void> {
  const { waitUntilExit } = render(<App />);
  await waitUntilExit();

  if (IS_RELEASE_BUILD) {
    closeOwningTerminalWindowOnExit();
  }

  // Ink doesn't always fully release stdin's raw-mode listener on unmount,
  // which can leave the process hanging after exiting. Output is already
  // flushed by the time waitUntilExit() resolves, so it's safe to force exit.
  process.exit(0);
}

void main();
