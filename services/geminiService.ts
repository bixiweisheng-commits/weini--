
import { GoogleGenAI, Type } from "@google/genai";

// 辅助函数：获取当前最有效的 API Key
const getActiveKey = () => {
  return localStorage.getItem('gemini_api_key') || process.env.API_KEY || '';
};

export const analyzeShot = async (frameBase64: string): Promise<{ 
  t2i_zh: string; 
  t2i_en: string; 
  camera_zh: string; 
  camera_en: string; 
  style: string;
  style_category: string;
}> => {
  const apiKey = getActiveKey();
  if (!apiKey) throw new Error("API Key is not configured.");

  const ai = new GoogleGenAI({ apiKey });
  const prompt = `你是一位顶级影视视觉分析专家。请深度分析此参考画面，并严格区分中英文：

  1. 【文生图提示词 (T2I)】：详细描述画面中的主体、环境、构图、灯光、色彩平衡、材质、景深。
  2. 【相机运镜提示词 (Camera Prompt)】：描述画面的相机位移（如推、拉、摇、移）、镜头焦段动态、焦点偏移。
  3. 【风格类别 (Style Category)】：判定画面的艺术风格。必须是以下之一：'Photorealistic', 'Anime/Cartoon', '3D Render', 'Oil Painting', 'Digital Art', 'Cinematic Photography', 'Sketch'.

  返回格式必须为JSON，包含以下键：
  - t2i_zh: 中文文生图提示词
  - t2i_en: 英文文生图提示词
  - camera_zh: 中文相机运镜提示词
  - camera_en: 英文相机运镜提示词
  - style: 核心视觉风格基因
  - style_category: 风格类别`;

  const response = await ai.models.generateContent({
    model: 'gemini-3-flash-preview',
    contents: {
      parts: [
        { inlineData: { data: frameBase64.split(',')[1], mimeType: 'image/jpeg' } },
        { text: prompt }
      ]
    },
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          t2i_zh: { type: Type.STRING },
          t2i_en: { type: Type.STRING },
          camera_zh: { type: Type.STRING },
          camera_en: { type: Type.STRING },
          style: { type: Type.STRING },
          style_category: { type: Type.STRING }
        },
        required: ["t2i_zh", "t2i_en", "camera_zh", "camera_en", "style", "style_category"]
      }
    }
  });

  return JSON.parse(response.text || '{}');
};

export const generateMimicImage = async (promptEn: string, styleGuide: string, styleCategory: string): Promise<string | undefined> => {
  const apiKey = getActiveKey();
  if (!apiKey) throw new Error("API Key is not configured.");

  const ai = new GoogleGenAI({ apiKey });
  
  // 强化一致性指令
  const fullPrompt = `MASTERPIECE CINEMATIC MIMICRY. 
STRICT STYLE CATEGORY: ${styleCategory}. 
GLOBAL STYLE DNA: ${styleGuide}. 
SHOT DESCRIPTION: ${promptEn}. 
MANDATORY: Exact color matching, consistent lighting direction, identical composition framing. 
Ensure the output is indistinguishable in style and mood from the cinematic reference.`;
  
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image', // 使用 Nano Banana 实现高度统一
    contents: {
      parts: [{ text: fullPrompt }]
    },
    config: {
      imageConfig: {
        aspectRatio: "16:9"
      }
    }
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:image/png;base64,${part.inlineData.data}`;
    }
  }
  return undefined;
};
