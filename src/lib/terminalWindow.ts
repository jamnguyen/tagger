import { execSync, spawn } from "node:child_process";

/**
 * Best-effort: closes the macOS Terminal.app window this process is running
 * in, so the release build feels like quitting an app rather than leaving
 * behind an empty terminal window. Only used for the release build — in
 * dev, quitting should just return you to your existing shell.
 *
 * This intentionally does nothing (silently) unless:
 * - running on macOS, and
 * - Terminal.app is already running, and
 * - one of its windows is attached to this exact tty.
 * That makes it safe to call even when launched from iTerm, VS Code's
 * integrated terminal, a piped/non-interactive context, etc. — in all of
 * those cases no matching window is found and this is a silent no-op.
 */
export function closeOwningTerminalWindowOnExit(): void {
  if (process.platform !== "darwin") return;

  let ttyPath: string;
  try {
    ttyPath = execSync("tty", { stdio: ["pipe", "pipe", "ignore"] })
      .toString()
      .trim();
  } catch {
    return;
  }
  if (!ttyPath.startsWith("/dev/")) return;

  // Delay so this process has fully exited (and released the tty) before
  // Terminal tries to close the window — otherwise Terminal may show a
  // "process still running" confirmation prompt instead of closing quietly.
  const script = `
    if application "Terminal" is running then
      delay 0.6
      tell application "Terminal"
        try
          close (every window whose tty is "${ttyPath}")
        end try
      end tell
    end if
  `;

  try {
    const child = spawn("osascript", ["-e", script], {
      detached: true,
      stdio: "ignore",
    });
    child.unref();
  } catch {
    // Best-effort only — never let this block process exit.
  }
}
