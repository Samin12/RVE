import React from 'react';
import { useVerticalResize } from '../../../../hooks/use-vertical-resize';
import { TIMELINE_CONSTANTS } from '../../../advanced-timeline/constants';
import { Overlay } from '../../../../types';

interface UseTimelineResizeOptions {
  overlays: Overlay[];
}

/**
 * Custom hook for managing timeline resize functionality
 * Calculates dynamic max height based on track count and manages resize state
 * Auto-expands timeline height when new tracks are added
 */
export const useTimelineResize = ({ overlays }: UseTimelineResizeOptions) => {
  /**
   * Calculate the number of tracks based on overlays
   * Tracks are determined by the row property of overlays
   */
  const trackCount = React.useMemo(() => {
    if (overlays.length === 0) return 1; // Minimum 1 track
    const maxRow = Math.max(...overlays.map(overlay => overlay.row || 0));
    return maxRow + 1; // Rows are 0-indexed
  }, [overlays]);

  // Track previous track count to detect when new tracks are added
  const prevTrackCountRef = React.useRef(trackCount);

  /**
   * Calculate dynamic max height based on track count
   * Formula: Timeline Header (40px) + (Track Count × Track Height) + Padding (67px)
   */
  const dynamicMaxHeight = React.useMemo(() => {
    return TIMELINE_CONSTANTS.MARKERS_HEIGHT + 
           (trackCount * TIMELINE_CONSTANTS.TRACK_HEIGHT) + 
           67; // Additional padding for comfortable viewing AND to account for scrollbar height
  }, [trackCount]);

  /**
   * Calculate initial height: use full available height on first load
   * Simple approach - take up most of the viewport, leaving room for header and video player
   */
  const calculateInitialHeight = React.useCallback(() => {
    if (typeof window === 'undefined') return 600; // SSR fallback
    
    // Use full available height: viewport height minus space for header (~60px) and video player (~200px minimum)
    const viewportHeight = window.innerHeight;
    const reservedSpace = 260; // Header + minimum video player space
    const fullHeight = viewportHeight - reservedSpace;
    
    return Math.max(300, fullHeight); // Never go below 300px
  }, []);

  /**
   * Vertical resize functionality for timeline with dynamic max height
   */
  const { bottomHeight, isResizing, handleMouseDown, setHeight } = useVerticalResize({
    initialHeight: calculateInitialHeight(),
    minHeight: 155,
    maxHeight: dynamicMaxHeight,
    storageKey: 'editor-timeline-height',
  });

  /**
   * Auto-expand timeline height when new tracks are added
   */
  React.useEffect(() => {
    const prevCount = prevTrackCountRef.current;
    
    if (trackCount > prevCount) {
      // Calculate how many new rows were added
      const newRows = trackCount - prevCount;
      const additionalHeight = newRows * TIMELINE_CONSTANTS.TRACK_HEIGHT;
      
      // Expand the timeline to show the new row(s)
      setHeight(bottomHeight + additionalHeight);
    }
    
    // Update the ref for next comparison
    prevTrackCountRef.current = trackCount;
  }, [trackCount, bottomHeight, setHeight]);

  return {
    bottomHeight,
    isResizing,
    handleMouseDown,
    trackCount,
    dynamicMaxHeight,
  };
};

