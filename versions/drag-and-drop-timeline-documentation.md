# Timeline Drag-and-Drop System Documentation

## Overview

This document provides a comprehensive guide to understanding how the drag-and-drop system works from the Media Overlay Panel to the Advanced Timeline in the React Video Editor. The system enables users to drag media assets (videos, images, audio) from the sidebar panels directly onto the timeline to add them to their video project.

---

## Architecture Overview

The drag-and-drop system consists of several key components working together:

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              DRAG SOURCE                                     │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │  MediaOverlayPanel → MediaGrid                                         │ │
│  │  - Sets drag data via dataTransfer                                     │ │
│  │  - Sets global drag state (type, data)                                 │ │
│  │  - Creates custom drag preview image                                   │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
                                     │
                                     │ HTML5 Drag Events
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                              DROP TARGET                                     │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │  TimelineContent                                                       │ │
│  │  - Handles dragOver, dragLeave, drop events                           │ │
│  │  - Uses useNewItemDrag hook for ghost positioning                     │ │
│  │  - Validates drop positions for overlap detection                     │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                                     │                                        │
│                                     ▼                                        │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │  TimelineGhostElement                                                  │ │
│  │  - Visual feedback during drag                                         │ │
│  │  - Blue gradient = valid drop position                                │ │
│  │  - Red gradient = invalid drop (overlap)                              │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
│                                     │                                        │
│                                     ▼                                        │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │  Timeline Store (Zustand)                                              │ │
│  │  - Centralized drag state management                                  │ │
│  │  - Ghost element position/validity                                    │ │
│  │  - Floating ghost for insertion indicators                           │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
                                     │
                                     │ On Drop
                                     ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                              DROP HANDLER                                    │
│  ┌────────────────────────────────────────────────────────────────────────┐ │
│  │  useTimelineHandlers.handleNewItemDrop()                              │ │
│  │  - Creates overlay based on item type (video/image/audio)            │ │
│  │  - Calculates dimensions and positioning                              │ │
│  │  - Updates overlays state                                             │ │
│  └────────────────────────────────────────────────────────────────────────┘ │
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## Component Deep Dives

### 1. MediaGrid Component (Drag Source)

**File:** `app/reactvideoeditor/pro/components/overlay/shared/media-grid.tsx`

The MediaGrid is the starting point for drag operations. It renders media thumbnails and enables dragging when `enableTimelineDrag` is true.

#### Key Implementation Details:

```typescript
// Handle drag start for timeline integration
const handleDragStart = (item: T) => (e: React.DragEvent) => {
  if (!enableTimelineDrag) return;
  
  // Extract duration from item if available (videos may have duration metadata)
  const itemDuration = (item as any).duration;
  const defaultDuration = mediaType === "videos" ? 5 : 5; // Default to 5 seconds
  const duration = typeof itemDuration === 'number' && itemDuration > 0 
    ? itemDuration 
    : defaultDuration;
  
  // Set drag data for timeline
  const dragData = {
    isNewItem: true,
    type: mediaType === "videos" ? "video" : "image",
    label: item._sourceDisplayName,
    duration, // Use actual duration from video metadata or default
    data: item, // Full item data
  };
  
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData("application/json", JSON.stringify(dragData));
  
  // Set global drag state for timeline (important for cross-component communication)
  setCurrentNewItemDragType(dragData.type);
  setCurrentNewItemDragData(dragData);
};
```

#### Why Global State is Used:

The global state (`setCurrentNewItemDragType`, `setCurrentNewItemDragData`) is necessary because:
1. During `dragOver` events, `getData()` may not work in all browsers due to security restrictions
2. The timeline needs to know the drag type immediately for calculating ghost dimensions
3. It enables instant visual feedback without waiting for the drop event

---

### 2. useNewItemDrag Hook

**File:** `app/reactvideoeditor/pro/components/advanced-timeline/hooks/use-new-item-drag.ts`

This hook manages the entire lifecycle of dragging new items into the timeline.

#### Global State Setters:

