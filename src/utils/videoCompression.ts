import { FFmpeg } from '@ffmpeg/ffmpeg';
import { fetchFile } from '@ffmpeg/util';

// Singleton instance to prevent loading FFmpeg multiple times
let ffmpeg: FFmpeg | null = null;

export const compressVideo = async (
  file: File,
  onProgress?: (progress: number) => void
): Promise<File> => {
  if (!file.type.startsWith('video/')) {
    return file;
  }

  if (!ffmpeg) {
    ffmpeg = new FFmpeg();
  }

  if (!ffmpeg.loaded) {
    await ffmpeg.load();
  }

  // Remove previous listeners if any
  ffmpeg.off('progress', () => {});
  
  ffmpeg.on('progress', ({ progress }) => {
    if (onProgress) {
      // progress is a ratio from 0 to 1
      onProgress(Math.round(progress * 100));
    }
  });

  const inputName = `input_${Date.now()}_${file.name.replace(/[^a-zA-Z0-9.]/g, '')}`;
  const oldName = file.name;
  const lastDot = oldName.lastIndexOf('.');
  const baseName = lastDot !== -1 ? oldName.substring(0, lastDot) : oldName;
  const outputName = `${baseName}_compressed.mp4`;

  try {
    await ffmpeg.writeFile(inputName, await fetchFile(file));

    // Compress: very fast preset, 28 crf (lower quality, smaller size)
    await ffmpeg.exec([
      '-i', inputName,
      '-vcodec', 'libx264',
      '-crf', '28',
      '-preset', 'ultrafast',
      outputName
    ]);

    const data = await ffmpeg.readFile(outputName);
    
    // Cleanup memory
    await ffmpeg.deleteFile(inputName);
    await ffmpeg.deleteFile(outputName);
    
    const newFile = new File([data as Uint8Array], outputName, {
      type: 'video/mp4',
      lastModified: Date.now(),
    });
    
    return newFile;
  } catch (error) {
    console.error("Video compression error:", error);
    return file; // Fallback to original
  }
};
