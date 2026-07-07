import { Box, Text } from "ink";

interface Props {
  ratio: number;
  width?: number;
}

export function ProgressBar({ ratio, width = 30 }: Props) {
  const clamped = Math.max(0, Math.min(1, ratio));
  const filled = Math.round(clamped * width);
  const empty = width - filled;

  return (
    <Box>
      <Text color="green">{"█".repeat(filled)}</Text>
      <Text color="gray">{"░".repeat(empty)}</Text>
      <Text> {Math.round(clamped * 100)}%</Text>
    </Box>
  );
}
