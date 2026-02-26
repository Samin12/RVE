import { useHotkeys } from "react-hotkeys-hook";
import { ZOOM_CONSTRAINTS } from "../constants";

interface UseTimelineShortcutsProps {
  handlePlayPause: () => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  zoomScale: number;
  setZoomScale: (scale: number) => void;
  onSplitAtPlayhead: () => void;
  onDeleteItems?: (itemIds: string[]) => void;
  selectedItemIds: string[];
  onToggleSplitting: (enabled: boolean) => void;
  isSplittingEnabled: boolean;
}

/**
 * A custom hook that sets up keyboard shortcuts for timeline controls
 *
 * Keyboard shortcuts:
 * - Space: Play/Pause
 * - Cmd/Ctrl + Z: Undo
 * - Cmd/Ctrl + Shift + Z or Cmd/Ctrl + Y: Redo
 * - Cmd/Ctrl + Plus/=: Zoom in
 * - Cmd/Ctrl + Minus/-: Zoom out
 * - B: Toggle blade mode (click items to split)
 * - A: Exit blade mode (back to select mode)
 * - Escape: Exit blade mode
 * - Backspace/Delete: Delete selected items
 */
export const useTimelineShortcuts = ({
  handlePlayPause,
  undo,
  redo,
  canUndo,
  canRedo,
  zoomScale,
  setZoomScale,
  onSplitAtPlayhead,
  onDeleteItems,
  selectedItemIds,
  onToggleSplitting,
  isSplittingEnabled,
}: UseTimelineShortcutsProps) => {
  useHotkeys(
    "space",
    (e) => {
      // Don't trigger if user is typing in a form element
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable ||
        target.closest('[contenteditable="true"]')
      ) {
        return;
      }

      e.preventDefault();
      handlePlayPause();
    }
  );

  useHotkeys("meta+z, ctrl+z", (e) => {
    e.preventDefault();
    if (canUndo) undo();
  });

  useHotkeys("meta+shift+z, ctrl+shift+z, meta+y, ctrl+y", (e) => {
    e.preventDefault();
    if (canRedo) redo();
  });

  useHotkeys("meta+=, meta+plus, ctrl+=, ctrl+plus", (e) => {
    e.preventDefault();
    const newScale = Math.min(
      zoomScale + ZOOM_CONSTRAINTS.step,
      ZOOM_CONSTRAINTS.max
    );
    setZoomScale(newScale);
  });

  useHotkeys(
    "meta+-, meta+minus, ctrl+-, ctrl+minus",
    (e) => {
      e.preventDefault();
      const newScale = Math.max(
        zoomScale - ZOOM_CONSTRAINTS.step,
        ZOOM_CONSTRAINTS.min
      );
      setZoomScale(newScale);
    },
    {
      keydown: true,
      preventDefault: true,
    }
  );

  // B key: Toggle blade mode on (click items to split)
  useHotkeys("b", (e) => {
    const target = e.target as HTMLElement;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable ||
      target.closest('[contenteditable="true"]')
    ) {
      return;
    }
    e.preventDefault();
    onToggleSplitting(true);
  });

  // A key: Exit blade mode (back to select/move mode)
  useHotkeys("a", (e) => {
    const target = e.target as HTMLElement;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable ||
      target.closest('[contenteditable="true"]')
    ) {
      return;
    }
    e.preventDefault();
    onToggleSplitting(false);
  });

  // Escape: Exit blade mode
  useHotkeys("escape", (e) => {
    if (isSplittingEnabled) {
      e.preventDefault();
      onToggleSplitting(false);
    }
  });

  // Backspace/Delete: Delete selected items
  useHotkeys("backspace, delete", (e) => {
    const target = e.target as HTMLElement;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.isContentEditable ||
      target.closest('[contenteditable="true"]')
    ) {
      return;
    }
    e.preventDefault();
    if (selectedItemIds.length > 0 && onDeleteItems) {
      onDeleteItems(selectedItemIds);
    }
  });
};
