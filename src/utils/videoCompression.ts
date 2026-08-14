import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';
import { getLongestEdge } from './mediaCompression';

let ffmpeg: FFmpeg | null = null;
let activeProgressHandler: ((payload: { progress: number }) => void) | null = null;

export interface VideoCompressionOptions {
  maxWidthOrHeight?: number;
  outputFormat?: 'video/mp4' | 'video/webm';
}

const getVideoDimensions = (file: File): Promise<{ width: number; height: number }> => {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      window.URL.revokeObjectURL(video.src);
      resolve({ width: video.videoWidth, height: video.videoHeight });
    };
    video.onerror = () => {
      window.URL.revokeObjectURL(video.src);
      resolve({ width: 0, height: 0 });
    };
    video.src = window.URL.createObjectURL(file);
  });
};

const getSafeBaseName = (name: string) => {
  const lastDot = name.lastIndexOf('.');
  const baseName = lastDot !== -1 ? name.substring(0, lastDot) : name;
  return baseName.replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || 'video';
};

const makeEven = (value: number) => Math.max(2, Math.round(value / 2) * 2);

type CompressionPlan = {
  outputName: string;
  args: string[];
};

const buildCompressionPlans = (
  inputName: string,
  outputName: string,
  outputFormat: 'video/mp4' | 'video/webm',
  scaleFilter: string | null
): CompressionPlan[] => {
  const sharedScale = scaleFilter ? ['-vf', scaleFilter] : [];

  if (outputFormat === 'video/webm') {
    return [
      {
        outputName,
        args: [
          '-i', inputName,
          '-c:v', 'libvpx',
          '-crf', '40',
          '-b:v', '0',
          '-threads', '1',
          '-deadline', 'good',
          '-cpu-used', '4',
          ...sharedScale,
          '-an',
          outputName,
        ],
      },
      {
        outputName,
        args: [
          '-i', inputName,
          '-c:v', 'libvpx',
          '-crf', '40',
          '-b:v', '0',
          '-threads', '1',
          '-deadline', 'good',
          '-cpu-used', '8',
          ...sharedScale,
          '-an',
          outputName,
        ],
      },
    ];
  }

  return [
    {
      outputName,
      args: [
        '-i', inputName,
        '-c:v', 'libx264',
        '-crf', '30',
        '-preset', 'medium',
        '-threads', '1',
        ...sharedScale,
        '-pix_fmt', 'yuv420p',
        '-c:a', 'aac',
        '-b:a', '96k',
        '-movflags', 'faststart',
        outputName,
      ],
    },
    {
      outputName,
      args: [
        '-i', inputName,
        '-c:v', 'mpeg4',
        '-q:v', '6',
        '-threads', '1',
        ...sharedScale,
        '-an',
        '-movflags', 'faststart',
        outputName,
      ],
    },
  ];
};

export const compressVideo = async (
  file: File,
  options: VideoCompressionOptions = {},
  onProgress?: (progress: number) => void
): Promise<File> => {
  if (!file.type.startsWith('video/')) {
    return file;
  }

  const { maxWidthOrHeight = 1920, outputFormat = 'video/mp4' } = options;

  if (!ffmpeg) {
    ffmpeg = new FFmpeg();
  }

  if (!ffmpeg.loaded) {
    await ffmpeg.load();
  }

  if (activeProgressHandler) {
    ffmpeg.off('progress', activeProgressHandler);
  }

  const progressHandler = ({ progress }: { progress: number }) => {
    if (onProgress) {
      onProgress(Math.round(progress * 100));
    }
  };

  activeProgressHandler = progressHandler;
  ffmpeg.off('progress', progressHandler);
  ffmpeg.on('progress', progressHandler);

  const inputExt = file.type === 'video/webm' ? 'webm' : file.type === 'video/quicktime' ? 'mov' : 'mp4';
  const safeBaseName = getSafeBaseName(file.name);
  const inputName = `input_${Date.now()}.${inputExt}`;
  const outputExt = outputFormat === 'video/webm' ? '.webm' : '.mp4';
  const outputName = `${safeBaseName}_compressed${outputExt}`;

  try {
    await ffmpeg.writeFile(inputName, await fetchFile(file));

    let targetWidth: number | null = null;
    let targetHeight: number | null = null;

    try {
      const dims = await getVideoDimensions(file);
      if (dims.width > 0 && dims.height > 0) {
        const maxDim = getLongestEdge(dims);
        if (maxDim > maxWidthOrHeight) {
          if (dims.width > dims.height) {
            targetWidth = makeEven(maxWidthOrHeight);
            targetHeight = makeEven((dims.height * maxWidthOrHeight) / dims.width);
          } else {
            targetHeight = makeEven(maxWidthOrHeight);
            targetWidth = makeEven((dims.width * maxWidthOrHeight) / dims.height);
          }
        } else if (dims.width % 2 !== 0 || dims.height % 2 !== 0) {
          targetWidth = makeEven(dims.width);
          targetHeight = makeEven(dims.height);
        }
      }
    } catch (e) {
      console.error('Failed to calculate video dimensions in JS, falling back to auto', e);
    }

    const scaleFilter = targetWidth && targetHeight ? `scale=${targetWidth}:${targetHeight}` : null;
    const plans = buildCompressionPlans(inputName, outputName, outputFormat, scaleFilter);
    let lastError: unknown = null;

    for (const plan of plans) {
      try {
        await ffmpeg.exec(plan.args);
        const data = await ffmpeg.readFile(plan.outputName);
        const outputBytes = data instanceof Uint8Array
          ? new Uint8Array(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
          : new TextEncoder().encode(String(data));
        const outputBuffer = outputBytes.buffer.slice(
          outputBytes.byteOffset,
          outputBytes.byteOffset + outputBytes.byteLength
        ) as ArrayBuffer;

        return new File([outputBuffer], plan.outputName, {
          type: outputFormat,
          lastModified: Date.now(),
        });
      } catch (attemptError) {
        lastError = attemptError;
        try {
          await ffmpeg.deleteFile(plan.outputName);
        } catch {
          // Ignore cleanup failures.
        }
      }
    }

    throw lastError ?? new Error('Video compression failed');
  } catch (error) {
    console.error('Video compression error:', error);
    return file;
  } finally {
    try {
      await ffmpeg?.deleteFile(inputName);
    } catch {
      // Ignore cleanup failures.
    }

    try {
      await ffmpeg?.deleteFile(outputName);
    } catch {
      // Ignore cleanup failures.
    }

    if (activeProgressHandler) {
      ffmpeg?.off('progress', activeProgressHandler);
      activeProgressHandler = null;
    }
  }
};
