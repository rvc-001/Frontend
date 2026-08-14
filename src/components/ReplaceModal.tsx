'use client';

import React, { useRef, useState } from 'react';
import { Check, Loader2, RefreshCcw, X } from 'lucide-react';
import { confirmReplace, getReplaceUrl, uploadToS3 } from '@/services/api';
import { compressImage, formatSize, getImageDimensions } from '@/utils/imageCompression';
import { compressVideo } from '@/utils/videoCompression';
import {
  getLongestEdge,
  getReductionResolutions,
  getSuggestedReductionResolution,
  RESOLUTION_PRESETS,
} from '@/utils/mediaCompression';

interface ReplaceModalProps {
  bucket: string;
  originalKey: string;
  onClose: () => void;
  onSuccess: () => void;
}

type ImageFormat = 'image/webp' | 'image/jpeg';
type VideoFormat = 'video/mp4' | 'video/webm';

const getErrorMessage = (err: unknown, fallback: string) => {
  if (err instanceof Error) return err.message || fallback;
  if (typeof err === 'object' && err && 'response' in err) {
    const response = err as { response?: { data?: { detail?: string } } };
    return response.response?.data?.detail || fallback;
  }
  return fallback;
};

const getVideoDimensions = (file: File): Promise<{ width: number; height: number }> => {
  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      window.URL.revokeObjectURL(video.src);
      resolve({ width: video.videoWidth, height: video.videoHeight });
    };
    video.onerror = () => {
      window.URL.revokeObjectURL(video.src);
      reject(new Error('Failed to load video metadata'));
    };
    video.src = window.URL.createObjectURL(file);
  });
};

