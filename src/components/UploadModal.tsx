'use client';

import React, { useRef, useState } from 'react';
import { Loader2, UploadCloud, X } from 'lucide-react';
import { getPresignedUrl, uploadToS3 } from '@/services/api';
import { compressImage, formatSize, getImageDimensions } from '@/utils/imageCompression';
import { compressVideo } from '@/utils/videoCompression';
import {
  getLongestEdge,
  getReductionResolutions,
  getSuggestedReductionResolution,
  RESOLUTION_PRESETS,
} from '@/utils/mediaCompression';

interface UploadModalProps {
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

export default function UploadModal({ onClose, onSuccess }: UploadModalProps) {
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

  const handleUpload = async () => {
    if (!file) {
      setError('Please select a file.');
      return;
    }

    setError('');
    setIsUploading(true);

    const fileToUpload = shouldOptimize && compressedFile && compressedFile.size < file.size ? compressedFile : file;

    try {
      const { url, key, bucket } = await getPresignedUrl(fileToUpload.name, fileToUpload.type);
      await uploadToS3(url, fileToUpload, (p) => setProgress(p));
      const { updateMetadata } = await import('@/services/api');
      await updateMetadata(bucket, key, '', '', '', url.split('?')[0]);
      onSuccess();
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Upload failed'));
      setIsUploading(false);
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
      <div className="mt-4 bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 text-sm">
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
            <h2 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-white to-white/60">Upload Asset</h2>
            <p className="text-white/40 text-sm mt-1">Select an image or video to upload</p>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-white/10 rounded-full transition-colors bg-white/5 border border-white/10"
            disabled={isUploading || isCompressing}
          >
            <X size={20} />
          </button>
        </div>

        {!isUploading && !isCompressing ? (
          <div>
            {!file ? (
              <div
                className="border-2 border-dashed border-white/20 bg-white/5 rounded-3xl p-10 flex flex-col items-center justify-center cursor-pointer hover:border-blue-500 hover:bg-blue-500/10 transition-all duration-300 group"
                onClick={() => fileInputRef.current?.click()}
              >
                <div className="p-4 bg-blue-500/10 rounded-full mb-4 group-hover:scale-110 transition-transform">
                  <UploadCloud size={40} className="text-blue-400" />
                </div>
                <p className="text-base text-white/80 font-medium text-center mb-1">Click to browse or drag file here</p>
                <p className="text-xs text-white/40 text-center mb-4">Supports images and videos</p>
              </div>
            ) : (
              <div className="flex flex-col gap-4">
                <div className="bg-white/5 border border-white/10 px-4 py-3 rounded-xl flex items-center justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="text-white/90 font-medium truncate text-sm">{file.name}</p>
                    <p className="text-white/50 text-xs mt-0.5">{formatSize(file.size)}</p>
                  </div>
                  <button
                    onClick={() => {
                      setFile(null);
                      setCompressedFile(null);
                      setOriginalDimensions(null);
                      setCompressionProgress(0);
                    }}
                    className="p-1 hover:bg-white/10 rounded-full transition-colors ml-4 text-white/60 hover:text-white"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="bg-white/5 border border-white/10 rounded-xl p-4 text-sm">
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
                      className="accent-blue-500 h-4 w-4"
                    />
                    <span className="text-white/90 font-medium">Optimize before upload</span>
                  </label>
                  <p className="text-white/40 text-xs mt-2">
                    Leave this off to upload the original file exactly as selected.
                  </p>
                </div>

                {shouldOptimize && file.type.startsWith('image/') && (
                  <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 text-sm">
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
                  <div className="bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 text-sm">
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
        ) : isCompressing ? (
          <div className="py-10 px-4 bg-white/5 border border-white/10 rounded-3xl flex flex-col items-center justify-center">
            <Loader2 size={48} className="text-blue-500 animate-spin mb-4" />
            <p className="text-white/90 font-medium text-lg">Compressing Video...</p>
            <p className="text-white/50 text-sm mt-1 mb-6">This may take a few moments.</p>
            <div className="w-full max-w-xs relative">
              <div className="flex justify-between text-xs mb-2">
                <span className="text-blue-400 font-bold">Progress</span>
                <span className="text-white/80">{compressionProgress}%</span>
              </div>
              <div className="w-full bg-black/50 rounded-full h-3 overflow-hidden border border-white/10 shadow-inner">
                <div className="bg-blue-500 h-full transition-all duration-300 relative" style={{ width: `${compressionProgress}%` }}>
                  <div className="absolute inset-0 bg-white/20 shimmer-effect"></div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-10 px-4 bg-white/5 border border-white/10 rounded-3xl">
            <div className="flex items-center justify-center mb-6">
              <div className="relative flex items-center justify-center">
                <Loader2 size={48} className="text-blue-500 animate-spin" />
                <span className="absolute text-xs font-bold">{progress}%</span>
              </div>
            </div>
            <div className="flex justify-between text-sm mb-3">
              <span className="text-white/70 truncate max-w-[200px]">{file?.name}</span>
              <span className="text-white/90 font-medium">{progress}% Uploaded</span>
            </div>
            <div className="w-full bg-black/50 rounded-full h-4 overflow-hidden border border-white/10 shadow-inner">
              <div className="bg-gradient-to-r from-blue-600 to-indigo-500 h-full transition-all duration-300 ease-out relative" style={{ width: `${progress}%` }}>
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
            onClick={handleUpload}
            disabled={!file || isUploading || isCompressing}
            className="px-8 py-3 bg-white text-black hover:bg-gray-200 rounded-xl text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-xl shadow-white/10 active:scale-95"
          >
            {isUploading ? 'Uploading...' : 'Confirm Upload'}
          </button>
        </div>
      </div>
    </div>
  );
}
