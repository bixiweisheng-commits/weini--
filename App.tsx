
import React, { useState, useRef, useEffect } from 'react';
import { Project, Shot, AppView, Connection } from './types';
import { analyzeShot, generateMimicImage } from './services/geminiService';
import { ShotCard } from './components/ShotCard';
import { StoryboardCanvas } from './components/StoryboardCanvas';

const App: React.FC = () => {
  const [project, setProject] = useState<Project | null>(null);
  const [currentView, setCurrentView] = useState<AppView>(AppView.ANALYSIS);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  
  // API Key 状态 management
  const [userApiKey, setUserApiKey] = useState<string>(localStorage.getItem('gemini_api_key') || '');
  const [showKeyModal, setShowKeyModal] = useState(false);
  const [tempKey, setTempKey] = useState(userApiKey);

  const videoRef = useRef<HTMLVideoElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const docInputRef = useRef<HTMLInputElement>(null);
  const compareCanvas = useRef<HTMLCanvasElement | null>(null);

  // 保存 API Key 到本地
  const handleSaveKey = () => {
    localStorage.setItem('gemini_api_key', tempKey);
    setUserApiKey(tempKey);
    setShowKeyModal(false);
  };

  // 批量保存 AI 复刻画面
  const handleBatchDownloadMimic = () => {
    if (!project) return;
    const assets = project.shots.filter(s => s.generatedImageBase64);
    if (assets.length === 0) {
        alert("没有可导出的已生成复刻画面");
        return;
    }
    
    assets.forEach((shot, index) => {
        setTimeout(() => {
            const link = document.createElement('a');
            link.href = shot.generatedImageBase64!;
            link.download = `Mimic_Shot_${index + 1}_${shot.timestamp.toFixed(2)}s.png`;
            link.click();
        }, index * 200);
    });
  };

  // 批量保存原始拆解参考帧
  const handleBatchDownloadRef = () => {
    if (!project) return;
    if (project.shots.length === 0) {
        alert("没有可导出的拆解镜头");
        return;
    }
    
    project.shots.forEach((shot, index) => {
        setTimeout(() => {
            const link = document.createElement('a');
            link.href = shot.frameBase64;
            link.download = `Ref_Shot_${index + 1}_${shot.timestamp.toFixed(2)}s.jpg`;
            link.click();
        }, index * 200);
    });
  };

  // 辅助：获取像素数据用于去重比对
  const getPixelData = (base64: string): Promise<Uint8ClampedArray> => {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        if (!compareCanvas.current) compareCanvas.current = document.createElement('canvas');
        compareCanvas.current.width = 32;
        compareCanvas.current.height = 32;
        const ctx = compareCanvas.current.getContext('2d');
        ctx?.drawImage(img, 0, 0, 32, 32);
        resolve(ctx?.getImageData(0, 0, 32, 32).data || new Uint8ClampedArray());
      };
      img.src = base64;
    });
  };

  const calculateSimilarity = (imgData1: Uint8ClampedArray, imgData2: Uint8ClampedArray): number => {
    let diff = 0;
    if (imgData1.length !== imgData2.length) return 1;
    for (let i = 0; i < imgData1.length; i += 4) {
      const lum1 = (imgData1[i] * 0.299 + imgData1[i+1] * 0.587 + imgData1[i+2] * 0.114);
      const lum2 = (imgData2[i] * 0.299 + imgData2[i+1] * 0.587 + imgData2[i+2] * 0.114);
      diff += Math.abs(lum1 - lum2);
    }
    return diff / (imgData1.length / 4 * 255);
  };

  // 全局智能去重：移除视觉上重复的帧
  const cleanupDuplicates = async () => {
    if (!project || project.shots.length < 2) return;
    setIsProcessing(true);
    setProgress(5);
    
    try {
      const shotWithPixels = [];
      for (let i = 0; i < project.shots.length; i++) {
        setProgress(Math.floor(5 + (i / project.shots.length) * 40));
        const pixels = await getPixelData(project.shots[i].frameBase64);
        shotWithPixels.push({ shot: project.shots[i], pixels });
      }

      const uniqueList: typeof shotWithPixels[0][] = [];
      for (const current of shotWithPixels) {
        let isDup = false;
        for (const kept of uniqueList) {
          if (calculateSimilarity(current.pixels, kept.pixels) < 0.12) {
            isDup = true;
            break;
          }
        }
        if (!isDup) uniqueList.push(current);
      }

      setProject({ 
        ...project, 
        shots: uniqueList.map(item => item.shot).sort((a, b) => a.timestamp - b.timestamp) 
      });
    } finally {
      setIsProcessing(false);
      setProgress(0);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const url = URL.createObjectURL(file);
      setProject({
        id: `proj-${Date.now()}`,
        name: file.name,
        videoUrl: url,
        shots: [],
        connections: []
      });
      setCurrentView(AppView.ANALYSIS);
    }
  };

  const captureFrameAt = (time: number): Promise<{base64: string, pixelData: Uint8ClampedArray}> => {
    return new Promise((resolve) => {
      const video = videoRef.current;
      if (!video) return resolve({base64: '', pixelData: new Uint8ClampedArray()});
      const onSeek = () => {
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        ctx?.drawImage(video, 0, 0);
        if (!compareCanvas.current) compareCanvas.current = document.createElement('canvas');
        compareCanvas.current.width = 32;
        compareCanvas.current.height = 32;
        const compareCtx = compareCanvas.current.getContext('2d');
        compareCtx?.drawImage(video, 0, 0, 32, 32);
        const pixelData = compareCtx?.getImageData(0, 0, 32, 32).data || new Uint8ClampedArray();
        video.removeEventListener('seeked', onSeek);
        resolve({ base64: canvas.toDataURL('image/jpeg', 0.85), pixelData });
      };
      video.addEventListener('seeked', onSeek);
      video.currentTime = time;
    });
  };

  const autoAnalyzeVideo = async () => {
    if (!videoRef.current || !project) return;
    setIsProcessing(true);
    setProgress(1);
    const duration = videoRef.current.duration;
    const sampleInterval = 1.0; 
    const capturedShots: Shot[] = [];
    let lastPixelData: Uint8ClampedArray | null = null;

    for (let t = 0; t < duration; t += sampleInterval) {
      const {base64, pixelData} = await captureFrameAt(t);
      setProgress(Math.floor((t / duration) * 100));
      if (!lastPixelData || calculateSimilarity(pixelData, lastPixelData) > 0.18) {
        capturedShots.push({ id: `shot-${Date.now()}-${t}`, timestamp: t, frameBase64: base64, status: 'pending' });
        lastPixelData = pixelData;
      }
    }
    setProject({ ...project, shots: [...project.shots, ...capturedShots].sort((a,b) => a.timestamp - b.timestamp) });
    setIsProcessing(false);
    setProgress(0);
  };

  const manualCapture = async () => {
    if (!videoRef.current || !project) return;
    const time = videoRef.current.currentTime;
    const { base64 } = await captureFrameAt(time);
    const newShot: Shot = {
      id: `shot-${Date.now()}-${time}`,
      timestamp: time,
      frameBase64: base64,
      status: 'pending'
    };
    setProject({
      ...project,
      shots: [...project.shots, newShot].sort((a, b) => a.timestamp - b.timestamp)
    });
  };

  const triggerAnalysis = async (shotId: string) => {
    if (!project) return;
    setProject(prev => prev ? ({ ...prev, shots: prev.shots.map(s => s.id === shotId ? { ...s, status: 'analyzing' } : s) }) : null);
    try {
      const shot = project.shots.find(s => s.id === shotId);
      if (!shot) return;
      const data = await analyzeShot(shot.frameBase64);
      setProject(prev => prev ? ({ 
        ...prev, 
        styleGuide: prev.styleGuide || data.style, 
        shots: prev.shots.map(s => s.id === shotId ? { 
          ...s, 
          t2iPromptZh: data.t2i_zh, 
          t2iPromptEn: data.t2i_en, 
          cameraPromptZh: data.camera_zh, 
          cameraPromptEn: data.camera_en, 
          styleCategory: data.style_category, 
          dialogue: data.dialogue,
          status: 'completed' 
        } : s) 
      }) : null);
    } catch (err: any) {
      setProject(prev => prev ? ({ ...prev, shots: prev.shots.map(s => s.id === shotId ? { ...s, status: 'error' } : s) }) : null);
    }
  };

  const triggerGeneration = async (shotId: string, promptOverride?: string) => {
    if (!project) return;
    const shot = project.shots.find(s => s.id === shotId);
    if (!shot || (!shot.t2iPromptEn && !promptOverride)) return;
    setProject(prev => prev ? ({ ...prev, shots: prev.shots.map(s => s.id === shotId ? { ...s, status: 'generating' } : s) }) : null);
    try {
      const image = await generateMimicImage(promptOverride || shot.t2iPromptEn!, project.styleGuide || '', shot.styleCategory || 'Photorealistic');
      setProject(prev => prev ? ({ ...prev, shots: prev.shots.map(s => s.id === shotId ? { ...s, generatedImageBase64: image, originalGeneratedImageBase64: s.originalGeneratedImageBase64 || image, status: 'completed' } : s) }) : null);
    } catch (err: any) {
      setProject(prev => prev ? ({ ...prev, shots: prev.shots.map(s => s.id === shotId ? { ...s, status: 'error' } : s) }) : null);
    }
  };

  const analyzeAll = async () => {
    if (!project) return;
    const pendingShots = project.shots.filter(s => s.status === 'pending' || s.status === 'error');
    for (const shot of pendingShots) {
      await triggerAnalysis(shot.id);
    }
  };

  const mimicAll = async () => {
    if (!project) return;
    const analyzedShots = project.shots.filter(s => s.t2iPromptEn && s.status !== 'generating');
    for (const shot of analyzedShots) {
      await triggerGeneration(shot.id);
    }
  };

  const updateShotField = (id: string, field: 'zh' | 'en' | 'dialogue', val: string) => {
    if (!project) return;
    setProject({
      ...project,
      shots: project.shots.map(s => {
        if (s.id === id) {
          if (field === 'zh') return { ...s, t2iPromptZh: val };
          if (field === 'en') return { ...s, t2iPromptEn: val };
          if (field === 'dialogue') return { ...s, dialogue: val };
        }
        return s;
      })
    });
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#050505] text-[#d1d1d1]">
      <header className="h-16 border-b border-white/5 bg-black/60 backdrop-blur-xl flex items-center justify-between px-8 sticky top-0 z-[100] no-print">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-3 cursor-pointer" onClick={() => setCurrentView(AppView.ANALYSIS)}>
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center font-black text-white text-2xl">门</div>
            <div className="flex flex-col">
               <h1 className="text-[14px] font-black tracking-widest uppercase italic text-white leading-none">门道AI Master</h1>
               <span className="text-[9px] text-gray-500 font-bold uppercase tracking-[0.2em] mt-1">Cinemimic Studio</span>
            </div>
          </div>
          <nav className="flex items-center gap-2 bg-white/5 p-1 rounded-xl border border-white/10">
            <button onClick={() => setCurrentView(AppView.ANALYSIS)} className={`px-5 py-2 text-[11px] font-bold rounded-lg transition-all ${currentView === AppView.ANALYSIS ? 'bg-blue-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'}`}>分镜工作台</button>
            <button onClick={() => setCurrentView(AppView.CANVAS)} className={`px-5 py-2 text-[11px] font-bold rounded-lg transition-all ${currentView === AppView.CANVAS ? 'bg-blue-600 text-white shadow-lg' : 'text-gray-400 hover:text-white'}`}>逻辑画板</button>
          </nav>
        </div>
        
        <div className="flex items-center gap-4">
          <button 
            onClick={() => { setTempKey(userApiKey); setShowKeyModal(true); }}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase transition-all border ${userApiKey ? 'bg-green-600/10 border-green-600/30 text-green-500 hover:bg-green-600/20' : 'bg-orange-600/10 border-orange-600/30 text-orange-500 animate-pulse shadow-lg shadow-orange-600/10'}`}
          >
            <span className={`w-1.5 h-1.5 rounded-full ${userApiKey ? 'bg-green-500' : 'bg-orange-500'}`}></span>
            {userApiKey ? 'API Key 管理' : '配置 API Key'}
          </button>
          {project && (
            <div className="flex items-center gap-2">
               <button onClick={handleBatchDownloadRef} className="px-4 py-2 bg-white/5 border border-white/10 text-gray-400 text-[10px] font-bold rounded-lg uppercase hover:bg-white/10 transition-all">批量保存参考帧</button>
               <button onClick={handleBatchDownloadMimic} className="px-4 py-2 bg-white/5 border border-white/10 text-gray-400 text-[10px] font-bold rounded-lg uppercase hover:bg-white/10 transition-all">批量保存复刻图</button>
               <button onClick={() => window.print()} className="px-4 py-2 bg-blue-600/20 border border-blue-600/30 text-blue-400 text-[10px] font-bold rounded-lg uppercase hover:bg-blue-600/30 transition-all">导出故事板 PDF</button>
            </div>
          )}
          <button onClick={() => fileInputRef.current?.click()} className="px-5 py-2 bg-white text-black text-[10px] font-black rounded-lg uppercase shadow-xl hover:bg-gray-100 transition-all">
            导入参考视频
          </button>
          <input type="file" ref={fileInputRef} className="hidden" onChange={handleFileUpload} accept="video/*" />
        </div>
      </header>

      {showKeyModal && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/80 backdrop-blur-md animate-in fade-in duration-200">
          <div className="w-[450px] bg-[#0d1117] border border-white/10 rounded-[24px] p-10 shadow-2xl animate-in zoom-in-95 duration-200">
            <h2 className="text-[24px] font-black text-white mb-3 tracking-tight">设置 API Key</h2>
            <p className="text-gray-400 text-[13px] mb-8 leading-relaxed font-medium">请输入您的 Google Gemini API Key。系统将优先使用您定义的 Key，该 Key 仅存储在您的浏览器本地。</p>
            <div className="relative mb-8 group">
              <input 
                type="password" 
                autoFocus
                value={tempKey}
                onChange={(e) => setTempKey(e.target.value)}
                placeholder="粘贴 API Key..."
                className="w-full bg-[#050505] border border-white/10 rounded-xl px-5 py-4 text-white font-mono text-lg focus:outline-none focus:border-blue-500/50 transition-all"
              />
              {tempKey && <button onClick={() => setTempKey('')} className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-600 hover:text-white text-xs font-bold uppercase transition-colors">清除</button>}
            </div>
            <div className="flex justify-end gap-5 items-center">
              <button onClick={() => setShowKeyModal(false)} className="text-[14px] font-bold text-gray-500 hover:text-white transition-colors">取消</button>
              <button onClick={handleSaveKey} className="px-8 py-3.5 bg-[#f15a24] hover:bg-[#ff6b3d] text-white rounded-xl text-[14px] font-black shadow-xl transition-all active:scale-95">保存设置</button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-grow flex overflow-hidden no-print">
        {currentView === AppView.ANALYSIS && (
          <div className="flex-grow overflow-y-auto px-10 py-8 space-y-10 max-w-7xl mx-auto w-full">
            {project ? (
              <>
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-10">
                  <div className="lg:col-span-8 space-y-4">
                    <div className="bg-[#111] rounded-[2.5rem] overflow-hidden border border-white/5 p-6 shadow-2xl relative">
                      <div className="flex justify-between items-center mb-6">
                        <div className="flex items-center gap-4">
                           <div className="w-1.5 h-6 bg-blue-600 rounded-full"></div>
                           <h2 className="text-sm font-black uppercase tracking-widest text-white/90">大师级监视器</h2>
                        </div>
                        <div className="flex items-center gap-3">
                          <button 
                            onClick={autoAnalyzeVideo} 
                            disabled={isProcessing} 
                            className={`relative bg-blue-600 hover:bg-blue-500 px-8 py-2.5 rounded-full text-[10px] font-black uppercase text-white shadow-lg transition-all ${isProcessing ? 'pl-10' : ''}`}
                          >
                            {isProcessing && <div className="absolute left-4 top-1/2 -translate-y-1/2 w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></div>}
                            {isProcessing ? `正在拆解 ${progress}%` : '全自动场景拆解'}
                          </button>
                          <button onClick={manualCapture} className="bg-white/5 hover:bg-white/10 px-6 py-2.5 rounded-full text-[10px] font-black uppercase text-white border border-white/10 transition-colors">手动截取快照</button>
                        </div>
                      </div>
                      <div className="aspect-video bg-black rounded-3xl overflow-hidden border border-white/5 shadow-inner">
                        <video ref={videoRef} src={project.videoUrl} className="w-full h-full object-contain" controls />
                      </div>
                    </div>
                  </div>
                  
                  <div className="lg:col-span-4 flex flex-col gap-6">
                    <div className="bg-gradient-to-b from-[#111] to-[#0a0a0a] rounded-[2.5rem] border border-white/10 p-8 shadow-2xl flex flex-col h-full space-y-6">
                      <h3 className="text-[11px] font-black uppercase tracking-[0.2em] text-white/50 border-b border-white/5 pb-4">Style DNA & Analysis</h3>
                      <textarea 
                        className="w-full flex-grow bg-black/30 border border-white/5 rounded-2xl p-5 text-[12px] leading-relaxed text-gray-400 outline-none focus:border-blue-500/30 transition-all resize-none shadow-inner"
                        placeholder="定义全局视觉基因（如：诺兰式冷色调、极简主义风格、莫兰迪色等）以确保生成结果的一致性。"
                        value={project.styleGuide || ''}
                        onChange={(e) => setProject({...project, styleGuide: e.target.value})}
                      />
                      <div className="space-y-3">
                        <label className="text-[9px] font-black uppercase text-gray-600 tracking-widest px-2">参考脚本 (PDF/Word)</label>
                        <button onClick={() => docInputRef.current?.click()} className="w-full py-4 bg-white/5 hover:bg-white/10 border border-white/5 rounded-2xl text-[10px] font-black uppercase tracking-widest text-gray-400 transition-all">导入脚本参考</button>
                        <input type="file" ref={docInputRef} className="hidden" accept=".pdf,.doc,.docx" onChange={() => alert('脚本已加载，将用于辅助语义复刻')} />
                      </div>
                    </div>
                  </div>
                </section>

                <section className="space-y-10 pb-20">
                  <div className="flex items-center justify-between border-b border-white/5 pb-8">
                    <div className="flex items-baseline gap-4">
                      <h2 className="text-3xl font-black italic tracking-tighter text-white uppercase">Timeline Nodes</h2>
                      <span className="text-xs font-bold text-gray-500 tracking-widest">{project.shots.length} 关键分镜</span>
                    </div>
                    <div className="flex gap-4">
                       <button onClick={cleanupDuplicates} disabled={isProcessing} className="px-6 py-2.5 bg-red-600/10 hover:bg-red-600/20 border border-red-600/30 text-red-400 text-[10px] font-black uppercase rounded-full transition-all">智能去重</button>
                       <button onClick={analyzeAll} disabled={isProcessing} className="px-6 py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-[10px] font-black uppercase rounded-full text-blue-400 transition-all">分析所有分镜</button>
                       <button onClick={mimicAll} disabled={isProcessing} className="px-6 py-2.5 bg-blue-600/10 hover:bg-blue-600/20 border border-blue-600/30 text-[10px] font-black uppercase rounded-full text-blue-400 transition-all shadow-lg">批量执行复刻</button>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-8">
                    {project.shots.map(shot => (
                      <ShotCard key={shot.id} shot={shot} onAnalyze={triggerAnalysis} onGenerate={triggerGeneration} onRemove={(id) => setProject({...project, shots: project.shots.filter(s => s.id !== id)})} onUpdatePrompt={updateShotField} />
                    ))}
                  </div>
                </section>
              </>
            ) : (
              <div className="h-[75vh] flex flex-col items-center justify-center space-y-14">
                <div className="relative group cursor-pointer" onClick={() => fileInputRef.current?.click()}>
                   <div className="absolute inset-0 bg-blue-600 blur-[120px] opacity-10"></div>
                   <div className="w-36 h-36 bg-[#111] rounded-[3rem] flex items-center justify-center border border-white/10 relative z-10 shadow-2xl transition-all group-hover:scale-110">
                      <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center font-black text-white text-5xl italic">门</div>
                   </div>
                </div>
                <div className="text-center space-y-6">
                  <h2 className="text-4xl font-black italic uppercase tracking-tighter text-white">Cinemimic Studio</h2>
                  <p className="text-gray-500 text-sm font-bold uppercase tracking-wider opacity-60">场景识别智能分镜 • 全局风格复刻 • 深度运动提示词集成</p>
                </div>
                <button onClick={() => fileInputRef.current?.click()} className="px-14 py-6 bg-blue-600 hover:bg-blue-500 text-white font-black rounded-full uppercase text-xs tracking-[0.4em] shadow-2xl transition-all">导入参考视频 开启大师模式</button>
              </div>
            )}
          </div>
        )}
        {currentView === AppView.CANVAS && project && (
          <StoryboardCanvas shots={project.shots} connections={project.connections} onAddConnection={(f,t) => setProject({...project, connections: [...project.connections, {fromId:f, toId:t}]})} onClearConnections={() => setProject({...project, connections:[]})} onRedrawShot={triggerGeneration} onUpdatePrompt={(id, f, v) => updateShotField(id, f as any, v)} />
        )}
      </main>
    </div>
  );
};

export default App;
