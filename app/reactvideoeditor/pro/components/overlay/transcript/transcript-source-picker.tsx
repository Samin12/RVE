import React from "react";
import { ClipOverlay, CaptionOverlay } from "../../../types";
import { Button } from "../../ui/button";
import { Film, Loader2, Check, FileText } from "lucide-react";

interface TranscriptSourcePickerProps {
  videoClips: ClipOverlay[];
  transcriptOverlays: CaptionOverlay[];
  isTranscribing: boolean;
  transcriptionError: string | null;
  onTranscribe: (clip: ClipOverlay) => void;
  onSelectTranscript: (transcriptId: number) => void;
}

export const TranscriptSourcePicker: React.FC<TranscriptSourcePickerProps> = ({
  videoClips,
  transcriptOverlays,
  isTranscribing,
  transcriptionError,
  onTranscribe,
  onSelectTranscript,
}) => {
  const getClipDuration = (clip: ClipOverlay): string => {
    const seconds = clip.durationInFrames / 30;
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return mins > 0 ? `${mins}:${secs.toString().padStart(2, "0")}` : `${secs}s`;
  };

  const getClipName = (clip: ClipOverlay): string => {
    if (clip.content) return clip.content;
    try {
      const url = new URL(clip.src);
      const filename = url.pathname.split("/").pop() || "Video";
      return filename.replace(/\.[^/.]+$/, "");
    } catch {
      return `Clip ${clip.id}`;
    }
  };

  const getExistingTranscript = (clipId: number): CaptionOverlay | undefined => {
    return transcriptOverlays.find((t) => t.sourceOverlayId === clipId);
  };

  if (videoClips.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-12 px-4 text-center">
        <Film className="w-8 h-8 text-muted-foreground/50" />
        <div className="space-y-1">
          <p className="text-sm font-extralight text-foreground">
            No video clips found
          </p>
          <p className="text-xs text-muted-foreground">
            Add a video clip to the timeline first, then come back to transcribe
            it.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground font-extralight px-1">
        Select a video clip to transcribe using AI speech recognition.
      </p>

      {transcriptionError && (
        <div className="rounded-md border border-destructive/50 bg-destructive/5 p-2.5">
          <p className="text-xs text-destructive font-extralight">
            {transcriptionError}
          </p>
        </div>
      )}

      <div className="space-y-2">
        {videoClips.map((clip) => {
          const existing = getExistingTranscript(clip.id);
          return (
            <div
              key={clip.id}
              className="flex items-center gap-3 p-2.5 rounded-md border border-border bg-muted/20 hover:bg-muted/40 transition-colors"
            >
              <div className="flex-shrink-0 w-10 h-10 rounded bg-muted flex items-center justify-center">
                <Film className="w-4 h-4 text-muted-foreground" />
              </div>

              <div className="flex-1 min-w-0">
                <p className="text-sm font-extralight text-foreground truncate">
                  {getClipName(clip)}
                </p>
                <p className="text-[11px] text-muted-foreground">
                  {getClipDuration(clip)}
                </p>
              </div>

              {existing ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-7 text-xs font-extralight"
                    onClick={() => onSelectTranscript(existing.id)}
                  >
                    <FileText className="w-3 h-3 mr-1" />
                    View
                  </Button>
                  <Check className="w-3.5 h-3.5 text-green-500" />
                </div>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs font-extralight"
                  disabled={isTranscribing}
                  onClick={() => onTranscribe(clip)}
                >
                  {isTranscribing ? (
                    <>
                      <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                      Transcribing...
                    </>
                  ) : (
                    "Transcribe"
                  )}
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
