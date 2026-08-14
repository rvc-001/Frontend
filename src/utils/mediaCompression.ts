export const RESOLUTION_PRESETS = [
  { label: '240p', value: 426 },
  { label: '360p', value: 640 },
  { label: '480p', value: 854 },
  { label: '720p (HD)', value: 1280 },
  { label: '1080p (FHD)', value: 1920 },
  { label: '1440p (2K)', value: 2560 },
  { label: '2160p (4K)', value: 3840 },
  { label: '4320p (8K)', value: 7680 },
] as const;

export type MediaDimensions = { width: number; height: number };

export const getLongestEdge = (dimensions: MediaDimensions) => {
  return Math.max(dimensions.width, dimensions.height);
};

export const getReductionResolutions = (dimensions: MediaDimensions | null) => {
  if (!dimensions) {
    return RESOLUTION_PRESETS;
  }

  const longestEdge = getLongestEdge(dimensions);
  return RESOLUTION_PRESETS.filter((preset) => preset.value < longestEdge);
};

export const getSuggestedReductionResolution = (dimensions: MediaDimensions | null) => {
  if (!dimensions) {
    return 1920;
  }

  const longestEdge = getLongestEdge(dimensions);

  if (longestEdge > 3840) return 1920;
  if (longestEdge > 2560) return 1440;
  if (longestEdge > 1920) return 1280;
  if (longestEdge > 1280) return 854;
  if (longestEdge > 854) return 640;
  if (longestEdge > 640) return 426;

  return longestEdge;
};