```typescript
// Global state for new item drag
let currentNewItemDragType: string | null = null;
let currentNewItemDragData: any = null;

export const setCurrentNewItemDragType = (type: string | null) => {
  currentNewItemDragType = type;
};

export const setCurrentNewItemDragData = (data: any) => {
  currentNewItemDragData = data;
};
```

#### Collision Detection:

```typescript
const checkForOverlap = (
  tracks: TimelineTrack[],
  trackIndex: number,
  startTime: number,
  duration: number
): boolean => {
  if (trackIndex < 0 || trackIndex >= tracks.length) return true;
  
  const track = tracks[trackIndex];
  const endTime = startTime + duration;
  
  // Returns true if ANY existing item overlaps with the proposed position
  return track.items.some(
    (item) => startTime < item.end && endTime > item.start
  );
};
```

#### DragOver Handler (Ghost Positioning):

```typescript
const handleNewItemDragOver = useCallback(
  (e: React.DragEvent) => {
    e.preventDefault(); // CRITICAL: Allows drop

    const timelineRect = timelineRef.current.getBoundingClientRect();
    const relativeX = e.clientX - timelineRect.left;
    const relativeY = e.clientY - timelineRect.top;

    // Calculate horizontal position as percentage
    const leftPercentage = Math.max(
      0,
      Math.min(100, (relativeX / timelineRect.width) * 100)
    );

    // Calculate track index based on Y position
    const trackHeight = TIMELINE_CONSTANTS.TRACK_HEIGHT; // 48px
    const trackIndex = Math.max(
      0,
      Math.min(tracks.length - 1, Math.floor(relativeY / trackHeight))
    );

    // Calculate width based on item duration
    const duration = dragData?.duration || totalDuration * 0.08;
    const widthPercentage = (duration / totalDuration) * 100;

    // Calculate start time for collision detection
    const startTime = (leftPercentage / 100) * totalDuration;

    // Check for collisions - THIS DETERMINES RED VS BLUE GHOST
    const hasOverlap = checkForOverlap(tracks, trackIndex, startTime, duration);
    const isValidDrop = !hasOverlap;

    // Update validity state in store (triggers ghost color change)
    setIsValidDrop(isValidDrop);

    // Update ghost element position
    setGhostElement([{
      id: "new-item-ghost",
      left: leftPercentage,
      width: widthPercentage,
      top: topPercentage,
    }]);
  },
  [...]
);
```

---

### 3. TimelineGhostElement Component

**File:** `app/reactvideoeditor/pro/components/advanced-timeline/components/timeline-ghost-element.tsx`

This component renders the visual ghost element that shows where an item will be dropped.

#### Color System Explanation:

```typescript
// Pre-calculate gradients to avoid recalculation on each render
const BLUE_GRADIENT =
  "repeating-linear-gradient(45deg, rgba(59, 130, 246, 0.8), rgba(59, 130, 246, 0.8) 10px, rgba(59, 130, 246, 0.7) 10px, rgba(59, 130, 246, 0.7) 20px)";

const RED_GRADIENT =
  "repeating-linear-gradient(45deg, rgba(239, 68, 68, 0.8), rgba(239, 68, 68, 0.8) 10px, rgba(239, 68, 68, 0.7) 10px, rgba(239, 68, 68, 0.7) 20px)";
```

| Color | Meaning | When Applied |
|-------|---------|--------------|
| **Blue Gradient** | Valid drop position | No overlap with existing items |
| **Red Gradient** | Invalid drop position | Would overlap with existing items |

#### Two Ghost Modes:

**1. Row-aligned Mode (Standard)**
- Ghost snaps to specific track rows
- Used when hovering clearly within a track

```typescript
// Row-aligned ghost
<div
  className="absolute border border-black/30 top-1/2 transform -translate-y-1/2 rounded-[3px]"
  style={{
    left: `${ghostElement.left}%`,
    width: `${Math.max(ghostElement.width, 1)}%`,
    height: `${TIMELINE_CONSTANTS.TRACK_ITEM_HEIGHT}px`, // 40px
    backgroundImage: isValidDrop ? BLUE_GRADIENT : RED_GRADIENT,
  }}
/>
```

**2. Floating Mode**
- Ghost follows mouse cursor exactly
- Used when near track boundaries (for inserting new tracks)
- Rendered via React Portal to avoid clipping

