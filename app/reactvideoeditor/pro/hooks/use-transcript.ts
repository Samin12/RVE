import { useState, useCallback, useMemo } from 'react';
import {
  Caption,
  CaptionWord,
  CaptionOverlay,
  ClipOverlay,
  OverlayType,
  OverlayMediaSegment,
} from '../types';
import { useEditorContext } from '../contexts/editor-context';
import { useTimelinePositioning } from './use-timeline-positioning';

export interface Pause {
  startMs: number;
  endMs: number;
  durationMs: number;
  afterCaptionIndex: number;
  afterWordIndex: number;
}

interface ActiveWord {
  captionIndex: number;
  wordIndex: number;
}

interface TranscriptionState {
  isTranscribing: boolean;
  transcriptionError: string | null;
}

export const useTranscript = () => {
  const [state, setState] = useState<TranscriptionState>({
    isTranscribing: false,
    transcriptionError: null,
  });

  const {
    overlays,
    setOverlays,
    selectedOverlayId,
    setSelectedOverlayId,
    currentFrame,
    seekTo,
    fps,
  } = useEditorContext();

  const { addAtPlayhead } = useTimelinePositioning();

  const effectiveFps = fps || 30;

  /**
   * Get all video clips from the timeline
   */
  const videoClips = useMemo(() => {
    return overlays.filter(
      (o): o is ClipOverlay => o.type === OverlayType.VIDEO
    );
  }, [overlays]);

  /**
   * Get all transcript overlays (caption overlays with sourceOverlayId)
   */
  const transcriptOverlays = useMemo(() => {
    return overlays.filter(
      (o): o is CaptionOverlay =>
        o.type === OverlayType.CAPTION && o.sourceOverlayId !== undefined
    );
  }, [overlays]);

  /**
   * Get the currently selected transcript overlay
   */
  const selectedTranscript = useMemo(() => {
    if (selectedOverlayId === null) return null;
    return transcriptOverlays.find((o) => o.id === selectedOverlayId) ?? null;
  }, [selectedOverlayId, transcriptOverlays]);

  /**
   * Find the source clip for a transcript overlay
   */
  const getSourceClip = useCallback(
    (captionOverlay: CaptionOverlay): ClipOverlay | undefined => {
      if (captionOverlay.sourceOverlayId === undefined) return undefined;
      return videoClips.find((c) => c.id === captionOverlay.sourceOverlayId);
    },
    [videoClips]
  );

  /**
   * Find existing transcript for a given clip
   */
  const getTranscriptForClip = useCallback(
    (clipId: number): CaptionOverlay | undefined => {
      return transcriptOverlays.find((t) => t.sourceOverlayId === clipId);
    },
    [transcriptOverlays]
  );

  /**
   * Transcribe a video clip using the Whisper API
   */
  const transcribe = useCallback(
    async (clipOverlay: ClipOverlay): Promise<CaptionOverlay | null> => {
      setState({ isTranscribing: true, transcriptionError: null });

      try {
        const response = await fetch('/api/ai/captions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            videoSrc: clipOverlay.src,
            language: 'en',
          }),
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.error || 'Transcription failed');
        }

        if (!data.captions || data.captions.length === 0) {
          throw new Error('No speech detected in the audio.');
        }

        const captions: Caption[] = data.captions;

        // Calculate duration in frames from the last caption's end time
        const lastCaption = captions[captions.length - 1];
        const totalDurationMs = lastCaption.endMs;
        const durationInFrames = Math.ceil((totalDurationMs / 1000) * effectiveFps);

        // Position at the same start as the source clip
        const from = clipOverlay.from;

        // Find an available row (place below the source clip)
        const { row } = addAtPlayhead(from, overlays, 'top');

        // Generate unique ID
        const newId =
          overlays.length > 0
            ? Math.max(...overlays.map((o) => o.id)) + 1
            : 0;

        const newTranscript: CaptionOverlay = {
          id: newId,
          type: OverlayType.CAPTION,
          from,
          durationInFrames,
          captions,
          left: 230,
          top: 414,
          width: 833,
          height: 269,
          rotation: 0,
          isDragging: false,
          row,
          sourceOverlayId: clipOverlay.id,
        };

        const finalOverlays = [...overlays, newTranscript];
        setOverlays(finalOverlays);
        setSelectedOverlayId(newId);

        setState({ isTranscribing: false, transcriptionError: null });
        return newTranscript;
      } catch (error: any) {
        const msg = error?.message || 'Transcription failed';
        setState({ isTranscribing: false, transcriptionError: msg });
        return null;
      }
    },
    [overlays, setOverlays, setSelectedOverlayId, addAtPlayhead, effectiveFps]
  );

  /**
   * Transcribe a specific time range of a video clip.
   * startTimeSec/endTimeSec are in seconds relative to the source media start (not the timeline).
   * The resulting CaptionOverlay is positioned on the timeline at the clip's from + startTimeSec offset.
   */
  const transcribeSelection = useCallback(
    async (
      clipOverlay: ClipOverlay,
      startTimeSec: number,
      endTimeSec: number
    ): Promise<CaptionOverlay | null> => {
      setState({ isTranscribing: true, transcriptionError: null });

      try {
        const response = await fetch('/api/ai/captions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            videoSrc: clipOverlay.src,
            language: 'en',
            startTimeSec,
            endTimeSec,
          }),
        });

        const data = await response.json();

        if (!response.ok || !data.success) {
          throw new Error(data.error || 'Transcription failed');
        }

        if (!data.captions || data.captions.length === 0) {
          throw new Error('No speech detected in the selected range.');
        }

        const captions: Caption[] = data.captions;

        const lastCaption = captions[captions.length - 1];
        const totalDurationMs = lastCaption.endMs;
        const durationInFrames = Math.ceil((totalDurationMs / 1000) * effectiveFps);

        // Position at the clip's start + the selection offset
        const from = clipOverlay.from + Math.round(startTimeSec * effectiveFps);

        const { row } = addAtPlayhead(from, overlays, 'top');

        const newId =
          overlays.length > 0
            ? Math.max(...overlays.map((o) => o.id)) + 1
            : 0;

        const newTranscript: CaptionOverlay = {
          id: newId,
          type: OverlayType.CAPTION,
          from,
          durationInFrames,
          captions,
          left: 230,
          top: 414,
          width: 833,
          height: 269,
          rotation: 0,
          isDragging: false,
          row,
          sourceOverlayId: clipOverlay.id,
        };

        const finalOverlays = [...overlays, newTranscript];
        setOverlays(finalOverlays);
        setSelectedOverlayId(newId);

        setState({ isTranscribing: false, transcriptionError: null });
        return newTranscript;
      } catch (error: any) {
        const msg = error?.message || 'Transcription failed';
        setState({ isTranscribing: false, transcriptionError: msg });
        return null;
      }
    },
    [overlays, setOverlays, setSelectedOverlayId, addAtPlayhead, effectiveFps]
  );

  /**
   * Transcribe the currently selected video clip for the range it occupies on the timeline.
   * If the playhead is inside the clip, uses clip start → playhead as the range.
   * Otherwise transcribes the full clip.
   */
  const transcribeSelectedClip = useCallback(async (): Promise<CaptionOverlay | null> => {
    if (selectedOverlayId === null) return null;
    const overlay = overlays.find((o) => o.id === selectedOverlayId);
    if (!overlay || overlay.type !== OverlayType.VIDEO) return null;

    const clip = overlay as ClipOverlay;
    // Full clip transcription
    return transcribe(clip);
  }, [selectedOverlayId, overlays, transcribe]);

  /**
   * Seek the video to a specific word's position
   */
  const seekToWord = useCallback(
    (word: CaptionWord, captionOverlay: CaptionOverlay) => {
      const overlayStartMs = (captionOverlay.from / effectiveFps) * 1000;
      const absoluteMs = overlayStartMs + word.startMs;
      const targetFrame = Math.round((absoluteMs / 1000) * effectiveFps);
      seekTo(targetFrame);
    },
    [seekTo, effectiveFps]
  );

  /**
   * Find the currently active word based on the current frame
   * Uses linear scan (captions are typically small enough)
   */
  const getCurrentWord = useCallback(
    (captionOverlay: CaptionOverlay): ActiveWord | null => {
      const overlayStartMs = (captionOverlay.from / effectiveFps) * 1000;
      const currentMs = (currentFrame / effectiveFps) * 1000;
      const relativeMs = currentMs - overlayStartMs;

      if (relativeMs < 0) return null;

      for (let ci = 0; ci < captionOverlay.captions.length; ci++) {
        const caption = captionOverlay.captions[ci];
        for (let wi = 0; wi < caption.words.length; wi++) {
          const word = caption.words[wi];
          if (relativeMs >= word.startMs && relativeMs < word.endMs) {
            return { captionIndex: ci, wordIndex: wi };
          }
        }
      }
      return null;
    },
    [currentFrame, effectiveFps]
  );

  /**
   * Detect pauses (silences) between words
   */
  const detectPauses = useCallback(
    (captions: Caption[], minGapMs: number = 300): Pause[] => {
      const pauses: Pause[] = [];

      // Collect all words with their caption/word indices
      const allWords: Array<{
        startMs: number;
        endMs: number;
        captionIndex: number;
        wordIndex: number;
      }> = [];

      for (let ci = 0; ci < captions.length; ci++) {
        for (let wi = 0; wi < captions[ci].words.length; wi++) {
          const word = captions[ci].words[wi];
          allWords.push({
            startMs: word.startMs,
            endMs: word.endMs,
            captionIndex: ci,
            wordIndex: wi,
          });
        }
      }

      allWords.sort((a, b) => a.startMs - b.startMs);

      for (let i = 0; i < allWords.length - 1; i++) {
        const gap = allWords[i + 1].startMs - allWords[i].endMs;
        if (gap >= minGapMs) {
          pauses.push({
            startMs: allWords[i].endMs,
            endMs: allWords[i + 1].startMs,
            durationMs: gap,
            afterCaptionIndex: allWords[i].captionIndex,
            afterWordIndex: allWords[i].wordIndex,
          });
        }
      }

      return pauses;
    },
    []
  );

  /**
   * Edit a word's text without changing timing
   */
  const editWordText = useCallback(
    (
      captionOverlayId: number,
      captionIndex: number,
      wordIndex: number,
      newText: string
    ) => {
      const updated = overlays.map((o) => {
        if (o.id !== captionOverlayId || o.type !== OverlayType.CAPTION)
          return o;
        const overlay = o as CaptionOverlay;
        const newCaptions = [...overlay.captions];
        const newWords = [...newCaptions[captionIndex].words];
        newWords[wordIndex] = { ...newWords[wordIndex], word: newText };
        newCaptions[captionIndex] = {
          ...newCaptions[captionIndex],
          words: newWords,
          text: newWords.map((w) => w.word).join(' '),
        };
        return { ...overlay, captions: newCaptions };
      });
      setOverlays(updated);
    },
    [overlays, setOverlays]
  );

  /**
   * Delete words from the transcript and update the source clip's segments
   */
  const deleteWords = useCallback(
    (
      captionOverlayId: number,
      wordRanges: Array<{ captionIndex: number; wordIndex: number }>
    ) => {
      if (wordRanges.length === 0) return;

      const captionOverlay = overlays.find(
        (o) => o.id === captionOverlayId && o.type === OverlayType.CAPTION
      ) as CaptionOverlay | undefined;
      if (!captionOverlay) return;

      // Build a set of words to delete
      const deleteSet = new Set(
        wordRanges.map((r) => `${r.captionIndex}-${r.wordIndex}`)
      );

      // Find the time range of deleted words
      let deleteStartMs = Infinity;
      let deleteEndMs = -Infinity;
      for (const { captionIndex, wordIndex } of wordRanges) {
        const word = captionOverlay.captions[captionIndex]?.words[wordIndex];
        if (word) {
          deleteStartMs = Math.min(deleteStartMs, word.startMs);
          deleteEndMs = Math.max(deleteEndMs, word.endMs);
        }
      }

      // Remove words and rebuild captions
      const newCaptions: Caption[] = [];
      for (let ci = 0; ci < captionOverlay.captions.length; ci++) {
        const caption = captionOverlay.captions[ci];
        const remainingWords = caption.words.filter(
          (_, wi) => !deleteSet.has(`${ci}-${wi}`)
        );
        if (remainingWords.length > 0) {
          newCaptions.push({
            ...caption,
            text: remainingWords.map((w) => w.word).join(' '),
            startMs: remainingWords[0].startMs,
            endMs: remainingWords[remainingWords.length - 1].endMs,
            words: remainingWords,
          });
        }
      }

      // Update caption overlay
      const updatedCaptionOverlay: CaptionOverlay = {
        ...captionOverlay,
        captions: newCaptions,
        durationInFrames:
          newCaptions.length > 0
            ? Math.ceil(
                (newCaptions[newCaptions.length - 1].endMs / 1000) *
                  effectiveFps
              )
            : 1,
      };

      // Update the source clip's segments to exclude the deleted time range
      let updatedOverlays = overlays.map((o) => {
        if (o.id === captionOverlayId) return updatedCaptionOverlay;
        return o;
      });

      if (
        captionOverlay.sourceOverlayId !== undefined &&
        deleteStartMs < deleteEndMs
      ) {
        const sourceClip = overlays.find(
          (o) => o.id === captionOverlay.sourceOverlayId
        ) as ClipOverlay | undefined;

        if (sourceClip) {
          const deleteStartFrame = Math.round(
            (deleteStartMs / 1000) * effectiveFps
          );
          const deleteEndFrame = Math.round(
            (deleteEndMs / 1000) * effectiveFps
          );

          // Get existing segments or create initial full-range segment
          let segments: OverlayMediaSegment[] = sourceClip.segments
            ? [...sourceClip.segments]
            : [
                {
                  startFrame: 0,
                  endFrame: sourceClip.durationInFrames,
                },
              ];

          // Remove the deleted time range from segments
          const newSegments: OverlayMediaSegment[] = [];
          for (const seg of segments) {
            if (
              seg.endFrame <= deleteStartFrame ||
              seg.startFrame >= deleteEndFrame
            ) {
              // Entirely outside delete range
              newSegments.push(seg);
            } else if (
              seg.startFrame < deleteStartFrame &&
              seg.endFrame > deleteEndFrame
            ) {
              // Split into two
              newSegments.push({
                startFrame: seg.startFrame,
                endFrame: deleteStartFrame,
                speed: seg.speed,
              });
              newSegments.push({
                startFrame: deleteEndFrame,
                endFrame: seg.endFrame,
                speed: seg.speed,
              });
            } else if (seg.startFrame < deleteStartFrame) {
              // Truncate end
              newSegments.push({
                startFrame: seg.startFrame,
                endFrame: deleteStartFrame,
                speed: seg.speed,
              });
            } else if (seg.endFrame > deleteEndFrame) {
              // Truncate start
              newSegments.push({
                startFrame: deleteEndFrame,
                endFrame: seg.endFrame,
                speed: seg.speed,
              });
            }
            // Else: entirely within delete range, remove
          }

          // Calculate new duration from remaining segments
          const totalRemainingFrames = newSegments.reduce(
            (sum, seg) =>
              sum +
              Math.max(
                1,
                Math.round(
                  (seg.endFrame - seg.startFrame) / (seg.speed ?? 1)
                )
              ),
            0
          );

          const updatedClip: ClipOverlay = {
            ...sourceClip,
            segments: newSegments,
            durationInFrames: Math.max(1, totalRemainingFrames),
          };

          updatedOverlays = updatedOverlays.map((o) =>
            o.id === sourceClip.id ? updatedClip : o
          );
        }
      }

      setOverlays(updatedOverlays);
    },
    [overlays, setOverlays, effectiveFps]
  );

  return {
    // State
    ...state,

    // Data
    videoClips,
    transcriptOverlays,
    selectedTranscript,

    // Actions
    transcribe,
    transcribeSelection,
    transcribeSelectedClip,
    seekToWord,
    getCurrentWord,
    detectPauses,
    editWordText,
    deleteWords,
    getSourceClip,
    getTranscriptForClip,
  };
};
