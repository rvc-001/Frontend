'use client';

import React, { useState, useRef } from 'react';
import { RefreshCw, X, Loader2 } from 'lucide-react';
import { getReplaceUrl, uploadToS3, confirmReplace } from '@/services/api';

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
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFile(e.target.files[0]);
      setError('');
    }
  };

  const handleReplace = async () => {
    if (!file) {
      setError('Please select a file.');
      return;
    }

    setIsUploading(true);
    setError('');

    try {
      const { url, temp_key } = await getReplaceUrl(bucket, originalKey, file.name, file.type);
      await uploadToS3(url, file, (p) => setProgress(p));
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
          <button onClick={onClose} className="p-2 hover:bg-white/10 rounded-full transition-colors bg-white/5 border border-white/10" disabled={isUploading}>
            <X size={20} />
          </button>
        </div>

        {!isUploading ? (
          <div 
            className="border-2 border-dashed border-white/20 bg-white/5 rounded-3xl p-10 flex flex-col items-center justify-center cursor-pointer hover:border-orange-500 hover:bg-orange-500/10 transition-all duration-300 group"
            onClick={() => fileInputRef.current?.click()}
          >
            <div className="p-4 bg-orange-500/10 rounded-full mb-4 group-hover:scale-110 transition-transform">
              <RefreshCw size={40} className="text-orange-400" />
            </div>
            <p className="text-base text-white/80 font-medium text-center mb-1">Select replacement file</p>
            <p className="text-xs text-white/40 text-center mb-4">Supports images and videos</p>
            
            {file && (
              <div className="mt-2 bg-orange-500/20 border border-orange-500/30 px-4 py-2 rounded-xl">
                <p className="text-orange-300 font-medium truncate max-w-[250px] text-sm">{file.name}</p>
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
            disabled={isUploading}
            className="px-6 py-3 rounded-xl text-sm font-medium hover:bg-white/10 transition-colors disabled:opacity-50"
          >
            Cancel
          </button>
          <button 
            onClick={handleReplace}
            disabled={!file || isUploading}
            className="px-8 py-3 bg-gradient-to-r from-orange-500 to-orange-600 hover:from-orange-400 hover:to-orange-500 text-white rounded-xl text-sm font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-xl shadow-orange-500/20 active:scale-95"
          >
            {isUploading ? 'Replacing...' : 'Confirm Replace'}
          </button>
        </div>
      </div>
    </div>
  );
}
