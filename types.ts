
export interface Connection {
  fromId: string;
  toId: string;
}

export interface Shot {
  id: string;
  timestamp: number;
  frameBase64: string;
  t2iPromptZh?: string;
  t2iPromptEn?: string;
  cameraPromptZh?: string;
  cameraPromptEn?: string;
  styleCategory?: string; // New: To maintain style consistency (Realistic, Cartoon, etc.)
  generatedImageBase64?: string;
  originalGeneratedImageBase64?: string;
  status: 'pending' | 'analyzing' | 'generating' | 'completed' | 'error';
  notes?: string;
}

export interface Project {
  id: string;
  name: string;
  videoUrl?: string;
  styleGuide?: string;
  shots: Shot[];
  connections: Connection[];
}

export enum AppView {
  DASHBOARD = 'DASHBOARD',
  ANALYSIS = 'ANALYSIS',
  CANVAS = 'CANVAS',
  EXPORT = 'EXPORT'
}
