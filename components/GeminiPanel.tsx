import React, { useState } from 'react';
import { analyzeImage } from '../services/geminiService';
import { Loader2, Sparkles, AlertCircle, Copy, Check } from 'lucide-react';

interface GeminiPanelProps {
  imageBase64: string | null;
}

const GeminiPanel: React.FC<GeminiPanelProps> = ({ imageBase64 }) => {
  const [prompt, setPrompt] = useState<string>("Extract all the text from this image and format it nicely.");
  const [result, setResult] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [copied, setCopied] = useState(false);

  const handleAnalyze = async () => {
    if (!imageBase64) return;
    setLoading(true);
    setResult("");
    try {
      const text = await analyzeImage(imageBase64, prompt);
      setResult(text);
    } catch (e) {
      setResult("Error analyzing image.");
    } finally {
      setLoading(false);
    }
  };

  const copyToClipboard = () => {
    navigator.clipboard.writeText(result);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!imageBase64) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-gray-400 p-8 text-center border-2 border-dashed border-gray-200 rounded-xl">
        <Sparkles className="w-12 h-12 mb-3 text-gray-300" />
        <p>Upload an image to unlock AI capabilities</p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-xl shadow-sm border border-gray-200 h-full flex flex-col overflow-hidden">
      <div className="p-4 border-b border-gray-100 bg-gray-50 flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-purple-600" />
        <h2 className="font-semibold text-gray-800">AI Assistant</h2>
      </div>

      <div className="p-4 flex-1 overflow-y-auto">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          Ask Gemini about this image
        </label>
        <div className="flex gap-2 mb-4">
          <select 
            className="flex-1 rounded-lg border-gray-300 border shadow-sm text-sm p-2.5 focus:ring-purple-500 focus:border-purple-500"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          >
            <option value="Extract all the text from this image and format it nicely.">📄 Extract Text (OCR)</option>
            <option value="Explain what is shown in this image in detail.">🔍 Describe Image</option>
            <option value="Analyze the code in this image and explain what it does.">💻 Explain Code</option>
            <option value="List the main colors used in this image.">🎨 Analyze Colors</option>
          </select>
          <button
            onClick={handleAnalyze}
            disabled={loading}
            className="bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg font-medium text-sm flex items-center gap-2 disabled:opacity-50 transition-colors"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            Run
          </button>
        </div>

        {result && (
          <div className="mt-4">
            <div className="flex justify-between items-center mb-2">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">Result</span>
              <button 
                onClick={copyToClipboard}
                className="text-gray-500 hover:text-purple-600 transition-colors p-1"
                title="Copy to clipboard"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              </button>
            </div>
            <div className="bg-gray-50 rounded-lg p-4 border border-gray-200 text-sm text-gray-800 whitespace-pre-wrap leading-relaxed overflow-x-auto">
              {result}
            </div>
          </div>
        )}

        {!result && !loading && (
          <div className="mt-8 text-center text-gray-400 text-sm">
            <p>Select a task and click Run to analyze with Gemini 2.5 Flash.</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default GeminiPanel;