```typescript
if (isFloating) {
  return (
    <div
      className="fixed border border-(--border) rounded-[3px] pointer-events-none z-9999"
      style={{
        left: floatingPosition?.x || 0,
        top: floatingPosition?.y || 0,
        width: `100px`,
        height: `${TIMELINE_CONSTANTS.TRACK_ITEM_HEIGHT}px`,
        backgroundImage: BLUE_GRADIENT,
        transform: "translate(-50%, -50%)",
      }}
    >
      {/* Optional item label */}
    </div>
  );
}
```

#### Track Assignment Logic:

```typescript
// Use the same calculation as ghost creation to avoid floating-point precision issues
// Ghost creation: trackIndex * (100 / trackCount) = ghost.top
// So: trackIndex = ghost.top * trackCount / 100
if (Math.round(ghostElement.top * trackCount / 100) !== rowIndex) {
  return null; // Don't render ghost in wrong track
}
```

---

### 4. Timeline Store (Zustand)

**File:** `app/reactvideoeditor/pro/components/advanced-timeline/stores/use-timeline-store.ts`

Centralized state management for all drag operations.

#### Key State Properties:

```typescript
interface TimelineState {
  // Core drag state
  isDragging: boolean;
  draggedItem: TimelineItem | null;
  
  // Ghost element data (array supports multi-select drag)
  ghostElement: GhostInstanceData[] | null;
  
  // Floating ghost (for insertion between tracks)
  floatingGhost: FloatingGhostData | null;
  
  // Drop validity state - CONTROLS GHOST COLOR
  isValidDrop: boolean;
  
  // New item drag specific state
  newItemDragState: NewItemDragState;
  
  // Row insertion indicator (between tracks)
  insertionIndex: number | null;
  
  // Magnetic track preview
  magneticPreview: {
    trackId: string;
    previewItems: Array<{ id: string; start: number; end: number; duration: number }>;
  } | null;
}
```

#### Ghost Instance Data Structure:

```typescript
export interface GhostInstanceData {
  id: string;
  left: number;   // Percentage from left edge (0-100)
  width: number;  // Width as percentage
  top: number;    // Top position as percentage (for track calculation)
}
```

---

### 5. TimelineContent Component (Drop Target)

**File:** `app/reactvideoeditor/pro/components/advanced-timeline/components/timeline-content.tsx`

Orchestrates the entire drop zone and ghost rendering.

#### Drop Handler:

```typescript
const handleTimelineDrop = useCallback(
  (e: React.DragEvent) => {
    e.preventDefault();

    try {
      const dragDataString = e.dataTransfer.getData("application/json");
      if (dragDataString) {
        const dragData = JSON.parse(dragDataString);

        if (dragData.isNewItem || dragData.type) {
          const timelineRect = timelineRef?.current?.getBoundingClientRect();
          if (timelineRect) {
            // Calculate drop position
            const relativeX = e.clientX - timelineRect.left;
            const leftPercentage = (relativeX / timelineRect.width) * 100;
            const dropTime = (leftPercentage / 100) * viewportDuration;

            // Calculate track index
            const relativeY = e.clientY - timelineRect.top;
            const trackHeight = TIMELINE_CONSTANTS.TRACK_HEIGHT;
            const targetTrackIndex = Math.floor(relativeY / trackHeight);

            // Handle insertion between tracks
            if (insertionIndex !== null && onInsertTrackAt) {
              onInsertTrackAt(insertionIndex);
              handleNewItemDrop(dragData.type, insertionIndex, dropTime, dragData);
              return;
            }

            // Normal drop onto existing track
            handleNewItemDrop(
              dragData.type || 'clip',
              targetTrackIndex,
              dropTime,
              dragData
            );
          }
        }
      }
    } catch (error) {
      console.warn("Failed to parse drag data:", error);
    }

    clearNewItemDragState();
  },
  [...]
);
```

#### Ghost Rendering in Tracks:

