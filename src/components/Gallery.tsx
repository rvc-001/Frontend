'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getGallery, deleteItem } from '@/services/api';
import { RefreshCcw, HardDrive, Trash2, Calendar, HardDrive as HardDriveIcon, X, Maximize2, ImageOff, Film, Image as ImageIcon } from 'lucide-react';
import ReplaceModal from './ReplaceModal';

interface GalleryProps {
  filter: 'photos' | 'videos';
}

export default function Gallery({ filter }: GalleryProps) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nextToken, setNextToken] = useState<string | null>(null);
  
  const [replaceTarget, setReplaceTarget] = useState<any | null>(null);
  const [viewTarget, setViewTarget] = useState<any | null>(null);

  const fetchGallery = async (token?: string) => {
    setLoading(true);
    setError('');
    try {
      const data = await getGallery(null, token);
      if (token) {
        setItems(prev => [...prev, ...data.objects]);
      } else {
        setItems(data.objects);
      }
      setNextToken(data.next_token);
    } catch (err) {
      setError('Failed to load gallery items.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchGallery();
  }, []);

  const handleDelete = async (itemBucket: string, itemKey: string) => {
    if (window.confirm('Are you sure you want to delete this file?')) {
      try {
        await deleteItem(itemBucket, itemKey);
        setItems(prev => prev.filter(item => item.key !== itemKey || item.bucket !== itemBucket));
      } catch (err) {
        setError('Failed to delete the item.');
      }
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const isVideoFile = (key: string) => {
    const ext = key.split('.').pop()?.toLowerCase() || '';
    return ['mp4', 'webm', 'ogg', 'mov', 'avi', 'm4v'].includes(ext);
  };

  const isImageFile = (key: string) => {
    const ext = key.split('.').pop()?.toLowerCase() || '';
    return ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'tiff'].includes(ext);
  };

  const formatFilename = (key: string) => {
    const name = key.split('/').pop() || key;
    // Attempt to strip long UUID or timestamp prefixes if they exist (e.g. 32char hex + _)
    const parts = name.split('_');
    if (parts.length > 1 && parts[0].length >= 13) {
      return parts.slice(1).join('_');
    }
    const dashParts = name.split('-');
    if (dashParts.length > 1 && dashParts[0].length >= 13 && !isNaN(Number(dashParts[0]))) {
      return dashParts.slice(1).join('-');
    }
    return name;
  };

  const filteredItems = items.filter(item => {
    const isVideo = isVideoFile(item.key);
    const isImage = isImageFile(item.key);
    if (!isVideo && !isImage) return false; // strictly hide non-media assets
    if (filter === 'videos' && !isVideo) return false;
    if (filter === 'photos' && !isImage) return false;
    return true;
  });

  return (
    <div className="relative">
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl mb-6 flex items-center justify-center backdrop-blur-md">
          {error}
        </div>
      )}
      
      {filteredItems.length === 0 && !loading && !error && (
        <div className="flex flex-col items-center justify-center p-16 rounded-3xl border-2 border-dashed border-white/5 bg-white/5">
          <ImageOff size={56} className="text-white/20 mb-6 drop-shadow-lg" />
          <p className="text-white/60 text-lg font-medium">No {filter} found</p>
          <p className="text-white/30 text-sm mt-2">Upload some media to get started.</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {filteredItems.map((item) => {
          const isVideo = isVideoFile(item.key);
          const displayName = formatFilename(item.key);
          return (
            <div 
              key={item.key} 
              onClick={() => setViewTarget(item)}
              className="group relative bg-[#1a1c23] border border-white/5 rounded-[24px] overflow-hidden hover:border-blue-500/30 hover:-translate-y-1 transition-all duration-300 shadow-xl hover:shadow-2xl hover:shadow-blue-500/10 flex flex-col cursor-pointer"
            >
              <div className="aspect-[4/3] bg-black/80 relative flex items-center justify-center overflow-hidden">
                {isVideo ? (
                  <video src={item.url} crossOrigin="anonymous" className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-all duration-700 group-hover:scale-105" preload="metadata" />
                ) : (
                  <img src={item.url} crossOrigin="anonymous" alt={displayName} className="w-full h-full object-cover opacity-80 group-hover:opacity-100 transition-all duration-700 group-hover:scale-105" loading="lazy" />
                )}
                
                {/* Badge */}
                <div className="absolute top-3 right-3 bg-black/60 backdrop-blur-md p-1.5 rounded-lg border border-white/10 text-white/80 z-10">
                  {isVideo ? <Film size={14} /> : <ImageIcon size={14} />}
                </div>
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between bg-gradient-to-b from-transparent to-black/20">
                <div>
                  <h3 className="text-white/90 font-semibold text-sm mb-2 line-clamp-2 leading-tight" title={item.key}>
                    {displayName}
                  </h3>
                </div>
                <div className="flex justify-between items-center mt-3 pt-3 border-t border-white/5">
                  <div className="flex items-center text-white/40 text-[11px] gap-1.5 font-medium">
                    <Calendar size={12} />
                    <span>{new Date(item.last_modified).toLocaleDateString()}</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] font-bold text-blue-400 bg-blue-500/10 px-2 py-1 rounded-md">
                    {formatSize(item.size)}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {loading && (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6 mt-6">
          {[1, 2, 3, 4, 5, 6, 7, 8].map(i => (
            <div key={i} className="bg-white/5 border border-white/10 rounded-3xl overflow-hidden flex flex-col animate-pulse">
              <div className="aspect-video bg-white/5 relative"></div>
              <div className="p-5 flex-1 flex flex-col justify-between">
                <div>
                  <div className="h-4 bg-white/10 rounded-md w-3/4 mb-3"></div>
                  <div className="h-3 bg-white/10 rounded-md w-1/3"></div>
                </div>
                <div className="flex justify-between items-center mt-6">
                  <div className="h-5 bg-white/10 rounded-lg w-1/4"></div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {nextToken && !loading && filteredItems.length > 0 && (
        <div className="flex justify-center mt-12">
          <button 
            onClick={() => fetchGallery(nextToken)}
            className="px-8 py-3 bg-white/5 hover:bg-white/10 border border-white/10 text-white rounded-2xl text-sm font-bold transition-all hover:scale-105 active:scale-95 shadow-lg backdrop-blur-sm"
          >
            Load More Assets
          </button>
        </div>
      )}

      {replaceTarget && (
        <ReplaceModal 
          bucket={replaceTarget.bucket} 
          originalKey={replaceTarget.key} 
          onClose={() => setReplaceTarget(null)}
          onSuccess={() => {
            setReplaceTarget(null);
            fetchGallery();
          }}
        />
      )}

      {viewTarget && typeof document !== 'undefined' && createPortal(
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4 sm:p-8 backdrop-blur-xl" onClick={() => setViewTarget(null)}>
          <div className="relative w-full max-w-5xl max-h-full flex flex-col items-center" onClick={e => e.stopPropagation()}>
            <button onClick={() => setViewTarget(null)} className="absolute -top-12 right-0 text-white/50 hover:text-white p-2">
              <X size={24} />
            </button>
            
            <div className="w-full bg-black/50 rounded-2xl overflow-hidden flex items-center justify-center min-h-[30vh] max-h-[70vh] border border-white/10 shadow-2xl">
              {isVideoFile(viewTarget.key) ? (
                <video src={viewTarget.url} crossOrigin="anonymous" controls autoPlay className="max-w-full max-h-[70vh] object-contain" />
              ) : (
                <img src={viewTarget.url} crossOrigin="anonymous" alt={viewTarget.key} className="max-w-full max-h-[70vh] object-contain" />
              )}
            </div>
            
            <div className="w-full mt-4 flex flex-col sm:flex-row items-start sm:items-center justify-between bg-white/5 p-4 sm:p-6 rounded-2xl border border-white/10 shadow-xl gap-4">
              <div className="flex-1 truncate pr-4">
                <p className="text-white font-bold text-lg truncate mb-1">{viewTarget.key}</p>
                <p className="text-white/40 text-sm flex items-center gap-3">
                  <span className="flex items-center gap-1.5"><HardDriveIcon size={14}/> {formatSize(viewTarget.size)}</span>
                  <span className="flex items-center gap-1.5"><Calendar size={14}/> {new Date(viewTarget.last_modified).toLocaleDateString()}</span>
                </p>
              </div>
              <div className="flex items-center gap-3 w-full sm:w-auto">
                <button 
                  onClick={() => {
                    setViewTarget(null);
                    setReplaceTarget(viewTarget);
                  }}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-white/10 hover:bg-white hover:text-black text-white rounded-xl transition-colors font-medium shadow-lg"
                >
                  <RefreshCcw size={18} /> Replace
                </button>
                <button 
                  onClick={() => {
                    handleDelete(viewTarget.bucket, viewTarget.key);
                    setViewTarget(null);
                  }}
                  className="flex-1 sm:flex-none flex items-center justify-center gap-2 px-5 py-2.5 bg-red-500/80 hover:bg-red-500 text-white rounded-xl transition-colors font-medium shadow-lg"
                >
                  <Trash2 size={18} /> Delete
                </button>
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
