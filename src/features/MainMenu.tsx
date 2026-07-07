import { Box, Text } from "ink";
import { SelectMenu } from "../components/SelectMenu.js";
import { QUIT_MENU_ITEM, quitHint, useQuit } from "../lib/quit.js";
import { MENU_ENTRIES } from "./registry.js";

interface Props {
  onSelect: (id: string) => void;
}

export function MainMenu({ onSelect }: Props) {
  const quit = useQuit();

  const items = [
    ...MENU_ENTRIES.map((entry) => ({ value: entry.id, label: entry.label })),
    QUIT_MENU_ITEM,
  ];

  return (
    <Box flexDirection="column" paddingX={1} paddingY={1}>
      <Text bold color="cyan">
        🎵 Tagger
      </Text>
      <Text color="gray">Album cover tools for your music library</Text>
      <Box marginTop={1} marginBottom={1}>
        <SelectMenu
          items={items}
          onSelect={(value) => {
            if (value === QUIT_MENU_ITEM.value) {
              quit();
              return;
            }
            onSelect(value);
          }}
        />
      </Box>
      <Text color="gray">↑/↓ to move · Enter to select · {quitHint()}</Text>
    </Box>
  );
}
