import React, { useState, useRef, useEffect } from "react";
import { CaptionWord } from "../../../types";

interface TranscriptWordProps {
  word: CaptionWord;
  isActive: boolean;
  isSelected: boolean;
  onClick: () => void;
  onDoubleClick: () => void;
  onEditComplete: (newText: string) => void;
  globalWordIndex: number;
}

export const TranscriptWord: React.FC<TranscriptWordProps> = ({
  word,
  isActive,
  isSelected,
  onClick,
  onDoubleClick,
  onEditComplete,
  globalWordIndex,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [editText, setEditText] = useState(word.word);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isEditing && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditing]);

  const handleDoubleClick = () => {
    setIsEditing(true);
    setEditText(word.word);
    onDoubleClick();
  };

  const handleEditConfirm = () => {
    setIsEditing(false);
    const trimmed = editText.trim();
    if (trimmed && trimmed !== word.word) {
      onEditComplete(trimmed);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      handleEditConfirm();
    } else if (e.key === "Escape") {
      setIsEditing(false);
      setEditText(word.word);
    }
  };

  if (isEditing) {
    return (
      <input
        ref={inputRef}
        type="text"
        value={editText}
        onChange={(e) => setEditText(e.target.value)}
        onBlur={handleEditConfirm}
        onKeyDown={handleKeyDown}
        className="inline-block bg-accent border border-primary/30 rounded px-1 py-0.5 text-sm font-extralight text-foreground outline-none min-w-[2ch]"
        style={{ width: `${Math.max(editText.length + 1, 3)}ch` }}
      />
    );
  }

  const lowConfidence = word.confidence < 0.8;

  return (
    <span
      data-word-index={globalWordIndex}
      onClick={onClick}
      onDoubleClick={handleDoubleClick}
      className={`
        inline cursor-pointer rounded-sm px-0.5 py-0.5 transition-colors duration-100
        text-sm font-extralight leading-relaxed
        ${isActive ? "bg-primary/25 text-primary" : ""}
        ${isSelected ? "bg-blue-500/20" : ""}
        ${!isActive && !isSelected ? "hover:bg-accent/50" : ""}
        ${lowConfidence ? "underline decoration-dotted decoration-muted-foreground/50 underline-offset-2" : ""}
      `}
      title={lowConfidence ? `Low confidence (${(word.confidence * 100).toFixed(0)}%)` : undefined}
    >
      {word.word}
    </span>
  );
};
