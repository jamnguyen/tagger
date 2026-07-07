import { useState } from "react";
import { Box } from "ink";
import { MainMenu } from "./features/MainMenu.js";
import { MENU_ENTRIES } from "./features/registry.js";

export function App() {
  const [activeFeatureId, setActiveFeatureId] = useState<string | null>(null);

  if (activeFeatureId === null) {
    return <MainMenu onSelect={setActiveFeatureId} />;
  }

  const entry = MENU_ENTRIES.find((e) => e.id === activeFeatureId);
  if (!entry) {
    // Should never happen, but fail safe back to the menu instead of crashing.
    return <MainMenu onSelect={setActiveFeatureId} />;
  }

  const Feature = entry.Component;
  return (
    <Box flexDirection="column" paddingX={1} paddingY={1}>
      <Feature onExitToMenu={() => setActiveFeatureId(null)} />
    </Box>
  );
}
