import React, { useCallback, useEffect, useRef, useState, useMemo } from "react";
import { CaptionOverlay } from "../../../types";
import { useTranscript, Pause } from "../../../hooks/use-transcript";
import { TranscriptWord } from "./transcript-word";
import { PauseIndicator } from "./pause-indicator";

interface TranscriptEditorProps {
  transcript: CaptionOverlay;
}

interface SelectionRange {
  startGlobal: number;
  endGlobal: number;
}

/**
 * Builds a flat list of words with their caption/word indices and global index.
 */
function buildWordMap(transcript: CaptionOverlay) {
  const words: Array<{
    captionIndex: number;
    wordIndex: number;
    globalIndex: number;
    word: typeof transcript.captions[0]["words"][0];
  }> = [];
  let globalIndex = 0;
  for (let ci = 0; ci < transcript.captions.length; ci++) {
    for (let wi = 0; wi < transcript.captions[ci].words.length; wi++) {
      words.push({
        captionIndex: ci,
        wordIndex: wi,
        globalIndex,
        word: transcript.captions[ci].words[wi],
      });
      globalIndex++;
    }
  }
  return words;
}

export const TranscriptEditor: React.FC<TranscriptEditorProps> = ({
  transcript,
}) => {
  const {
    seekToWord,
    getCurrentWord,
    detectPauses,
    editWordText,
    deleteWords,
  } = useTranscript();

  const containerRef = useRef<HTMLDivElement>(null);
  const activeWordRef = useRef<HTMLSpanElement | null>(null);
  const lastScrolledGlobal = useRef<number>(-1);

  const [selection, setSelection] = useState<SelectionRange | null>(null);
  const [isSelecting, setIsSelecting] = useState(false);

  const wordMap = useMemo(() => buildWordMap(transcript), [transcript]);

  const activeWord = getCurrentWord(transcript);

  // Find the active global index for highlighting
  const activeGlobalIndex = useMemo(() => {
    if (!activeWord) return -1;
    const found = wordMap.find(
      (w) =>
        w.captionIndex === activeWord.captionIndex &&
        w.wordIndex === activeWord.wordIndex
    );
    return found?.globalIndex ?? -1;
  }, [activeWord, wordMap]);

  // Detect pauses
  const pauses = useMemo(
    () => detectPauses(transcript.captions, 300),
    [transcript.captions, detectPauses]
  );

  // Build a pause lookup: key is "captionIndex-wordIndex" after which a pause occurs
  const pauseMap = useMemo(() => {
    const map = new Map<string, Pause>();
    for (const p of pauses) {
      map.set(`${p.afterCaptionIndex}-${p.afterWordIndex}`, p);
    }
    return map;
  }, [pauses]);

  // Auto-scroll to active word
  useEffect(() => {
    if (activeGlobalIndex < 0 || activeGlobalIndex === lastScrolledGlobal.current) return;
    if (!containerRef.current) return;

    const activeEl = containerRef.current.querySelector(
      `[data-word-index="${activeGlobalIndex}"]`
    ) as HTMLElement | null;
    if (!activeEl) return;

    const container = containerRef.current;
    const containerHeight = container.clientHeight;
    const elementTop = activeEl.offsetTop;
    const elementHeight = activeEl.clientHeight;
    const scrollTo = elementTop - containerHeight / 2 + elementHeight / 2;

    container.scrollTo({ top: scrollTo, behavior: "smooth" });
    lastScrolledGlobal.current = activeGlobalIndex;
  }, [activeGlobalIndex]);

  // Handle word click
  const handleWordClick = useCallback(
    (globalIndex: number) => {
      const entry = wordMap[globalIndex];
      if (!entry) return;
      seekToWord(entry.word, transcript);
      setSelection(null);
    },
    [wordMap, seekToWord, transcript]
  );

  // Selection via mouse
  const handleMouseDown = useCallback(
    (globalIndex: number) => {
      setIsSelecting(true);
      setSelection({ startGlobal: globalIndex, endGlobal: globalIndex });
    },
    []
  );

  const handleMouseEnter = useCallback(
    (globalIndex: number) => {
      if (!isSelecting || !selection) return;
      setSelection((prev) =>
        prev ? { ...prev, endGlobal: globalIndex } : null
      );
    },
    [isSelecting, selection]
  );

  useEffect(() => {
    const handleMouseUp = () => setIsSelecting(false);
    window.addEventListener("mouseup", handleMouseUp);
    return () => window.removeEventListener("mouseup", handleMouseUp);
  }, []);

  // Check if a global index is within the selection
  const isInSelection = useCallback(
    (globalIndex: number): boolean => {
      if (!selection) return false;
      const start = Math.min(selection.startGlobal, selection.endGlobal);
      const end = Math.max(selection.startGlobal, selection.endGlobal);
      return globalIndex >= start && globalIndex <= end;
    },
    [selection]
  );

  // Handle delete key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Delete" || e.key === "Backspace") {
        if (!selection) return;

        // Don't interfere with input elements
        const target = e.target as HTMLElement;
        if (
          target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable
        )
          return;

        e.preventDefault();

        const start = Math.min(selection.startGlobal, selection.endGlobal);
        const end = Math.max(selection.startGlobal, selection.endGlobal);

        const ranges = wordMap
          .filter((w) => w.globalIndex >= start && w.globalIndex <= end)
          .map((w) => ({
            captionIndex: w.captionIndex,
            wordIndex: w.wordIndex,
          }));

        if (ranges.length > 0) {
          deleteWords(transcript.id, ranges);
          setSelection(null);
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selection, wordMap, deleteWords, transcript.id]);

  // Handle word edit
  const handleEditComplete = useCallback(
    (globalIndex: number, newText: string) => {
      const entry = wordMap[globalIndex];
      if (!entry) return;
      editWordText(
        transcript.id,
        entry.captionIndex,
        entry.wordIndex,
        newText
      );
    },
    [wordMap, editWordText, transcript.id]
  );

  // Handle pause click - seek to the pause position
  const handlePauseClick = useCallback(
    (pause: Pause) => {
      seekToWord(
        { word: "", startMs: pause.startMs, endMs: pause.endMs, confidence: 1 },
        transcript
      );
    },
    [seekToWord, transcript]
  );

  // Render words grouped by captions (paragraphs)
  const renderCaptions = () => {
    const elements: React.ReactNode[] = [];

    for (let ci = 0; ci < transcript.captions.length; ci++) {
      const caption = transcript.captions[ci];
      const captionWords: React.ReactNode[] = [];

      for (let wi = 0; wi < caption.words.length; wi++) {
        const word = caption.words[wi];
        const entry = wordMap.find(
          (w) => w.captionIndex === ci && w.wordIndex === wi
        );
        if (!entry) continue;

        captionWords.push(
          <span
            key={`w-${entry.globalIndex}`}
            onMouseDown={(e) => {
              if (e.detail === 1) handleMouseDown(entry.globalIndex);
            }}
            onMouseEnter={() => handleMouseEnter(entry.globalIndex)}
          >
            <TranscriptWord
              word={word}
              isActive={entry.globalIndex === activeGlobalIndex}
              isSelected={isInSelection(entry.globalIndex)}
              onClick={() => handleWordClick(entry.globalIndex)}
              onDoubleClick={() => {}}
              onEditComplete={(newText) =>
                handleEditComplete(entry.globalIndex, newText)
              }
              globalWordIndex={entry.globalIndex}
            />
          </span>
        );

        // Add space between words
        if (wi < caption.words.length - 1) {
          captionWords.push(
            <span key={`sp-${entry.globalIndex}`}> </span>
          );
        }

        // Check for pause after this word
        const pauseKey = `${ci}-${wi}`;
        const pause = pauseMap.get(pauseKey);
        if (pause) {
          captionWords.push(
            <PauseIndicator
              key={`pause-${pauseKey}`}
              pause={pause}
              onClick={() => handlePauseClick(pause)}
            />
          );
        }
      }

      elements.push(
        <p
          key={`caption-${ci}`}
          className="mb-2 leading-relaxed select-none"
        >
          {captionWords}
        </p>
      );
    }

    return elements;
  };

  if (transcript.captions.length === 0) {
    return (
      <div className="flex items-center justify-center py-12">
        <p className="text-sm text-muted-foreground font-extralight">
          No transcript content available.
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header with stats */}
      <div className="flex items-center justify-between px-1 pb-2 border-b border-border mb-2">
        <span className="text-[11px] text-muted-foreground font-extralight">
          {wordMap.length} words &middot; {transcript.captions.length} segments
          {pauses.length > 0 && ` · ${pauses.length} pauses`}
        </span>
        {selection && (
          <span className="text-[11px] text-primary font-extralight">
            {Math.abs(selection.endGlobal - selection.startGlobal) + 1} selected
            &middot; Press Delete to cut
          </span>
        )}
      </div>

      {/* Scrollable transcript */}
      <div
        ref={containerRef}
        className="flex-1 overflow-y-auto px-1 pb-8"
        style={{
          scrollbarWidth: "none",
          msOverflowStyle: "none",
        }}
      >
        {renderCaptions()}
      </div>
    </div>
  );
};
