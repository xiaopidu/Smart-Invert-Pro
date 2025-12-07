import { GoogleGenAI } from "@google/genai";

// Initialize the Gemini client
// Note: We use the API key from environment variables as required.
const getClient = () => {
  const apiKey = process.env.API_KEY;
  if (!apiKey) {
    console.warn("API Key not found in environment variables");
    return null;
  }
  return new GoogleGenAI({ apiKey });
};

export const analyzeImage = async (
  imageBase64: string, 
  prompt: string, 
  modelName: string = 'gemini-2.5-flash'
): Promise<string> => {
  const ai = getClient();
  if (!ai) return "Error: API Key is missing. Please check your configuration.";

  try {
    // Strip the data URL prefix if present to get raw base64
    const base64Data = imageBase64.replace(/^data:image\/\w+;base64,/, "");

    const response = await ai.models.generateContent({
      model: modelName,
      contents: {
        parts: [
          {
            inlineData: {
              data: base64Data,
              mimeType: "image/png", // Assuming PNG for canvas exports usually
            },
          },
          {
            text: prompt,
          },
        ],
      },
    });
    
    return response.text || "No response generated.";
  } catch (error: any) {
    console.error("Gemini Analysis Error:", error);
    return `Error: ${error.message || "Failed to analyze image."}`;
  }
};
