
import React, { useState, useRef, useEffect } from 'react';
import { Shot, Connection } from '../types';

interface StoryboardCanvasProps {
  shots: Shot[];
  connections: Connection[];
  onAddConnection: (from: string, to: string) => void;
  onClearConnections: () => void;
  onRedrawShot: (id: string, prompt?: string) => void;
  onUpdatePrompt: (id: string, field: 'zh' | 'en', val: string) => void;
}

interface CanvasNode {
  id: string;
  x: number;
  y: number;
}

export const StoryboardCanvas: React.FC<StoryboardCanvasProps> = ({ 
  shots, 
  connections, 
  onAddConnection, 
  onClearConnections,
  onRedrawShot,
  onUpdatePrompt
}) => {
  const [nodes, setNodes] = useState<CanvasNode[]>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [linkingId, setLinkingId] = useState<string | null>(null);
  const [isLinkingMode, setIsLinkingMode] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Basic auto-layout if first time
    if (nodes.length === 0 && shots.length > 0) {
      setNodes(shots.map((s, i) => ({
        id: s.id,
        x: 150 + (i % 4) * 450,
        y: 150 + Math.floor(i / 4) * 550
      })));
    } else {
      // Keep existing positions, add new ones if needed
      const existingIds = nodes.map(n => n.id);
      const newShots = shots.filter(s => !existingIds.includes(s.id));
      if (newShots.length > 0) {
        setNodes(prev => [
            ...prev, 
            ...newShots.map((s, i) => ({
                id: s.id,
                x: 100 + Math.random() * 200,
                y: 100 + (prev.length + i) * 60 
            }))
        ]);
      }
    }
  }, [shots]);

  const handleMouseDown = (id: string, e: React.MouseEvent) => {
    if (isLinkingMode) {
      if (!linkingId) {
        setLinkingId(id);
      } else if (linkingId !== id) {
        onAddConnection(linkingId, id);
        setLinkingId(null);
        setIsLinkingMode(false);
      }
      return;
    }
    // Prevent dragging if interacting with textarea
    if ((e.target as HTMLElement).tagName === 'TEXTAREA' || (e.target as HTMLElement).tagName === 'BUTTON') {
        return;
    }
    setDraggingId(id);
    e.preventDefault();
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!draggingId || !canvasRef.current) return;
    const rect = canvasRef.current.getBoundingClientRect();
    const x = (e.clientX + canvasRef.current.scrollLeft) - rect.left - 160;
    const y = (e.clientY + canvasRef.current.scrollTop) - rect.top - 100;
    setNodes(prev => prev.map(n => n.id === draggingId ? { ...n, x, y } : n));
  };

  const handleMouseUp = () => setDraggingId(null);

  return (
    <div className="flex flex-col h-full bg-[#050505]">
      <div className="h-16 border-b border-white/5 flex justify-between items-center px-8 bg-black/40 backdrop-blur-md no-print z-50 shadow-2xl">
        <div className="flex items-center gap-6">
          <div className="flex flex-col">
            <h2 className="text-[10px] font-black uppercase tracking-[0.3em] text-white/30">Storyboard Designer</h2>
            <span className="text-xs font-bold text-white/70">节点交互与逻辑连线</span>
          </div>
          <div className="flex gap-2 p-1.5 bg-white/5 rounded-2xl border border-white/10 shadow-inner">
            <button 
              onClick={() => { setIsLinkingMode(!isLinkingMode); setLinkingId(null); }}
              className={`px-6 py-1.5 rounded-xl text-[10px] font-black uppercase transition-all tracking-widest ${isLinkingMode ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/30' : 'text-gray-500 hover:text-white'}`}
            >
              {isLinkingMode ? '选取终点镜头...' : '创建逻辑连线'}
            </button>
            <button onClick={onClearConnections} className="px-5 py-1.5 text-[10px] font-bold text-gray-500 hover:text-red-400 uppercase transition-colors">重置关系</button>
          </div>
        </div>
        
        <div className="flex gap-3">
            <p className="text-[9px] text-gray-600 uppercase font-black tracking-widest bg-white/5 px-4 py-2 rounded-full border border-white/5">提示：拖拽节点调整布局，连线模式下先后点击两张图即可连线</p>
        </div>
      </div>
      
      <div 
        ref={canvasRef}
        className="flex-grow overflow-auto p-40 relative bg-[radial-gradient(rgba(255,255,255,0.03)_1px,transparent_1px)] [background-size:30px_30px]"
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
      >
        <div className="relative min-w-[6000px] min-h-[6000px]">
          {/* 渲染自定义连线 */}
          <svg className="absolute inset-0 pointer-events-none w-full h-full">
            <defs>
              <marker id="arrowhead" markerWidth="10" markerHeight="7" refX="10" refY="3.5" orient="auto">
                <polygon points="0 0, 10 3.5, 0 7" fill="#3b82f6" />
              </marker>
              <filter id="glow">
                <feGaussianBlur stdDeviation="2.5" result="coloredBlur"/>
                <feMerge>
                    <feMergeNode in="coloredBlur"/>
                    <feMergeNode in="SourceGraphic"/>
                </feMerge>
              </filter>
            </defs>
            {connections.map((conn, i) => {
              const fromNode = nodes.find(n => n.id === conn.fromId);
              const toNode = nodes.find(n => n.id === conn.toId);
              if (!fromNode || !toNode) return null;

              const x1 = fromNode.x + 160;
              const y1 = fromNode.y + 100;
              const x2 = toNode.x + 160;
              const y2 = toNode.y + 100;

              return (
                <path
                  key={`line-${i}`}
                  d={`M ${x1} ${y1} C ${x1 + 150} ${y1}, ${x2 - 150} ${y2}, ${x2} ${y2}`}
                  stroke="#3b82f6"
                  strokeWidth="3"
                  strokeOpacity="0.4"
                  fill="none"
                  markerEnd="url(#arrowhead)"
                  filter="url(#glow)"
                  className="animate-dash"
                />
              );
            })}
            
            {/* 正在创建的连线 */}
            {isLinkingMode && linkingId && (
               <circle 
                  cx={nodes.find(n => n.id === linkingId)!.x + 160} 
                  cy={nodes.find(n => n.id === linkingId)!.y + 100} 
                  r="15" fill="#3b82f6" fillOpacity="0.2" className="animate-pulse"
                  stroke="#3b82f6" strokeWidth="2"
               />
            )}
          </svg>

          {nodes.map(node => {
            const shot = shots.find(s => s.id === node.id);
            if (!shot) return null;
            return (
              <div
                key={node.id}
                style={{ left: node.x, top: node.y }}
                onMouseDown={(e) => handleMouseDown(node.id, e)}
                className={`absolute w-80 bg-[#111] rounded-[2rem] border border-white/5 overflow-hidden shadow-2xl transition-all duration-300 ${draggingId === node.id ? 'scale-105 z-40 ring-2 ring-blue-500/50 shadow-blue-500/20' : 'z-10'} ${isLinkingMode ? 'cursor-crosshair border-blue-500/50' : 'cursor-grab active:cursor-grabbing hover:border-white/10'}`}
              >
                <div className="h-44 bg-black relative group/img">
                  <img 
                    src={shot.generatedImageBase64 || shot.originalGeneratedImageBase64 || shot.frameBase64} 
                    alt="镜头" 
                    className="w-full h-full object-cover transition-transform duration-700 group-hover/img:scale-110" 
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent"></div>
                  <div className="absolute top-4 left-4 px-3 py-1 bg-black/60 backdrop-blur-md rounded-full text-[9px] font-black text-white uppercase border border-white/10 shadow-lg">镜头 {shots.indexOf(shot) + 1}</div>
                </div>
                <div className="p-5 space-y-3 bg-[#0d0d0d]">
                   <div className="flex justify-between items-center">
                     <span className="text-[10px] text-white/30 font-black tracking-widest uppercase">Prompt Editor</span>
                     <button 
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={() => onRedrawShot(shot.id, shot.t2iPromptEn)}
                        disabled={shot.status === 'generating'}
                        className={`text-[10px] font-black uppercase transition-all ${shot.status === 'generating' ? 'text-blue-500/50 animate-pulse' : 'text-blue-500 hover:text-blue-400'}`}
                     >
                       {shot.status === 'generating' ? '重绘中...' : '立即重绘'}
                     </button>
                   </div>
                   <textarea 
                      onMouseDown={(e) => e.stopPropagation()}
                      value={shot.t2iPromptEn || ''}
                      onChange={(e) => onUpdatePrompt(shot.id, 'en', e.target.value)}
                      className="w-full h-20 bg-black/40 border border-white/5 rounded-2xl p-3 text-[10px] text-gray-400 italic outline-none focus:border-blue-500/30 transition-all resize-none leading-relaxed shadow-inner"
                      placeholder="修改提示词以重绘..."
                   />
                   <div className="flex justify-between items-center pt-1">
                      <span className="text-[9px] text-white/20 font-mono tracking-tighter">@{shot.timestamp.toFixed(2)}s</span>
                      <div className={`w-2 h-2 rounded-full ${shot.status === 'completed' ? 'bg-green-500 shadow-[0_0_8px_rgba(34,197,94,0.6)]' : shot.status === 'generating' ? 'bg-blue-500 animate-pulse' : 'bg-white/10'}`}></div>
                   </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
