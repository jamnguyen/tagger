import { useCallback, useEffect, useRef, useState } from "react";
import { Box, Text } from "ink";
import { SelectMenu } from "../../components/SelectMenu.js";
import { SONGS_FOLDER_PATH } from "../../config.js";
import { ensureFolderExists } from "../../lib/fileScanner.js";
import { QUIT_MENU_ITEM, useQuit } from "../../lib/quit.js";
import { SyncCoversJob, type ProgressEvent } from "../../lib/syncCoversJob.js";
import type { RunStatus, StatusCounts } from "../../types.js";
import type { FeatureProps } from "../registry.js";
import { IntroScreen } from "./IntroScreen.js";
import { ProcessingScreen } from "./ProcessingScreen.js";
import { SummaryScreen } from "./SummaryScreen.js";

type Step = "loading" | "intro" | "processing" | "summary" | "error";

export function SyncCoversFeature({ onExitToMenu }: FeatureProps) {
  const jobRef = useRef<SyncCoversJob | null>(null);
  const [step, setStep] = useState<Step>("loading");
  const [counts, setCounts] = useState<StatusCounts | null>(null);
  const [runStatus, setRunStatus] = useState<RunStatus>("in-progress");
  const [hasPriorRun, setHasPriorRun] = useState(false);
  const [currentFile, setCurrentFile] = useState<string | undefined>();
  const [paused, setPaused] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | undefined>();

  const prepare = useCallback(async () => {
    setStep("loading");
    try {
      await ensureFolderExists(SONGS_FOLDER_PATH);
      const job = jobRef.current ?? new SyncCoversJob(SONGS_FOLDER_PATH);
      jobRef.current = job;
      const result = await job.prepare();
      setCounts(result.counts);
      setHasPriorRun(result.hasPriorRun);
      setStep("intro");
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : String(err));
      setStep("error");
    }
  }, []);

  useEffect(() => {
    void prepare();
  }, [prepare]);

  const runJob = useCallback((forceOverride?: Set<string>) => {
    const job = jobRef.current;
    if (!job) return;

    setStep("processing");
    setPaused(false);
    setCurrentFile(undefined);
    setCounts(job.getCounts());

    const onProgress = (evt: ProgressEvent) => {
      setCounts(evt.counts);
      setCurrentFile(evt.currentRelativePath);
    };
    const onDone = () => {
      job.off("progress", onProgress);
      job.off("done", onDone);
      setCounts(job.getCounts());
      setRunStatus(job.getState().runStatus);
      setStep("summary");
    };

    job.on("progress", onProgress);
    job.on("done", onDone);
    void job.run(forceOverride);
  }, []);

  if (step === "loading") {
    return (
      <Box>
        <Text color="gray">Scanning folder…</Text>
      </Box>
    );
  }

  if (step === "error") {
    return <ErrorScreen message={errorMessage} onBack={onExitToMenu} />;
  }

  if (step === "intro" && counts) {
    return (
      <IntroScreen
        counts={counts}
        hasPriorRun={hasPriorRun}
        onExecute={() => runJob()}
        onRetryFailed={() => {
          jobRef.current?.markFailedForRetry();
          runJob();
        }}
        onOverrideExisting={() => {
          const forced = jobRef.current?.markExistingForOverride();
          runJob(forced);
        }}
        onRescan={() => void prepare()}
        onBack={onExitToMenu}
      />
    );
  }

  if (step === "processing" && counts) {
    const job = jobRef.current;
    return (
      <ProcessingScreen
        counts={counts}
        currentFile={currentFile}
        paused={paused}
        onTogglePause={() => {
          if (!job) return;
          if (paused) {
            job.resume();
            setPaused(false);
          } else {
            job.pause();
            setPaused(true);
          }
        }}
        onStop={() => job?.requestStop()}
      />
    );
  }

  if (step === "summary" && counts) {
    return (
      <SummaryScreen
        counts={counts}
        runStatus={runStatus}
        onRetryFailed={() => {
          jobRef.current?.markFailedForRetry();
          runJob();
        }}
        onOverrideExisting={() => {
          const forced = jobRef.current?.markExistingForOverride();
          runJob(forced);
        }}
        onResumeRemaining={() => runJob()}
        onBack={onExitToMenu}
      />
    );
  }

  return null;
}

function ErrorScreen({ message, onBack }: { message?: string; onBack: () => void }) {
  const quit = useQuit();

  return (
    <Box flexDirection="column">
      <Text color="red">Something went wrong: {message}</Text>
      <Box marginTop={1}>
        <SelectMenu
          items={[
            { value: "back", label: "Back to main menu" },
            QUIT_MENU_ITEM,
          ]}
          onSelect={(value) => {
            if (value === QUIT_MENU_ITEM.value) quit();
            else onBack();
          }}
        />
      </Box>
    </Box>
  );
}
