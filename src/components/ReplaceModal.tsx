'use client';

import React, { useState, useRef } from 'react';
import { UploadCloud, X, Loader2, RefreshCcw, Check } from 'lucide-react';
import { getReplaceUrl, confirmReplace, uploadToS3 } from '@/services/api';
import { compressImage, formatSize } from '@/utils/imageCompression';
import { compressVideo } from '@/utils/videoCompression';

interface ReplaceModalProps {
  bucket: string;
  originalKey: string;
  onClose: () => void;
  onSuccess: () => void;
}

export default function ReplaceModal({ bucket, originalKey, onClose, onSuccess }: ReplaceModalProps) {
  const [file, setFile] = useState<File | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [isCompressing, setIsCompressing] = useState(false);
  const [compressionProgress, setCompressionProgress] = useState(0);
  const [compressedFile, setCompressedFile] = useState<File | null>(null);
  const [shouldOptimize, setShouldOptimize] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const selectedFile = e.target.files[0];
      setFile(selectedFile);
      setCompressedFile(null);
      setError('');
      
      if (selectedFile.type.startsWith('image/')) {
        try {
          const optimized = await compressImage(selectedFile);
          if (optimized.size < selectedFile.size || optimized.type !== selectedFile.type) {
            setCompressedFile(optimized);
          }
        } catch (err) {
          console.error("Compression failed", err);
        }
      } else if (selectedFile.type.startsWith('video/')) {
        try {
          setIsCompressing(true);
          const optimized = await compressVideo(selectedFile, (p) => setCompressionProgress(p));
          if (optimized.size < selectedFile.size || optimized.type !== selectedFile.type) {
            setCompressedFile(optimized);
          }
        } catch (err) {
          console.error("Video compression failed", err);
        } finally {
          setIsCompressing(false);
          setCompressionProgress(0);
        }
      }
    }
  };

  const handleReplace = async () => {
    if (!file) {
      setError('Please select a file.');
      return;
    }

    setIsUploading(true);
    setError('');

    const fileToUpload = (shouldOptimize && compressedFile) ? compressedFile : file;

    try {
      const { url, temp_key } = await getReplaceUrl(bucket, originalKey, fileToUpload.name, fileToUpload.type);
      await uploadToS3(url, fileToUpload, (p) => setProgress(p));
      await confirmReplace(bucket, originalKey, temp_key);
      onSuccess();
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Replacement failed');
      setIsUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-md">
      <div className="bg-[#12141d]/90 p-8 rounded-[2rem] w-full max-w-lg border border-white/10 shadow-[0_0_50px_rgba(0,0,0,0.5)] text-white backdrop-blur-xl transform transition-all">
        <div className="flex justify-between items-center mb-6">
          <div>
            <h2 className="text-2xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-orange-300 to-orange-500">
              Replace Asset
            </h2>
            <p className="text-white/40 text-sm mt-1 truncate max-w-[300px]">Replacing <span className="text-white/80">{originalKey}</span></p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors bg-white/5 border border-white/10" disabled={isUploading || isCompressing}>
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
            
            {isCompressing && (
              <div className="mt-4 w-full bg-white/5 border border-white/10 px-4 py-6 rounded-xl flex flex-col items-center justify-center">
                <Loader2 size={32} className="text-blue-500 animate-spin mb-3" />
                <p className="text-white/80 font-medium text-sm">Compressing Video...</p>
                <p className="text-white/40 text-xs mt-1">This may take a few moments. {compressionProgress}%</p>
                <div className="w-full bg-black/50 rounded-full h-2 mt-4 overflow-hidden border border-white/10 shadow-inner">
                  <div 
                    className="bg-blue-500 h-full transition-all duration-300" 
                    style={{ width: `${compressionProgress}%` }}
                  ></div>
                </div>
              </div>
            )}
            
            {file && !isCompressing && (
              <div className="mt-4 w-full">
                <div className="bg-white/5 border border-white/10 px-4 py-3 rounded-xl flex items-center justify-between">
                  <p className="text-white/90 font-medium truncate text-sm">{file.name}</p>
                  <p className="text-white/50 text-xs ml-4 whitespace-nowrap">{formatSize(file.size)}</p>
                </div>
                
                {compressedFile && (
                  <div className="mt-4 bg-blue-500/10 border border-blue-500/30 rounded-xl p-4 text-sm relative overflow-hidden" onClick={(e) => e.stopPropagation()}>
                    <div className="absolute top-0 right-0 p-2 bg-blue-500/20 rounded-bl-xl text-blue-400">
                      <Check size={14} />
                    </div>
                    <label className="flex items-start gap-3 cursor-pointer group">
                      <div className="mt-0.5 relative flex items-center justify-center">
                        <input 
                          type="checkbox" 
                          checked={shouldOptimize} 
                          onChange={(e) => setShouldOptimize(e.target.checked)}
                          className="peer appearance-none w-5 h-5 border-2 border-blue-500/50 rounded bg-transparent checked:bg-blue-500 checked:border-blue-500 transition-colors cursor-pointer"
                        />
                        <Check size={14} className="absolute text-white opacity-0 peer-checked:opacity-100 pointer-events-none" />
                      </div>
                      <div className="flex-1">
                        <p className="text-white/90 font-medium group-hover:text-white transition-colors">Optimize Image (Recommended)</p>
                        <p className="text-blue-300/80 text-xs mt-1 leading-relaxed">
                          Downsizes resolution and changes format to WebP to save space and speed up fetching.
                        </p>
                        <div className="flex items-center gap-2 mt-2 text-xs">
                          <span className="text-white/40 line-through decoration-red-500/50">{formatSize(file.size)}</span>
                          <span className="text-white/30">→</span>
                          <span className="text-green-400 font-bold bg-green-500/10 px-1.5 py-0.5 rounded">{formatSize(compressedFile.size)}</span>
                        </div>
                      </div>
                    </label>
                  </div>
                )}
              </div>
            )}
            
            <input 
              type="file" 
              ref={fileInputRef} 
              className="hidden" 
              onChange={handleFileChange}
              accept="image/*,video/*" 
            />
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
            <span className="bg-red-500/20 p-1 rounded-full"><X size={14} /></span>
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