export default function ReplaceModal({ bucket, originalKey, onClose, onSuccess }: ReplaceModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [compressedFile, setCompressedFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [compressionProgress, setCompressionProgress] = useState(0);
  const [error, setError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [shouldOptimize, setShouldOptimize] = useState(false);
  const [imageFormat, setImageFormat] = useState<ImageFormat>('image/webp');
  const [imageResolution, setImageResolution] = useState(1920);
  const [videoFormat, setVideoFormat] = useState<VideoFormat>('video/mp4');
  const [videoResolution, setVideoResolution] = useState(1920);
  const [originalDimensions, setOriginalDimensions] = useState<{ width: number; height: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const getResolutionLabel = (value: number) =>
    RESOLUTION_PRESETS.find((preset) => preset.value === value)?.label ?? `${value}px`;

  const renderReductionOptions = () => {
    if (!originalDimensions) {
      return RESOLUTION_PRESETS.map((preset) => (
        <option key={preset.value} value={preset.value}>
          {preset.label}
        </option>
      ));
    }

    const options = getReductionResolutions(originalDimensions);
    if (!options.length) {
      return (
        <option value={getLongestEdge(originalDimensions)} disabled>
          No smaller resolution available
        </option>
      );
    }

    return options.map((preset) => (
      <option key={preset.value} value={preset.value}>
        {preset.label}
      </option>
    ));
  };

  const compressCurrentFile = async (
    selectedFile: File,
    nextImageFormat: ImageFormat = imageFormat,
    nextImageResolution: number = imageResolution,
    nextVideoFormat: VideoFormat = videoFormat,
    nextVideoResolution: number = videoResolution
  ) => {
    if (selectedFile.type.startsWith('image/')) {
      const optimized = await compressImage(selectedFile, {
        outputFormat: nextImageFormat,
        maxWidthOrHeight: nextImageResolution,
      });
      setCompressedFile(optimized);
      return;
    }

    if (selectedFile.type.startsWith('video/')) {
      setIsCompressing(true);
      try {
        const optimized = await compressVideo(
          selectedFile,
          { maxWidthOrHeight: nextVideoResolution, outputFormat: nextVideoFormat },
          (p) => setCompressionProgress(p)
        );
        setCompressedFile(optimized);
      } finally {
        setIsCompressing(false);
      }
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;

    const selectedFile = e.target.files[0];
    setFile(selectedFile);
    setCompressedFile(null);
    setError('');
    setCompressionProgress(0);
    setOriginalDimensions(null);

    if (!shouldOptimize) {
      return;
    }

    try {
      if (selectedFile.type.startsWith('image/')) {
        const dims = await getImageDimensions(selectedFile);
        setOriginalDimensions(dims);
        const suggested = getSuggestedReductionResolution(dims);
        setImageResolution(suggested);
        await compressCurrentFile(selectedFile, 'image/webp', suggested, videoFormat, videoResolution);
        return;
      }

      if (selectedFile.type.startsWith('video/')) {
        const dims = await getVideoDimensions(selectedFile);
        setOriginalDimensions(dims);
        const suggested = getSuggestedReductionResolution(dims);
        setVideoResolution(suggested);
        await compressCurrentFile(selectedFile, imageFormat, imageResolution, 'video/mp4', suggested);
        return;
      }
    } catch (err) {
      console.error('Compression failed', err);
      setError(getErrorMessage(err, 'Compression failed'));
    }
  };

  const handleRecompress = async (
    updates: Partial<{ imageFormat: ImageFormat; imageResolution: number; videoFormat: VideoFormat; videoResolution: number }>
  ) => {
    if (!file) return;

    const nextImageFormat = updates.imageFormat ?? imageFormat;
    const nextImageResolution = updates.imageResolution ?? imageResolution;
    const nextVideoFormat = updates.videoFormat ?? videoFormat;
    const nextVideoResolution = updates.videoResolution ?? videoResolution;

    if (updates.imageFormat) setImageFormat(updates.imageFormat);
    if (updates.imageResolution) setImageResolution(updates.imageResolution);
    if (updates.videoFormat) setVideoFormat(updates.videoFormat);
    if (updates.videoResolution) setVideoResolution(updates.videoResolution);

    await compressCurrentFile(file, nextImageFormat, nextImageResolution, nextVideoFormat, nextVideoResolution);
  };

  const handleReplace = async () => {
    if (!file) {
      setError('Please select a file.');
      return;
    }

    setIsUploading(true);
    setError('');

    const fileToUpload = shouldOptimize && compressedFile && compressedFile.size < file.size ? compressedFile : file;

    try {
      const { url, temp_key } = await getReplaceUrl(bucket, originalKey, fileToUpload.name, fileToUpload.type);
      await uploadToS3(url, fileToUpload, (p) => setProgress(p));
      await confirmReplace(bucket, originalKey, temp_key);
      onSuccess();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Replacement failed'));
      setIsUploading(false);
    }
  };

  const renderComparison = () => {
    if (!file) return null;

    if (!compressedFile) {
      return (
        <div className="mt-4 bg-white/5 border border-white/10 rounded-xl p-4 text-sm">
          <p className="text-white/90 font-medium">Compression preview is not ready yet</p>
          <p className="text-white/50 text-xs mt-1">Original size: {formatSize(file.size)}</p>
        </div>
      );
    }

    const savedBytes = Math.max(0, file.size - compressedFile.size);
    const savedPercent = file.size > 0 ? Math.max(0, Math.round((savedBytes / file.size) * 100)) : 0;

    return (
      <div className="mt-4 bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 text-sm relative overflow-hidden">
        <div className="absolute top-0 right-0 p-2 bg-blue-500/20 rounded-bl-xl text-blue-400">
          <Check size={14} />
        </div>
        <p className="text-white/90 font-medium">Size comparison</p>
        <div className="flex items-center gap-2 mt-2 text-xs flex-wrap">
          <span className="text-white/40 line-through decoration-red-500/50">{formatSize(file.size)}</span>
          <span className="text-white/30">-&gt;</span>
          <span className="text-green-400 font-bold bg-green-500/10 px-1.5 py-0.5 rounded">{formatSize(compressedFile.size)}</span>
          <span className="text-blue-200/80">Saved {formatSize(savedBytes)} ({savedPercent}%)</span>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <div className="bg-[#12141d]/90 p-8 rounded-[2rem] w-full max-w-lg border border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.5)] text-white backdrop-blur-xl">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h2 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-orange-300 to-orange-500">Replace Asset</h2>
            <p className="text-white/40 text-sm mt-1 truncate max-w-[300px]">
              Replacing <span className="text-white/80">{originalKey}</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-full transition-colors bg-white/5 border border-white/10"
            disabled={isUploading || isCompressing}
          >
            <X size={20} />
          </button>
        </div>

        {!isUploading ? (
          <div
            className="border-2 border-dashed border-white/20 bg-white/5 rounded-3xl p-10 flex flex-col items-center justify-center cursor-pointer hover:border-orange-500 hover:bg-orange-500/10 transition-all duration-300 group"
            onClick={() => !isCompressing && fileInputRef.current?.click()}
          >
            <div className="p-4 bg-orange-500/10 rounded-full mb-4 group-hover:scale-110 transition-transform">
              <RefreshCcw size={40} className="text-orange-400" />
            </div>
            <p className="text-base text-white/80 font-medium text-center mb-1">Select replacement file</p>
            <p className="text-xs text-white/40 text-center mb-4">Supports images and videos</p>

            <div className="w-full max-w-md bg-white/5 border border-white/10 rounded-xl p-4 text-sm text-left mb-4">
              <label className="flex items-center gap-3 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={shouldOptimize}
                  onChange={async (e) => {
                    const nextOptimize = e.target.checked;
                    setShouldOptimize(nextOptimize);
                    setError('');
                    setCompressedFile(null);
                    setCompressionProgress(0);
                    setOriginalDimensions(null);

                    if (!nextOptimize || !file) {
                      return;
                    }

                    try {
                      if (file.type.startsWith('image/')) {
                        const dims = await getImageDimensions(file);
                        setOriginalDimensions(dims);
                        const suggested = getSuggestedReductionResolution(dims);
                        setImageResolution(suggested);
                        await compressCurrentFile(file, 'image/webp', suggested, videoFormat, videoResolution);
                        return;
                      }

                      if (file.type.startsWith('video/')) {
                        const dims = await getVideoDimensions(file);
                        setOriginalDimensions(dims);
                        const suggested = getSuggestedReductionResolution(dims);
                        setVideoResolution(suggested);
                        await compressCurrentFile(file, imageFormat, imageResolution, 'video/mp4', suggested);
                      }
                    } catch (err) {
                      console.error('Compression failed', err);
                      setError(getErrorMessage(err, 'Compression failed'));
                    }
                  }}
                  className="accent-orange-500 h-4 w-4"
                />
                <span className="text-white/90 font-medium">Optimize before replace</span>
              </label>
              <p className="text-white/40 text-xs mt-2">
                Turn this off to replace with the original file without any reduction.
              </p>
            </div>

            {isCompressing && shouldOptimize && (
              <div className="mt-4 w-full bg-white/5 border border-white/10 px-4 py-6 rounded-xl flex flex-col items-center justify-center">
                <Loader2 size={32} className="text-blue-500 animate-spin mb-3" />
                <p className="text-white/80 font-medium text-sm">Compressing Video...</p>
                <p className="text-white/40 text-xs mt-1">This may take a few moments. {compressionProgress}%</p>
                <div className="w-full bg-black/50 rounded-full h-2 mt-4 overflow-hidden border border-white/10 shadow-inner">
                  <div className="bg-blue-500 h-full transition-all duration-300" style={{ width: `${compressionProgress}%` }} />
                </div>
              </div>
            )}

            {file && !isCompressing && (
              <div className="mt-4 w-full">
                <div className="bg-white/5 border border-white/10 px-4 py-3 rounded-xl flex items-center justify-between">
                  <p className="text-white/90 font-medium truncate text-sm">{file.name}</p>
                  <p className="text-white/50 text-xs ml-4 whitespace-nowrap">{formatSize(file.size)}</p>
                </div>

                {shouldOptimize && file.type.startsWith('image/') && (
                  <div className="mt-4 bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 text-sm">
                    <p className="text-white/90 font-medium mb-3">Image Compression Settings</p>
                    <div className="flex gap-4 flex-wrap">
                      <div>
                        <p className="text-white/60 text-xs mb-2">Format</p>
                        <select
                          value={imageFormat}
                          onChange={async (e) => handleRecompress({ imageFormat: e.target.value as ImageFormat })}
                          className="bg-black/40 border border-white/20 text-white text-xs rounded-lg px-3 py-1.5 outline-none focus:border-blue-500 cursor-pointer"
                        >
                          <option value="image/webp">WebP (Best size)</option>
                          <option value="image/jpeg">JPEG (Compatible)</option>
                        </select>
                      </div>
                      <div>
                        <p className="text-white/60 text-xs mb-2">Max Resolution</p>
                        <select
                          value={imageResolution}
                          onChange={async (e) => handleRecompress({ imageResolution: parseInt(e.target.value) })}
                          className="bg-black/40 border border-white/20 text-white text-xs rounded-lg px-3 py-1.5 outline-none focus:border-blue-500 cursor-pointer"
                        >
                          {renderReductionOptions()}
                        </select>
                      </div>
                    </div>
                    {originalDimensions && (
                      <p className="text-xs text-blue-200/80 mt-3">
                        Source: {originalDimensions.width}x{originalDimensions.height}, target {getResolutionLabel(imageResolution)}
                      </p>
                    )}
                  </div>
                )}

                {shouldOptimize && file.type.startsWith('video/') && (
                  <div className="mt-4 bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 text-sm">
                    <p className="text-white/90 font-medium mb-3">Video Compression Settings</p>
                    <div className="flex gap-4 flex-wrap">
                      <div>
                        <p className="text-white/60 text-xs mb-2">Format</p>
                        <select
                          value={videoFormat}
                          onChange={async (e) => handleRecompress({ videoFormat: e.target.value as VideoFormat })}
                          className="bg-black/40 border border-white/20 text-white text-xs rounded-lg px-3 py-1.5 outline-none focus:border-blue-500 cursor-pointer"
                        >
                          <option value="video/mp4">MP4 (H264)</option>
                          <option value="video/webm">WebM (VP8)</option>
                        </select>
                      </div>
                      <div>
                        <p className="text-white/60 text-xs mb-2">Max Resolution</p>
                        <select
                          value={videoResolution}
                          onChange={async (e) => handleRecompress({ videoResolution: parseInt(e.target.value) })}
                          className="bg-black/40 border border-white/20 text-white text-xs rounded-lg px-3 py-1.5 outline-none focus:border-blue-500 cursor-pointer"
                        >
                          {renderReductionOptions()}
                        </select>
                      </div>
                    </div>
                    {originalDimensions && (
                      <p className="text-xs text-blue-200/80 mt-3">
                        Source: {originalDimensions.width}x{originalDimensions.height}, target {getResolutionLabel(videoResolution)}
                      </p>
                    )}
                  </div>
                )}

                {shouldOptimize && renderComparison()}
              </div>
            )}

            <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileChange} accept="image/*,video/*" />
          </div>
        ) : (
          <div className="py-10 px-4 bg-white/5 border border-white/10 rounded-3xl">
            <div className="flex flex-col items-center justify-center mb-6">
              <div className="relative flex items-center justify-center">
                <Loader2 size={48} className="text-orange-500 animate-spin" />
                <span className="absolute text-xs font-bold">{progress}%</span>
              </div>
              {progress === 100 && (
                <p className="text-xs text-orange-400 mt-4 animate-pulse font-medium tracking-wide">CONFIRMING REPLACEMENT...</p>
              )}
            </div>
            <div className="flex justify-between text-sm mb-3">
              <span className="text-white/70 truncate max-w-[200px]">{file?.name}</span>
              <span className="text-white/90 font-medium">{progress}% Uploaded</span>
            </div>
            <div className="w-full bg-black/50 rounded-full h-4 overflow-hidden border border-white/10 shadow-inner">
              <div
                className="bg-gradient-to-r from-orange-600 to-yellow-500 h-full transition-all duration-300 ease-out relative"
                style={{ width: `${progress}%` }}
              >
                <div className="absolute inset-0 bg-white/20 shimmer-effect"></div>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="mt-6 p-4 bg-red-500/10 border border-red-500/30 text-red-400 rounded-2xl text-sm flex items-center gap-2">
            <span className="bg-red-500/20 p-1 rounded-full">
              <X size={14} />
            </span>
            {error}
          </div>
        )}

        <div className="mt-8 flex justify-end gap-4">
          <button
            onClick={onClose}
            disabled={isUploading || isCompressing}
            className="px-6 py-3 rounded-xl text-sm font-medium hover:bg-white/10 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleReplace}
            disabled={!file || isUploading || isCompressing}
            className="px-8 py-3 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-400 hover:to-orange-500 text-white rounded-xl text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-xl shadow-orange-500/20 active:scale-95"
          >
            {isUploading ? 'Replacing...' : 'Confirm Replace'}
          </button>
        </div>
      </div>
    </div>
  );
}
