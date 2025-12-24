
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
  dialogue: string;
}> => {
  const apiKey = getActiveKey();
  if (!apiKey) throw new Error("API Key is not configured.");

  const ai = new GoogleGenAI({ apiKey });
  const prompt = `你是一位顶级影视视觉分析专家。请深度分析此参考画面，并严格按照以下规则生成提示词（参考可灵01图生视频模版）：

  1. 【文生图提示词 (T2I)】：详细描述画面中的主体、环境、构图、灯光、色彩。
  2. 【图生视频运动提示词 (Motion Prompt)】：参考可灵(Kling)模版，必须采用格式：[主体动态描述] + [人物台词表现/口型] + [镜头运镜] + [环境动态]。
     - 如果有台词，必须描述人物说话时的神态和动作。
     - 示例：“人物面带忧伤，口型自然说出台词，眼神略微低垂，镜头缓慢向面部推近，背景火光跳动”。
  3. 【台词/字幕 (Dialogue)】：准确提取画面中的台词或推测人物正在说的内容。
  4. 【风格类别 (Style Category)】：判定画面的艺术风格类型。

  返回格式必须为JSON，包含以下键：
  - t2i_zh: 中文文生图提示词
  - t2i_en: 英文文生图提示词
  - camera_zh: 中文运镜与运动提示词（含台词表现）
  - camera_en: 英文运镜与运动提示词（Performance & Motion Prompt）
  - style: 核心视觉风格基因
  - style_category: 风格类别
  - dialogue: 画面对应的台词或字幕内容`;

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
          style_category: { type: Type.STRING },
          dialogue: { type: Type.STRING }
        },
        required: ["t2i_zh", "t2i_en", "camera_zh", "camera_en", "style", "style_category", "dialogue"]
      }
    }
  });

  return JSON.parse(response.text || '{}');
};

export const generateMimicImage = async (promptEn: string, styleGuide: string, styleCategory: string): Promise<string | undefined> => {
  const apiKey = getActiveKey();
  if (!apiKey) throw new Error("API Key is not configured.");

  const ai = new GoogleGenAI({ apiKey });
  
  const fullPrompt = `MASTERPIECE CINEMATIC MIMICRY. 
STRICT STYLE CATEGORY: ${styleCategory}. 
GLOBAL STYLE DNA: ${styleGuide}. 
SHOT DESCRIPTION: ${promptEn}. 
MANDATORY: Exact color matching, consistent lighting direction, identical composition framing. 
Ensure the output is indistinguishable in style and mood from the cinematic reference.`;
  
  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash-image', 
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
