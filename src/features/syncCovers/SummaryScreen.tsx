import { Box, Text } from "ink";
import { SelectMenu, type SelectMenuItem } from "../../components/SelectMenu.js";
import { QUIT_MENU_ITEM, useQuit } from "../../lib/quit.js";
import type { RunStatus, StatusCounts } from "../../types.js";

interface Props {
  counts: StatusCounts;
  runStatus: RunStatus;
  onRetryFailed: () => void;
  onOverrideExisting: () => void;
  onResumeRemaining: () => void;
  onBack: () => void;
}

export function SummaryScreen({
  counts,
  runStatus,
  onRetryFailed,
  onOverrideExisting,
  onResumeRemaining,
  onBack,
}: Props) {
  const quit = useQuit();
  const retryableCount = counts.notFound + counts.failed;

  const items: SelectMenuItem[] = [];
  if (runStatus === "stopped" && counts.pending > 0) {
    items.push({
      value: "resume",
      label: `Resume remaining (${counts.pending})`,
    });
  }
  if (retryableCount > 0) {
    items.push({
      value: "retry",
      label: `Retry failed / not-found (${retryableCount})`,
    });
  }
  if (counts.skippedHasCover > 0) {
    items.push({
      value: "override",
      label: `Override existing covers (${counts.skippedHasCover})`,
    });
  }
  items.push({ value: "back", label: "Back to main menu" });
  items.push(QUIT_MENU_ITEM);

  return (
    <Box flexDirection="column">
      <Text bold color="cyan">
        Sync Song Covers — {runStatus === "stopped" ? "Stopped" : "Summary"}
      </Text>

      <Box marginTop={1} flexDirection="column">
        <Text color="green">✔ Covers set: {counts.success}</Text>
        <Text color="gray">⤳ Already had cover (skipped): {counts.skippedHasCover}</Text>
        <Text color="yellow">? No confident match found: {counts.notFound}</Text>
        <Text color="red">✘ Failed (error): {counts.failed}</Text>
        <Text color="gray">⊘ Unsupported (e.g. DRM): {counts.unsupported}</Text>
        {counts.pending > 0 && <Text>… Not yet processed: {counts.pending}</Text>}
      </Box>

      <Box marginTop={1}>
        <SelectMenu
          items={items}
          onSelect={(value) => {
            if (value === "resume") onResumeRemaining();
            else if (value === "retry") onRetryFailed();
            else if (value === "override") onOverrideExisting();
            else if (value === QUIT_MENU_ITEM.value) quit();
            else onBack();
          }}
        />
      </Box>
    </Box>
  );
}
