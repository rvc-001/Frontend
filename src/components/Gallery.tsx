'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { getGallery, deleteItem, getMetadata, updateMetadata } from '@/services/api';
import { RefreshCcw, HardDrive, Trash2, Calendar, HardDrive as HardDriveIcon, X, Maximize2, ImageOff, Film, Image as ImageIcon, Search, SlidersHorizontal, ArrowUpDown, Loader2, Download } from 'lucide-react';
import ReplaceModal from './ReplaceModal';

interface GalleryProps {
  filter: 'photos' | 'videos';
}

const formatLocalDateInput = (date: Date) => {
  const year = date.getFullYear();
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${year}-${month}-${day}`;
};

export default function Gallery({ filter }: GalleryProps) {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [nextToken, setNextToken] = useState<string | null>(null);
  
  const [replaceTarget, setReplaceTarget] = useState<any | null>(null);
  const [viewTarget, setViewTarget] = useState<any | null>(null);
  const [viewResolution, setViewResolution] = useState<string | null>(null);

  // Search & Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFormat, setSelectedFormat] = useState('all');
  const [sortBy, setSortBy] = useState<'newest' | 'oldest' | 'size-desc' | 'size-asc'>('newest');

  // Metadata / Attribute Management State
  const [altText, setAltText] = useState('');
  const [tags, setTags] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [loadingMetadata, setLoadingMetadata] = useState(false);
  const [savingMetadata, setSavingMetadata] = useState(false);
  const [isEditingMetadata, setIsEditingMetadata] = useState(false);
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const tomorrowDate = formatLocalDateInput(tomorrow);

  // Fetch metadata when viewing an item
  useEffect(() => {
    if (viewTarget) {
      setAltText('');
      setTags('');
      setExpiryDate('');
      setIsEditingMetadata(false);
      if (!viewResolution) setViewResolution(null); // Reset resolution on new item (will be set by onLoad)
      
      const fetchMetadata = async () => {
        setLoadingMetadata(true);
        try {
          const meta = await getMetadata(viewTarget.bucket, viewTarget.key);
          setAltText(meta.alt_text || '');
          setTags(meta.tags || '');
          setExpiryDate(meta.expiry_date || '');
        } catch (err) {
          console.error("Failed to load metadata", err);
        } finally {
          setLoadingMetadata(false);
        }
      };
      fetchMetadata();
    }
  }, [viewTarget]);

  const handleSaveMetadata = async () => {
    if (!viewTarget) return;
    if (expiryDate && expiryDate <= formatLocalDateInput(new Date())) {
      alert('Expiry date must be after today.');
      return;
    }
    setSavingMetadata(true);
    try {
      await updateMetadata(viewTarget.bucket, viewTarget.key, altText, tags, expiryDate, viewTarget.url);
      setIsEditingMetadata(false);
      // Update local state item
      setItems(prev => prev.map(item => {
        if (item.key === viewTarget.key && item.bucket === viewTarget.bucket) {
          return { ...item, alt_text: altText, tags: tags, expiry_date: expiryDate };
        }
        return item;
      }));
      // Update viewTarget state
      setViewTarget((prev: any) => prev ? { ...prev, alt_text: altText, tags: tags, expiry_date: expiryDate } : null);
    } catch (err) {
      alert("Failed to update metadata");
    } finally {
      setSavingMetadata(false);
    }
  };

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

  const handleDownload = async (url: string, filename: string) => {
    try {
      const response = await fetch(url, { mode: 'cors' });
      const blob = await response.blob();
      const blobUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(blobUrl);
    } catch (err) {
      console.error("Failed to download file", err);
      window.open(url, '_blank');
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

  // Extract unique format extensions from current items dynamically
  const availableFormats = Array.from(
    new Set(
      filteredItems
        .map(item => item.key.split('.').pop()?.toLowerCase())
        .filter(ext => ext && ext.length <= 4)
    )
  ).sort();

  // Apply search query, file format filter, and sorting
  const searchedAndSortedItems = filteredItems
    .filter(item => {
      const displayName = formatFilename(item.key);
      const matchesSearch = displayName.toLowerCase().includes(searchQuery.toLowerCase()) || 
                            item.key.toLowerCase().includes(searchQuery.toLowerCase());
      
      const ext = item.key.split('.').pop()?.toLowerCase() || '';
      const matchesFormat = selectedFormat === 'all' || ext === selectedFormat;
      
      return matchesSearch && matchesFormat;
    })
    .sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.last_modified).getTime() - new Date(a.last_modified).getTime();
      }
      if (sortBy === 'oldest') {
        return new Date(a.last_modified).getTime() - new Date(b.last_modified).getTime();
      }
      if (sortBy === 'size-desc') {
        return b.size - a.size;
      }
      if (sortBy === 'size-asc') {
        return a.size - b.size;
      }
      return 0;
    });

  return (
    <div className="relative">
      {error && (
        <div className="p-4 bg-red-500/10 border border-red-500/30 text-red-400 rounded-xl mb-6 flex items-center justify-center backdrop-blur-md">
          {error}
        </div>
      )}

      {/* Search & Filter Bar */}
      {!error && (items.length > 0 || searchQuery || selectedFormat !== 'all') && (
        <div className="flex flex-col md:flex-row gap-4 mb-8 bg-white/5 p-4 rounded-[20px] border border-white/10 backdrop-blur-md">
          {/* Search Field */}
          <div className="relative flex-1">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-white/40" />
            <input
              type="text"
              placeholder={`Search ${filter}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-11 pr-10 py-3 bg-black/40 border border-white/10 rounded-xl text-sm text-white placeholder-white/30 focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/50 focus:outline-none transition-all"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
              >
                <X size={16} />
              </button>
            )}
          </div>

          <div className="flex flex-wrap sm:flex-nowrap gap-3">
            {/* Format Dropdown */}
            <div className="relative flex-1 sm:flex-initial min-w-[140px]">
              <SlidersHorizontal size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
              <select
                value={selectedFormat}
                onChange={(e) => setSelectedFormat(e.target.value)}
                className="w-full pl-9 pr-8 py-3 bg-black/40 border border-white/10 rounded-xl text-sm text-white/80 appearance-none focus:border-blue-500/50 focus:outline-none cursor-pointer hover:bg-black/60 transition-colors"
              >
                <option value="all">All Formats</option>
                {availableFormats.map(ext => (
                  <option key={ext} value={ext}>{ext.toUpperCase()}</option>
                ))}
              </select>
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none border-l-[4px] border-r-[4px] border-t-[4px] border-transparent border-t-white/40 w-0 h-0"></div>
            </div>

            {/* Sorting Dropdown */}
            <div className="relative flex-1 sm:flex-initial min-w-[160px]">
              <ArrowUpDown size={14} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-white/40 pointer-events-none" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as any)}
                className="w-full pl-9 pr-8 py-3 bg-black/40 border border-white/10 rounded-xl text-sm text-white/80 appearance-none focus:border-blue-500/50 focus:outline-none cursor-pointer hover:bg-black/60 transition-colors"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="size-desc">Largest Size</option>
                <option value="size-asc">Smallest Size</option>
              </select>
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none border-l-[4px] border-r-[4px] border-t-[4px] border-transparent border-t-white/40 w-0 h-0"></div>
            </div>
          </div>
        </div>
      )}
      
      {filteredItems.length === 0 && !loading && !error && (
        <div className="flex flex-col items-center justify-center p-16 rounded-3xl border-2 border-dashed border-white/5 bg-white/5">
          <ImageOff size={56} className="text-white/20 mb-6 drop-shadow-lg" />
          <p className="text-white/60 text-lg font-medium">No {filter} found</p>
          <p className="text-white/30 text-sm mt-2">Upload some media to get started.</p>
        </div>
      )}

      {filteredItems.length > 0 && searchedAndSortedItems.length === 0 && !loading && !error && (
        <div className="flex flex-col items-center justify-center p-16 rounded-3xl border-2 border-dashed border-white/5 bg-white/5">
          <ImageOff size={56} className="text-white/20 mb-6 drop-shadow-lg" />
          <p className="text-white/60 text-lg font-medium">No matches found</p>
          <p className="text-white/30 text-sm mt-2">Try adjusting your search query or format filter.</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
        {searchedAndSortedItems.map((item) => {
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

      {nextToken && !loading && searchedAndSortedItems.length > 0 && (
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
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 sm:p-8 backdrop-blur-md" onClick={() => setViewTarget(null)}>
          <div className="relative w-full max-w-5xl max-h-full flex flex-col items-center" onClick={e => e.stopPropagation()}>
            <button onClick={() => setViewTarget(null)} className="absolute -top-12 right-0 text-white/50 hover:text-white p-2">
              <X size={24} />
            </button>
            
            <div className="w-full bg-black/50 rounded-2xl overflow-hidden flex items-center justify-center min-h-[30vh] max-h-[70vh] border border-white/10 shadow-2xl">
              {isVideoFile(viewTarget.key) ? (
                <video 
                  src={viewTarget.url} 
                  crossOrigin="anonymous" 
                  controls 
                  autoPlay 
                  className="max-w-full max-h-[70vh] object-contain" 
                  onLoadedMetadata={(e) => {
                    const vid = e.target as HTMLVideoElement;
                    setViewResolution(`${vid.videoWidth}x${vid.videoHeight}`);
                  }}
                />
              ) : (
                <img 
                  src={viewTarget.url} 
                  crossOrigin="anonymous" 
                  alt={viewTarget.key} 
                  className="max-w-full max-h-[70vh] object-contain" 
                  onLoad={(e) => {
                    const img = e.target as HTMLImageElement;
                    setViewResolution(`${img.naturalWidth}x${img.naturalHeight}`);
                  }}
                />
              )}
            </div>
            
            {/* Metadata and Actions Section */}
            <div className="w-full mt-4 bg-white/5 border border-white/10 rounded-2xl shadow-xl overflow-hidden flex flex-col md:flex-row gap-6 p-6">
              
              {/* Left Column: Asset Info & Metadata */}
              <div className="flex-1 flex flex-col gap-4 min-w-0">
                <div>
                  <p className="text-white font-bold text-lg truncate mb-1" title={viewTarget.key}>{formatFilename(viewTarget.key)}</p>
                  <p className="text-white/40 text-xs flex flex-wrap items-center gap-3 mt-1">
                    <span className="flex items-center gap-1.5"><HardDriveIcon size={12}/> {formatSize(viewTarget.size)}</span>
                    <span className="flex items-center gap-1.5"><Calendar size={12}/> {new Date(viewTarget.last_modified).toLocaleDateString()}</span>
                    {viewResolution && (
                      <span className="flex items-center gap-1.5 text-blue-400 bg-blue-500/10 px-1.5 py-0.5 rounded"><Maximize2 size={12}/> {viewResolution}</span>
                    )}
                  </p>
                </div>

                {/* Metadata Fields */}
                <div className="border-t border-white/5 pt-4 flex flex-col gap-3">
                  {loadingMetadata ? (
                    <div className="flex items-center gap-2 text-white/40 text-sm py-2">
                      <Loader2 size={16} className="animate-spin text-blue-400" />
                      Loading attributes...
                    </div>
                  ) : isEditingMetadata ? (
                    <div className="flex flex-col gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-white/50 uppercase tracking-wider block mb-1">Alt Text (Description)</label>
                        <input 
                          type="text" 
                          value={altText}
                          onChange={e => setAltText(e.target.value)}
                          placeholder="Describe this asset for accessibility..."
                          className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/20 focus:border-blue-500/50 focus:outline-none"
                        />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-white/50 uppercase tracking-wider block mb-1">Tags (Comma-separated)</label>
                          <input 
                            type="text" 
                            value={tags}
                            onChange={e => setTags(e.target.value)}
                            placeholder="e.g. travel, nature, summer"
                            className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/20 focus:border-blue-500/50 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-white/50 uppercase tracking-wider block mb-1">Expiry Date</label>
                        <input 
                          type="date" 
                          value={expiryDate}
                          onChange={e => setExpiryDate(e.target.value)}
                          min={tomorrowDate}
                          className="w-full bg-black/40 border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white focus:border-blue-500/50 focus:outline-none cursor-pointer"
                        />
                      </div>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3.5 text-sm">
                      <div>
                        <span className="text-[11px] font-bold text-white/40 uppercase tracking-wider block mb-1">Alt Text (Description)</span>
                        <p className="text-white/80 italic">{altText || "No description set"}</p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                          <span className="text-[11px] font-bold text-white/40 uppercase tracking-wider block mb-1">Tags</span>
                          {tags ? (
                            <div className="flex flex-wrap gap-1.5 mt-1">
                              {tags.split(',').map((t, idx) => {
                                const trimT = t.trim();
                                if (!trimT) return null;
                                return (
                                  <span key={idx} className="text-[10px] font-bold bg-blue-500/10 text-blue-400 border border-blue-500/20 px-2 py-0.5 rounded-full uppercase tracking-wider">
                                    {trimT}
                                  </span>
                                );
                              })}
                            </div>
                          ) : (
                            <p className="text-white/40 text-xs mt-1">No tags set</p>
                          )}
                        </div>
                        <div>
                          <span className="text-[11px] font-bold text-white/40 uppercase tracking-wider block mb-1">Expiry Date</span>
                          <p className={`font-semibold mt-0.5 ${expiryDate ? 'text-orange-400' : 'text-white/40'}`}>
                            {expiryDate ? new Date(expiryDate).toLocaleDateString() : "Never"}
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Right Column: Actions */}
              <div className="md:w-64 flex flex-col justify-end gap-3 border-t md:border-t-0 md:border-l border-white/5 pt-4 md:pt-0 md:pl-6">
                
                {isEditingMetadata ? (
                  <>
                    <button 
                      onClick={handleSaveMetadata}
                      disabled={savingMetadata}
                      className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:bg-blue-600/50 text-white rounded-xl transition-colors font-bold shadow-lg shadow-blue-600/10 text-sm"
                    >
                      {savingMetadata ? <Loader2 size={16} className="animate-spin" /> : null}
                      Save Changes
                    </button>
                    <button 
                      onClick={() => setIsEditingMetadata(false)}
                      disabled={savingMetadata}
                      className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-white/5 hover:bg-white/10 text-white rounded-xl transition-colors font-semibold text-sm border border-white/10"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <>
                    <button 
                      onClick={() => setIsEditingMetadata(true)}
                      className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-white/10 hover:bg-white hover:text-black text-white rounded-xl transition-colors font-bold text-sm shadow-md"
                    >
                      Edit Metadata
                    </button>
                    <button 
                      onClick={() => handleDownload(viewTarget.url, formatFilename(viewTarget.key))}
                      className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-500/10 hover:bg-blue-500/20 text-blue-400 hover:text-blue-300 rounded-xl transition-colors font-medium text-sm border border-blue-500/10"
                    >
                      <Download size={16} /> Download Asset
                    </button>
                    <button 
                      onClick={() => {
                        setViewTarget(null);
                        setReplaceTarget(viewTarget);
                      }}
                      className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-white/5 hover:bg-white/10 text-white/80 hover:text-white rounded-xl transition-colors font-medium text-sm border border-white/5"
                    >
                      <RefreshCcw size={16} /> Replace Asset
                    </button>
                    <button 
                      onClick={() => {
                        handleDelete(viewTarget.bucket, viewTarget.key);
                        setViewTarget(null);
                      }}
                      className="w-full flex items-center justify-center gap-2 px-5 py-2.5 bg-red-500/10 hover:bg-red-500/20 text-red-400 hover:text-red-300 rounded-xl transition-colors font-bold text-sm border border-red-500/10"
                    >
                      <Trash2 size={16} /> Delete Asset
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
