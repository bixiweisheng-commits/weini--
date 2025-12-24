
import React, { useState } from 'react';
import { Shot } from '../types';

interface ShotCardProps {
  shot: Shot;
  onGenerate: (id: string, promptOverride?: string) => void;
  onAnalyze: (id: string) => void;
  onRemove: (id: string) => void;
  onUpdatePrompt: (id: string, field: 'zh' | 'en', val: string) => void;
}

export const ShotCard: React.FC<ShotCardProps> = ({ shot, onGenerate, onAnalyze, onRemove, onUpdatePrompt }) => {
  const [showOriginal, setShowOriginal] = useState(false);
  
  const copyToClipboard = (text?: string) => {
    if (text) {
      navigator.clipboard.writeText(text);
      // Optional: Add toast notification here
    }
  };

  const currentDisplayImage = showOriginal ? shot.originalGeneratedImageBase64 : (shot.generatedImageBase64 || shot.originalGeneratedImageBase64);

  return (
    <div className="bg-[#111]/60 backdrop-blur-xl rounded-[2.5rem] overflow-hidden border border-white/5 hover:border-blue-500/20 transition-all duration-500 group shot-card shadow-2xl relative">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 p-8">
        {/* LEFT: REFERENCE */}
        <div className="lg:col-span-3 space-y-5">
          <div className="flex justify-between items-center mb-1">
            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-white/30">Ref Frame</span>
            <div className="px-3 py-1 bg-white/5 rounded-full text-[9px] font-bold text-gray-500 border border-white/5">{shot.timestamp.toFixed(2)}s</div>
          </div>
          <div className="aspect-video bg-black rounded-3xl overflow-hidden border border-white/5 shadow-inner relative group/thumb cursor-zoom-in">
             <img src={shot.frameBase64} alt="参考帧" className="w-full h-full object-cover transition-transform duration-700 group-hover/thumb:scale-110" />
             <div className="absolute inset-0 bg-black/60 opacity-0 group-hover/thumb:opacity-100 transition-opacity flex items-center justify-center">
               <button onClick={() => onAnalyze(shot.id)} className="px-5 py-2 bg-white text-black text-[9px] font-black rounded-full uppercase shadow-2xl">Re-Analyze</button>
             </div>
          </div>
          <div className="flex gap-2 pt-2">
            <button onClick={() => onAnalyze(shot.id)} className="flex-grow py-3 bg-white/5 hover:bg-white/10 text-[9px] font-black text-gray-400 border border-white/5 rounded-2xl uppercase transition-all">刷新提示词</button>
            <button onClick={() => onRemove(shot.id)} className="px-4 py-3 bg-red-500/5 hover:bg-red-500/20 text-[9px] font-black text-red-500/40 hover:text-red-500 border border-red-500/10 rounded-2xl uppercase transition-all no-print">丢弃</button>
          </div>
        </div>

        {/* CENTER: PROMPTS */}
        <div className="lg:col-span-6 flex flex-col gap-6">
          <div className="flex items-center justify-between px-1">
             <div className="flex items-center gap-3">
                <span className="text-[9px] font-black uppercase text-blue-500 bg-blue-500/10 px-4 py-1.5 rounded-full border border-blue-500/10 tracking-widest shadow-lg shadow-blue-600/5">
                  Style: {shot.styleCategory || 'Pending Analysis'}
                </span>
             </div>
             <button onClick={() => copyToClipboard(shot.t2iPromptEn)} className="text-[9px] font-black text-white/20 hover:text-white uppercase transition-colors">Copy Prompt</button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-3">
              <label className="text-[9px] text-white/30 font-black uppercase tracking-widest px-2">Visual Logic (ZH)</label>
              <textarea 
                className="w-full h-28 text-[11px] text-white/70 bg-black/30 p-5 rounded-3xl border border-white/5 focus:border-blue-500/30 outline-none resize-none transition-all shadow-inner leading-relaxed"
                value={shot.t2iPromptZh || ''}
                placeholder="正在解析画面逻辑..."
                onChange={(e) => onUpdatePrompt(shot.id, 'zh', e.target.value)}
              />
            </div>
            <div className="space-y-3">
              <label className="text-[9px] text-white/30 font-black uppercase tracking-widest px-2">Prompt (EN)</label>
              <textarea 
                className="w-full h-28 text-[11px] text-white/40 bg-black/30 p-5 rounded-3xl border border-white/5 focus:border-blue-500/30 outline-none resize-none transition-all shadow-inner leading-relaxed italic"
                value={shot.t2iPromptEn || ''}
                placeholder="Waiting for synthesis..."
                onChange={(e) => onUpdatePrompt(shot.id, 'en', e.target.value)}
              />
            </div>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
             <div className="bg-blue-600/5 p-4 rounded-3xl border border-blue-600/10 backdrop-blur-md">
               <span className="text-[8px] text-blue-500/50 font-black block mb-2 uppercase tracking-widest">Camera Dynamics</span>
               <p className="text-[10px] text-blue-100/60 leading-tight font-medium">{shot.cameraPromptZh || '...'}</p>
             </div>
             <div className="bg-white/5 p-4 rounded-3xl border border-white/5 backdrop-blur-md">
               <span className="text-[8px] text-white/20 font-black block mb-2 uppercase tracking-widest">Logic Flow</span>
               <p className="text-[10px] text-white/40 leading-tight italic font-medium">{shot.cameraPromptEn || '...'}</p>
             </div>
          </div>
        </div>

        {/* RIGHT: OUTPUT */}
        <div className="lg:col-span-3 flex flex-col gap-5">
          <div className="flex justify-between items-center mb-1 px-1">
            <span className="text-[10px] font-black uppercase tracking-widest text-white/30">AI Mimic Result</span>
            {shot.originalGeneratedImageBase64 && (
              <label className="flex items-center gap-2 cursor-pointer group/toggle">
                <input type="checkbox" checked={showOriginal} onChange={(e) => setShowOriginal(e.target.checked)} className="w-3 h-3 rounded-full border-white/10 appearance-none bg-white/5 checked:bg-blue-600 transition-all cursor-pointer" />
                <span className="text-[9px] font-bold text-gray-500 group-hover:text-gray-300 transition-colors uppercase">Original</span>
              </label>
            )}
          </div>
          <div className="flex-grow aspect-video bg-black rounded-[2rem] overflow-hidden border border-white/5 relative group/mimic shadow-2xl">
            {currentDisplayImage ? (
              <img src={currentDisplayImage} alt="复刻结果" className="w-full h-full object-cover transition-transform duration-700 group-hover/mimic:scale-105" />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-[10px] text-gray-700 space-y-3">
                <div className={`w-8 h-8 border-2 border-white/5 border-t-blue-500/40 rounded-full ${shot.status === 'analyzing' ? 'animate-spin' : ''}`}></div>
                <span className="uppercase tracking-[0.2em] font-black">{shot.status === 'analyzing' ? 'Analyzing' : 'Ready'}</span>
              </div>
            )}
            
            {shot.status === 'generating' && (
              <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center">
                <div className="w-10 h-10 border-[3px] border-blue-600 border-t-transparent rounded-full animate-spin shadow-lg shadow-blue-600/20"></div>
                <span className="text-[9px] font-black uppercase text-blue-500 mt-4 animate-pulse tracking-widest">Synthesizing Asset</span>
              </div>
            )}
            
            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover/mimic:opacity-100 transition-opacity flex items-center justify-center pointer-events-none group-hover/mimic:pointer-events-auto">
               <button 
                  onClick={() => onGenerate(shot.id, shot.t2iPromptEn)}
                  className="px-6 py-2.5 bg-white text-black text-[9px] font-black rounded-full uppercase shadow-2xl transition-transform active:scale-95"
               >
                 {shot.originalGeneratedImageBase64 ? 'Refine Asset' : 'Begin Synthesis'}
               </button>
            </div>
          </div>
          
          <button 
            disabled={shot.status === 'generating' || !shot.t2iPromptEn}
            onClick={() => onGenerate(shot.id, shot.t2iPromptEn)}
            className={`w-full py-4 rounded-2xl text-[10px] font-black transition-all uppercase tracking-[0.3em] shadow-xl ${
              shot.originalGeneratedImageBase64 
              ? 'bg-blue-600/10 hover:bg-blue-600/20 border border-blue-600/30 text-blue-400' 
              : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/20'
            } disabled:opacity-20`}
          >
            {shot.originalGeneratedImageBase64 ? '重绘复刻画面' : '执行画面复刻'}
          </button>
        </div>
      </div>
    </div>
  );
};
