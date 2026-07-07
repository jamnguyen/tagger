import { Box, Text, useInput } from "ink";
import { ProgressBar } from "../../components/ProgressBar.js";
import { Spinner } from "../../components/Spinner.js";
import type { StatusCounts } from "../../types.js";

interface Props {
  counts: StatusCounts;
  currentFile?: string;
  paused: boolean;
  onTogglePause: () => void;
  onStop: () => void;
}

export function ProcessingScreen({
  counts,
  currentFile,
  paused,
  onTogglePause,
  onStop,
}: Props) {
  useInput((input) => {
    if (input === "p") onTogglePause();
    else if (input === "s" || input === "q") onStop();
  });

  const done =
    counts.success +
    counts.skippedHasCover +
    counts.notFound +
    counts.failed +
    counts.unsupported;

  return (
    <Box flexDirection="column">
      <Text bold color="cyan">
        Sync Song Covers — {paused ? "Paused" : "Processing"}
      </Text>

      <Box marginTop={1}>
        <ProgressBar ratio={counts.total === 0 ? 0 : done / counts.total} />
        <Text>
          {" "}
          ({done}/{counts.total})
        </Text>
      </Box>

      <Box marginTop={1}>
        {paused ? (
          <Text color="yellow">⏸ Paused</Text>
        ) : (
          <>
            <Spinner />
            <Text> {currentFile ?? "Starting…"}</Text>
          </>
        )}
      </Box>

      <Box marginTop={1} flexDirection="column">
        <Text color="green">✔ Done: {counts.success}</Text>
        <Text color="gray">⤳ Already had cover: {counts.skippedHasCover}</Text>
        <Text color="yellow">? Not found: {counts.notFound}</Text>
        <Text color="red">✘ Failed: {counts.failed}</Text>
        <Text color="gray">⊘ Unsupported: {counts.unsupported}</Text>
      </Box>

      <Box marginTop={1}>
        <Text color="gray">
          [p] {paused ? "resume" : "pause"} · [s] stop
        </Text>
      </Box>
    </Box>
  );
}
