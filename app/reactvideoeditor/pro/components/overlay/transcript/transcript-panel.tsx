import React from "react";
import { useTranscript } from "../../../hooks/use-transcript";
import { useEditorContext } from "../../../contexts/editor-context";
import { CaptionOverlay, ClipOverlay, OverlayType } from "../../../types";
import { TranscriptSourcePicker } from "./transcript-source-picker";
import { TranscriptEditor } from "./transcript-editor";
import { Button } from "../../ui/button";
import { Film, Loader2 } from "lucide-react";

export const TranscriptPanel: React.FC = () => {
  const {
    videoClips,
    transcriptOverlays,
    selectedTranscript,
    isTranscribing,
    transcriptionError,
    transcribe,
    getTranscriptForClip,
  } = useTranscript();

  const {
    selectedOverlayId,
    setSelectedOverlayId,
    overlays,
  } = useEditorContext();

  // Check if a transcript overlay is currently selected
  const activeTranscript = React.useMemo(() => {
    if (selectedOverlayId === null) return null;
    const overlay = overlays.find((o) => o.id === selectedOverlayId);
    if (
      overlay?.type === OverlayType.CAPTION &&
      (overlay as CaptionOverlay).sourceOverlayId !== undefined
    ) {
      return overlay as CaptionOverlay;
    }
    return null;
  }, [selectedOverlayId, overlays]);

  // Check if a video clip is currently selected (for quick transcribe action)
  const selectedVideoClip = React.useMemo(() => {
    if (selectedOverlayId === null) return null;
    const overlay = overlays.find((o) => o.id === selectedOverlayId);
    if (overlay?.type === OverlayType.VIDEO) {
      return overlay as ClipOverlay;
    }
    return null;
  }, [selectedOverlayId, overlays]);

  const handleSelectTranscript = (transcriptId: number) => {
    setSelectedOverlayId(transcriptId);
  };

  if (activeTranscript) {
    return (
      <div
        className="flex flex-col h-full"
        style={{ height: "calc(100vh - 120px)" }}
      >
        <TranscriptEditor transcript={activeTranscript} />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 p-2 h-full">
      {/* Quick action when a video clip is selected on the timeline */}
      {selectedVideoClip && !isTranscribing && (
        <div className="rounded-md border border-primary/30 bg-primary/5 p-3">
          <div className="flex items-center gap-2 mb-2">
            <Film className="w-4 h-4 text-primary" />
            <p className="text-sm font-extralight text-foreground">
              Selected clip
            </p>
          </div>
          <p className="text-xs text-muted-foreground mb-3 truncate">
            {selectedVideoClip.content || `Clip ${selectedVideoClip.id}`}
          </p>
          {getTranscriptForClip(selectedVideoClip.id) ? (
            <Button
              size="sm"
              variant="outline"
              className="w-full text-xs font-extralight"
              onClick={() => {
                const existing = getTranscriptForClip(selectedVideoClip.id);
                if (existing) handleSelectTranscript(existing.id);
              }}
            >
              View existing transcript
            </Button>
          ) : (
            <Button
              size="sm"
              className="w-full text-xs font-extralight"
              onClick={() => transcribe(selectedVideoClip)}
            >
              Transcribe this clip
            </Button>
          )}
        </div>
      )}

      <TranscriptSourcePicker
        videoClips={videoClips}
        transcriptOverlays={transcriptOverlays}
        isTranscribing={isTranscribing}
        transcriptionError={transcriptionError}
        onTranscribe={transcribe}
        onSelectTranscript={handleSelectTranscript}
      />
    </div>
  );
};
