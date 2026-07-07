import React, { useState } from "react";
import { Box, Text, useInput } from "ink";

export interface SelectMenuItem {
  value: string;
  label: string;
  hint?: string;
}

interface Props {
  items: SelectMenuItem[];
  onSelect: (value: string) => void;
  /** Rendered below the list, e.g. extra key hints. */
  footer?: React.ReactNode;
}

/** A minimal keyboard-navigable list, styled like a familiar CLI menu. */
export function SelectMenu({ items, onSelect, footer }: Props) {
  const [cursor, setCursor] = useState(0);

  useInput((input, key) => {
    if (items.length === 0) return;
    if (key.upArrow || input === "k") {
      setCursor((c) => (c - 1 + items.length) % items.length);
    } else if (key.downArrow || input === "j") {
      setCursor((c) => (c + 1) % items.length);
    } else if (key.return) {
      onSelect(items[cursor].value);
    }
  });

  return (
    <Box flexDirection="column">
      {items.map((item, index) => {
        const active = index === cursor;
        return (
          <Box key={item.value}>
            <Text color={active ? "cyan" : undefined} bold={active}>
              {active ? "❯ " : "  "}
              {item.label}
            </Text>
            {item.hint ? (
              <Text color="gray"> {item.hint}</Text>
            ) : null}
          </Box>
        );
      })}
      {footer ? <Box marginTop={1}>{footer}</Box> : null}
    </Box>
  );
}