```typescript
{tracks.map((track, index) => {
  // Find all ghost elements that belong to this track
  const trackGhostElements = ghostElement?.filter(ghost => {
    const calculatedIndex = Math.round(ghost.top * tracks.length / 100);
    return calculatedIndex === index;
  }) || [];

  return (
    <TimelineTrack
      key={track.id}
      ghostElements={trackGhostElements}
      isValidDrop={isValidDrop}
      // ... other props
    />
  );
})}

{/* Floating Ghost - rendered via Portal to avoid clipping */}
{floatingGhost && createPortal(
  <TimelineGhostElement
    ghostElement={{ left: 0, width: floatingGhost.width, top: 0 }}
    isFloating={true}
    floatingPosition={floatingGhost.position}
    isValidDrop={floatingGhost.isValid}
  />,
  document.body
)}
```

---

### 6. useTimelineHandlers Hook (Drop Processing)

**File:** `app/reactvideoeditor/pro/components/core/timeline-section/hooks/use-timeline-handlers.ts`

Processes the dropped item and creates the actual overlay.

#### handleNewItemDrop Implementation:

```typescript
const handleNewItemDrop = React.useCallback((
  itemType: string,
  trackIndex: number,
  startTime: number,
  itemData?: { duration?: number; label?: string; data?: any }
) => {
  // Only handle supported types
  if (itemType !== 'video' && itemType !== 'image' && itemType !== 'audio') {
    return;
  }

  const canvasDimensions = getAspectRatioDimensions();
  let newOverlay: Partial<Overlay>;
  
  if (itemType === 'video' && itemData?.data) {
    const video = itemData.data;
    
    // Get video URL from adaptor or local media
    let videoUrl: string;
    if (video._isLocalMedia && video.src) {
      videoUrl = video.src;
    } else {
      const adaptor = videoAdaptors.find((a) => a.name === video._source);
      videoUrl = adaptor?.getVideoUrl(video, "hd") || "";
    }

    // Calculate intelligent sizing
    const assetDimensions = getAssetDimensions(video);
    const { width, height } = assetDimensions 
      ? calculateIntelligentAssetSize(assetDimensions, canvasDimensions)
      : canvasDimensions;

    newOverlay = {
      left: 0,
      top: 0,
      width,
      height,
      durationInFrames: Math.round(itemData.duration * FPS),
      from: Math.round(startTime * FPS),
      row: trackIndex,
      type: OverlayType.VIDEO,
      src: videoUrl,
      content: video.thumbnail,
      // ... additional properties
    };
  }
  
  // Generate new ID and add to overlays
  const newId = overlays.length > 0 ? Math.max(...overlays.map(o => o.id)) + 1 : 0;
  const overlayWithId = { ...newOverlay, id: newId } as Overlay;
  setOverlays([...overlays, overlayWithId]);
  
  // Select the new overlay and open appropriate sidebar
  setSelectedOverlayId(newId);
  setActivePanel(OverlayType.VIDEO);
}, [...]);
```

---

## Complete Data Flow

### Step-by-Step Flow:

```
1. USER STARTS DRAG (MediaGrid)
   ├── handleDragStart() called
   ├── Creates dragData: { isNewItem: true, type: "video", duration: 5, data: {...} }
   ├── Sets dataTransfer.setData("application/json", JSON.stringify(dragData))
   ├── Sets global state: setCurrentNewItemDragType("video")
   ├── Sets global state: setCurrentNewItemDragData(dragData)
   └── Creates custom drag preview image

2. USER DRAGS OVER TIMELINE (TimelineContent)
   ├── handleNewItemDragOver() called on every mousemove
   ├── Calculates position: leftPercentage, trackIndex
   ├── Gets duration from getCurrentNewItemDragData()
   ├── Checks for overlap: checkForOverlap(tracks, trackIndex, startTime, duration)
   │   └── Returns true if would overlap existing item
   ├── Updates store: setIsValidDrop(!hasOverlap)
   │   └── This triggers ghost color change (blue → red or vice versa)
   └── Updates store: setGhostElement([{ left, width, top }])

3. TIMELINE TRACK RENDERS GHOST (TimelineTrack → TimelineGhostElement)
   ├── Receives ghostElements prop and isValidDrop from store
   ├── Filters ghosts for this track
   ├── Renders TimelineGhostElement with:
   │   ├── Position: left, width (percentages)
   │   └── Color: BLUE_GRADIENT if isValidDrop, RED_GRADIENT if !isValidDrop

4. USER DROPS (TimelineContent)
   ├── handleTimelineDrop() called
   ├── Parses dragData from dataTransfer
   ├── Calculates final dropTime and targetTrackIndex
   ├── Calls handleNewItemDrop(type, trackIndex, startTime, itemData)
   └── Calls clearNewItemDragState()

5. OVERLAY CREATED (useTimelineHandlers)
   ├── handleNewItemDrop() creates overlay based on type
   ├── Calculates dimensions, gets URLs from adaptors
   ├── Adds overlay to overlays array
   ├── Selects new overlay
   └── Opens appropriate sidebar panel

6. CLEANUP
   ├── handleDragEnd() on MediaGrid clears global state
   ├── clearNewItemDragState() clears store state
   └── Ghost elements removed from DOM
```

