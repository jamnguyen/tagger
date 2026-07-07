import { Box, Text, useInput } from "ink";
import { SelectMenu } from "../../components/SelectMenu.js";
import { IS_RELEASE_BUILD, SONGS_FOLDER_NAME, SONGS_FOLDER_PATH } from "../../config.js";
import { QUIT_MENU_ITEM, quitHint, useQuit } from "../../lib/quit.js";
import type { StatusCounts } from "../../types.js";

interface Props {
  counts: StatusCounts;
  hasPriorRun: boolean;
  onExecute: () => void;
  onRetryFailed: () => void;
  onOverrideExisting: () => void;
  onRescan: () => void;
  onBack: () => void;
}

export function IntroScreen({
  counts,
  hasPriorRun,
  onExecute,
  onRetryFailed,
  onOverrideExisting,
  onRescan,
  onBack,
}: Props) {
  const quit = useQuit();

  useInput((_input, key) => {
    if (key.escape) onBack();
  });

  const isFreshRun = counts.total - counts.pending === 0;
  const retryableCount = counts.notFound + counts.failed;
  const nothingLeftToDo =
    counts.total > 0 &&
    counts.pending === 0 &&
    retryableCount === 0 &&
    counts.skippedHasCover === 0;

  const items = [];
  if (counts.pending > 0) {
    items.push({
      value: "execute",
      label: isFreshRun
        ? `Execute — sync ${counts.total} song${counts.total === 1 ? "" : "s"}`
        : `Continue — ${counts.pending} song${counts.pending === 1 ? "" : "s"} remaining`,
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
  items.push({ value: "rescan", label: "Rescan folder" });
  items.push({ value: "back", label: "Back to menu" });
  items.push(QUIT_MENU_ITEM);

  return (
    <Box flexDirection="column">
      <Text bold color="cyan">
        Sync Song Covers
      </Text>
      <Box marginTop={1} flexDirection="column">
        {IS_RELEASE_BUILD ? (
          <Text>
            1. Copy <Text color="yellow">Tagger.command</Text> into the folder of
            songs you want to tag — the app scans that folder (and subfolders):
          </Text>
        ) : (
          <Text>
            1. Put your song files into the <Text color="yellow">{SONGS_FOLDER_NAME}</Text>{" "}
            folder, located right next to this app:
          </Text>
        )}
        <Box marginLeft={2}>
          <Text color="gray">{SONGS_FOLDER_PATH}</Text>
        </Box>
        <Text>
          2. Subfolders are fine — the whole folder is scanned recursively.
        </Text>
        <Text>
          3. Select <Text color="yellow">Execute</Text> below. Each song&apos;s
          artist/album/title tags are used to look up official artwork; songs
          that already have a cover are skipped (you can choose to override
          them afterwards).
        </Text>
      </Box>

      <Box marginTop={1} flexDirection="column">
        <Text bold>Folder status:</Text>
        {counts.total === 0 ? (
          <Text color="gray">
            No supported audio files found yet. Add files, then choose &quot;Rescan
            folder&quot;.
          </Text>
        ) : (
          <Box flexDirection="column">
            <Text>
              Found <Text bold>{counts.total}</Text> file
              {counts.total === 1 ? "" : "s"}
              {hasPriorRun && !isFreshRun ? " (resuming a previous run):" : ":"}
            </Text>
            {!isFreshRun && (
              <Box marginLeft={2} flexDirection="column">
                <Text color="green">✔ Done: {counts.success}</Text>
                <Text color="gray">⤳ Already had cover: {counts.skippedHasCover}</Text>
                <Text color="yellow">? Not found: {counts.notFound}</Text>
                <Text color="red">✘ Failed: {counts.failed}</Text>
                <Text color="gray">⊘ Unsupported: {counts.unsupported}</Text>
                <Text>… Pending: {counts.pending}</Text>
              </Box>
            )}
            {nothingLeftToDo && (
              <Text color="green">All songs are already synced. 🎉</Text>
            )}
          </Box>
        )}
      </Box>

      <Box marginTop={1}>
        <SelectMenu
          items={items}
          onSelect={(value) => {
            if (value === "execute") onExecute();
            else if (value === "retry") onRetryFailed();
            else if (value === "override") onOverrideExisting();
            else if (value === "rescan") onRescan();
            else if (value === QUIT_MENU_ITEM.value) quit();
            else onBack();
          }}
        />
      </Box>
      <Box marginTop={1}>
        <Text color="gray">↑/↓ to move · Enter to select · Esc to go back · {quitHint()}</Text>
      </Box>
    </Box>
  );
}
