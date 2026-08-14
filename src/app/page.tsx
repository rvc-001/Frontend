'use client';

import React, { useEffect, useState } from 'react';
import { getBuckets } from '@/services/api';
import Gallery from '@/components/Gallery';
import UploadModal from '@/components/UploadModal';
import { Cloud, Upload, LayoutGrid } from 'lucide-react';

export default function Home() {
  const [selectedTab, setSelectedTab] = useState<'photos' | 'videos'>('photos');
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);


  return (
    <main className="min-h-screen bg-gradient-to-br from-[#09090b] via-[#12141d] to-[#09090b] text-white p-4 sm:p-8 md:p-12 font-sans selection:bg-blue-500/40 relative overflow-hidden">
      {/* Background ambient light effects */}
      <div className="absolute top-[-20%] left-[-10%] w-[50%] h-[50%] bg-blue-600/10 rounded-full blur-[120px] pointer-events-none"></div>
      <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] bg-purple-600/10 rounded-full blur-[120px] pointer-events-none"></div>

      <div className="max-w-7xl mx-auto relative z-10">
        <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-8 mb-12">
          <div>
            <div className="flex items-center gap-4 mb-3">
              <div className="p-3 bg-gradient-to-tr from-blue-600 to-purple-600 rounded-2xl shadow-lg shadow-blue-500/20">
                <Cloud className="text-white" size={32} />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-extrabold tracking-tight text-transparent bg-clip-text bg-gradient-to-r from-white to-white/70">
                  Media Hub
                </h1>
              </div>
            </div>
            <p className="text-white/50 text-sm md:text-base max-w-md leading-relaxed">
              Seamlessly manage, upload, and orchestrate your digital assets with our immersive media manager.
            </p>
          </div>
          
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            <div className="bg-white/5 p-1.5 rounded-2xl flex w-full sm:w-auto justify-center border border-white/10 backdrop-blur-md overflow-x-auto hide-scrollbar">
              <button
                onClick={() => setSelectedTab('photos')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 whitespace-nowrap px-5 py-2.5 rounded-xl text-sm font-medium transition-all duration-300 ${
                  selectedTab === 'photos' 
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/20 border border-blue-500/50' 
                    : 'text-white/50 hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <LayoutGrid size={16} /> Photos
              </button>
              <button
                onClick={() => setSelectedTab('videos')}
                className={`flex-1 sm:flex-none flex items-center justify-center gap-2 whitespace-nowrap px-5 py-2.5 rounded-xl text-sm font-medium transition-all duration-300 ${
                  selectedTab === 'videos' 
                    ? 'bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-lg shadow-blue-500/20 border border-blue-500/50' 
                    : 'text-white/50 hover:text-white hover:bg-white/5 border border-transparent'
                }`}
              >
                <LayoutGrid size={16} /> Videos
              </button>
            </div>
            <button 
              onClick={() => setIsUploadModalOpen(true)}
              className="flex items-center justify-center gap-2 bg-white text-black px-6 py-3 rounded-2xl font-bold hover:bg-gray-100 hover:scale-105 active:scale-95 transition-all duration-300 shadow-xl shadow-white/10"
            >
              <Upload size={18} />
              Upload
            </button>
          </div>
        </header>

        <div className="bg-white/5 border border-white/10 rounded-[2rem] p-6 md:p-8 backdrop-blur-xl shadow-2xl">
          <Gallery key={`${selectedTab}-${refreshKey}`} filter={selectedTab} />
        </div>

        {isUploadModalOpen && (
          <UploadModal 
            onClose={() => setIsUploadModalOpen(false)}
            onSuccess={() => {
              setIsUploadModalOpen(false);
              setRefreshKey(prev => prev + 1);
            }}
          />
        )}
      </div>
    </main>
  );
}
