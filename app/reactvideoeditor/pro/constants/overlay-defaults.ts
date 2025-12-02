/**
 * Default duration values for different overlay types
 * These constants ensure consistency across the application
 */

/**
 * Default duration for image overlays when added to an empty timeline
 * Equivalent to approximately 6.67 seconds at 30fps
 */
export const DEFAULT_IMAGE_DURATION_FRAMES = 200;

/**
 * Minimum composition duration in seconds
 * Used when calculating smart durations for empty timelines
 */
export const MINIMUM_COMPOSITION_DURATION_SECONDS = 1;