---

## Collision Detection Deep Dive

### The Overlap Algorithm:

```typescript
return track.items.some(
  (item) => startTime < item.end && endTime > item.start
);
```

This uses the standard interval overlap detection:
- Two intervals [A_start, A_end] and [B_start, B_end] overlap if:
  - `A_start < B_end` AND `A_end > B_start`

Visual representation:

```
Case 1: No overlap (valid drop - BLUE)
Existing: [====]
New:              [====]
         0   2   4   6   8

Case 2: Overlap at start (invalid - RED)
Existing:     [====]
New:        [====]
         0   2   4   6   8

Case 3: Complete overlap (invalid - RED)
Existing:   [========]
New:          [====]
         0   2   4   6   8

Case 4: New item contains existing (invalid - RED)
Existing:     [==]
New:        [========]
         0   2   4   6   8
```

---

## Magnetic Tracks

Magnetic tracks have special behavior where items auto-arrange without gaps.

### Magnetic Insertion Preview:

When dropping onto a magnetic track, the system:
1. Calculates where the item would be inserted based on cursor position
2. Shows a preview of how all items would be repositioned
3. Shifts existing items to make room

```typescript
export const calculateMagneticInsertionPreview = (
  trackItems: TimelineItem[],
  itemDuration: number,
  intendedStart: number = 0
) => {
  // Find insertion point based on intended position
  let insertionIndex = 0;
  for (let i = 0; i < magneticPositions.length; i++) {
    const magneticMiddle = magneticStart + (magneticEnd - magneticStart) / 2;
    if (intendedStart < magneticMiddle) {
      insertionIndex = i;
      break;
    }
    insertionIndex = i + 1;
  }
  
  // Return preview with all items repositioned
  return { insertionIndex, insertionStart, previewItems };
};
```

---

## Constants Reference

**File:** `app/reactvideoeditor/pro/components/advanced-timeline/constants.ts`

| Constant | Value | Description |
|----------|-------|-------------|
| `TRACK_HEIGHT` | 48px | Height of each timeline track |
| `TRACK_ITEM_HEIGHT` | 40px | Height of timeline items within tracks |
| `MARKERS_HEIGHT` | 40px | Height of time markers area |
| `ZOOM_CONSTRAINTS.min` | 0.5 | Minimum zoom level |
| `ZOOM_CONSTRAINTS.max` | 5 | Maximum zoom level |
| `SNAPPING_CONFIG.gridSize` | 0.1s | Snap to 0.1 second intervals |
| `SNAPPING_CONFIG.edgeSnapTolerance` | 0.05s | Tolerance for edge snapping |

---

## Summary

The drag-and-drop system uses a multi-layered architecture:

1. **MediaGrid** initiates drags with rich metadata
2. **Global state** enables cross-component communication during drag
3. **useNewItemDrag** calculates positions and validates drops
4. **Timeline Store** centralizes all drag state
5. **TimelineGhostElement** provides visual feedback with color-coded validity
6. **useTimelineHandlers** creates actual overlays on successful drop

The ghost element color system (blue/red) provides instant visual feedback about drop validity, making it intuitive for users to understand where they can and cannot place items.

