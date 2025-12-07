import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Upload, Sliders, Image as ImageIcon, Download, Moon, Sun, Monitor, RefreshCw, Camera, Sparkles, Trash2, Archive, FileImage, X } from 'lucide-react';
import { processImage, processImageOffscreen, fileToDataUrl } from './utils/imageProcessing';
import { ProcessingOptions, HistogramData, Tab, BatchImage } from './types';
import Histogram from './components/Histogram';
import GeminiPanel from './components/GeminiPanel';
import JSZip from 'jszip';

const App: React.FC = () => {
  // State
  const [images, setImages] = useState<BatchImage[]>([]);
  const [activeImageId, setActiveImageId] = useState<string | null>(null);
  const [processedImageSrc, setProcessedImageSrc] = useState<string | null>(null);
  const [histogramData, setHistogramData] = useState<HistogramData[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [activeTab, setActiveTab] = useState<Tab>('editor');

  const [options, setOptions] = useState<ProcessingOptions>({
    colorThreshold: 15,    // Sensitivity for what is considered "color"
    blackThreshold: 50,    // Dark cutoff
    whiteThreshold: 200,   // Bright cutoff
    invertGrayscale: true, // Main feature
    preserveColors: true,  // Main constraint
    enhanceContrast: false,
  });

  // Refs
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isCameraOpen, setIsCameraOpen] = useState(false);

  // Derived state
  const activeImage = images.find(img => img.id === activeImageId) || null;

  // Handlers
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;
    
    await processFiles(Array.from(files));
    // Clear input to allow re-uploading same file if deleted
    e.target.value = '';
  };

  const processFiles = async (files: File[]) => {
    const newImages: BatchImage[] = [];
    
    for (const file of files) {
      if (!file.type.startsWith('image/')) continue;
      const url = await fileToDataUrl(file);
      newImages.push({
        id: crypto.randomUUID(),
        file,
        originalUrl: url,
        name: file.name
      });
    }

    setImages(prev => {
      const updated = [...prev, ...newImages];
      // If no active image, select the first of the new ones
      if (!activeImageId && newImages.length > 0) {
        setActiveImageId(newImages[0].id);
      }
      return updated;
    });
  };

  const handleDrop = useCallback(async (e: React.DragEvent) => {
    e.preventDefault();
    const files = Array.from(e.dataTransfer.files) as File[];
    if (files.length > 0) {
      await processFiles(files);
    }
  }, [activeImageId]);

  const removeImage = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    setImages(prev => {
      const filtered = prev.filter(img => img.id !== id);
      if (activeImageId === id) {
        // If we removed the active image, pick the last one or null
        setActiveImageId(filtered.length > 0 ? filtered[filtered.length - 1].id : null);
      }
      return filtered;
    });
  };

  const triggerProcessing = useCallback(() => {
    if (!activeImage || !canvasRef.current) return;

    setIsProcessing(true);
    const img = new Image();
    img.src = activeImage.originalUrl;
    img.onload = () => {
      const canvas = canvasRef.current!;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Set canvas size to match image
      canvas.width = img.width;
      canvas.height = img.height;

      // Draw original
      ctx.drawImage(img, 0, 0);

      // Process
      const histData = processImage(ctx, canvas.width, canvas.height, options);
      setHistogramData(histData);
      
      // Update preview source
      setProcessedImageSrc(canvas.toDataURL('image/png'));
      setIsProcessing(false);
    };
  }, [activeImage, options]);

  // Effects
  useEffect(() => {
    if (activeImage) {
      triggerProcessing();
    } else {
      setProcessedImageSrc(null);
      setHistogramData([]);
    }
  }, [activeImageId, options, triggerProcessing]); // Re-run if active image ID changes or options change

  // Camera Logic
  const startCamera = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setIsCameraOpen(true);
      }
    } catch (err) {
      console.error("Camera access denied", err);
      alert("Could not access camera.");
    }
  };

  const capturePhoto = () => {
    if (videoRef.current) {
      const video = videoRef.current;
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      ctx?.drawImage(video, 0, 0);
      
      const url = canvas.toDataURL('image/png');
      const file = new File([dataURLtoBlob(url)], `capture_${Date.now()}.png`, { type: 'image/png' });
      
      const newImage: BatchImage = {
        id: crypto.randomUUID(),
        file,
        originalUrl: url,
        name: file.name
      };
      
      setImages(prev => [...prev, newImage]);
      setActiveImageId(newImage.id);
      stopCamera();
    }
  };

  const stopCamera = () => {
    if (videoRef.current && videoRef.current.srcObject) {
      const stream = videoRef.current.srcObject as MediaStream;
      stream.getTracks().forEach(track => track.stop());
      setIsCameraOpen(false);
    }
  };

  // Helpers
  const dataURLtoBlob = (dataurl: string) => {
    const arr = dataurl.split(',');
    const mime = arr[0].match(/:(.*?);/)?.[1];
    const bstr = atob(arr[1]);
    let n = bstr.length;
    const u8arr = new Uint8Array(n);
    while(n--){
        u8arr[n] = bstr.charCodeAt(n);
    }
    return new Blob([u8arr], {type:mime});
  }

  const downloadActiveImage = () => {
    if (processedImageSrc && activeImage) {
      const link = document.createElement('a');
      link.download = `processed_${activeImage.name}`;
      link.href = processedImageSrc;
      link.click();
    }
  };

  const downloadBatch = async () => {
    if (images.length === 0) return;
    
    setIsProcessing(true);
    const zip = new JSZip();
    const folder = zip.folder("smart_invert_processed");

    try {
      // Process all images concurrently? Or sequentially to save memory? 
      // Sequentially is safer for browser thread.
      for (const img of images) {
        const blob = await processImageOffscreen(img.originalUrl, options);
        if (blob && folder) {
           folder.file(img.name, blob);
        }
      }

      const content = await zip.generateAsync({ type: "blob" });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(content);
      link.download = "smart_invert_batch.zip";
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (e) {
      console.error("Batch processing failed", e);
      alert("Failed to generate zip file.");
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div 
      className="min-h-screen flex flex-col bg-gray-50 text-gray-900"
      onDragOver={(e) => e.preventDefault()}
      onDrop={handleDrop}
    >
      {/* Header */}
      <header className="bg-white border-b border-gray-200 sticky top-0 z-10 shadow-sm">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center text-white font-bold text-xl">
              <RefreshCw className="w-5 h-5" />
            </div>
            <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-blue-600 to-indigo-600 hidden sm:block">
              Smart Invert Pro
            </h1>
          </div>
          <div className="flex items-center gap-3">
             {/* Tab Switcher for Mobile/Tablet */}
             <div className="flex bg-gray-100 p-1 rounded-lg">
                <button 
                  onClick={() => setActiveTab('editor')}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all ${activeTab === 'editor' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  Editor
                </button>
                <button 
                  onClick={() => setActiveTab('ai')}
                  className={`px-3 py-1.5 text-sm font-medium rounded-md transition-all flex items-center gap-1.5 ${activeTab === 'ai' ? 'bg-white text-purple-600 shadow-sm' : 'text-gray-500 hover:text-gray-700'}`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Gemini AI
                </button>
             </div>
             
             {/* Batch Actions Header Shortcut */}
             {images.length > 1 && (
               <button
                 onClick={downloadBatch}
                 disabled={isProcessing}
                 className="hidden md:flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 rounded-lg text-sm font-medium transition-colors"
               >
                 <Archive className="w-4 h-4" />
                 Zip All
               </button>
             )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6 gap-6 grid grid-cols-1 lg:grid-cols-12 h-[calc(100vh-4rem)]">
        
        {/* Left Sidebar - Controls */}
        <aside className={`${activeTab === 'editor' ? 'flex' : 'hidden'} lg:flex flex-col lg:col-span-3 h-full overflow-hidden`}>
           <div className="flex-1 overflow-y-auto space-y-6 pb-20 pr-1">
            
            {/* Upload Section */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200">
              <div className="flex justify-between items-center mb-4">
                 <h2 className="text-sm font-semibold text-gray-900 flex items-center gap-2">
                  <Upload className="w-4 h-4" /> Add Images
                </h2>
                {images.length > 0 && (
                  <button onClick={() => { setImages([]); setActiveImageId(null); }} className="text-xs text-red-500 hover:text-red-700">Clear All</button>
                )}
              </div>
              
              <div className="grid grid-cols-2 gap-3">
                <button 
                  onClick={() => fileInputRef.current?.click()}
                  className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-blue-200 rounded-xl bg-blue-50 hover:bg-blue-100 hover:border-blue-300 transition-colors text-blue-700"
                >
                  <Upload className="w-6 h-6 mb-1" />
                  <span className="text-xs font-medium">Batch Upload</span>
                </button>
                <button 
                  onClick={startCamera}
                  className="flex flex-col items-center justify-center p-4 border-2 border-dashed border-gray-200 rounded-xl bg-gray-50 hover:bg-gray-100 hover:border-gray-300 transition-colors text-gray-700"
                >
                  <Camera className="w-6 h-6 mb-1" />
                  <span className="text-xs font-medium">Camera</span>
                </button>
              </div>
              <input 
                type="file" 
                ref={fileInputRef} 
                className="hidden" 
                accept="image/*" 
                multiple
                onChange={handleFileUpload} 
              />
            </div>

            {/* File List */}
            {images.length > 0 && (
              <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200">
                 <h2 className="text-sm font-semibold text-gray-900 mb-2 flex items-center gap-2">
                  <FileImage className="w-4 h-4" /> Files ({images.length})
                </h2>
                <div className="max-h-48 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                  {images.map((img) => (
                    <div 
                      key={img.id}
                      onClick={() => setActiveImageId(img.id)}
                      className={`flex items-center justify-between p-2 rounded-lg cursor-pointer transition-colors ${activeImageId === img.id ? 'bg-blue-50 border border-blue-200' : 'hover:bg-gray-50 border border-transparent'}`}
                    >
                       <div className="flex items-center gap-2 overflow-hidden">
                          <img src={img.originalUrl} alt="" className="w-8 h-8 rounded object-cover border border-gray-200" />
                          <span className="text-xs font-medium truncate max-w-[120px]">{img.name}</span>
                       </div>
                       <button onClick={(e) => removeImage(e, img.id)} className="text-gray-400 hover:text-red-500 p-1">
                          <Trash2 className="w-3.5 h-3.5" />
                       </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Sliders Section */}
            <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-200">
              <h2 className="text-sm font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <Sliders className="w-4 h-4" /> Batch Adjustments
              </h2>
              
              <div className="space-y-6">
                {/* Color Threshold */}
                <div>
                  <div className="flex justify-between mb-1">
                    <label className="text-xs font-medium text-gray-700">Color Sensitivity</label>
                    <span className="text-xs text-gray-500">{options.colorThreshold}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={options.colorThreshold}
                    onChange={(e) => setOptions({...options, colorThreshold: Number(e.target.value)})}
                    className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-blue-600"
                  />
                  <p className="text-[10px] text-gray-500 mt-1">Applied to all images upon download.</p>
                </div>

                 {/* Toggles */}
                 <div className="flex flex-col gap-3">
                   <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-sm text-gray-700">Invert Grayscale</span>
                      <input 
                        type="checkbox" 
                        checked={options.invertGrayscale}
                        onChange={(e) => setOptions({...options, invertGrayscale: e.target.checked})}
                        className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                      />
                   </label>
                   <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-sm text-gray-700">Preserve Colors</span>
                      <input 
                        type="checkbox" 
                        checked={options.preserveColors}
                        onChange={(e) => setOptions({...options, preserveColors: e.target.checked})}
                        className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                      />
                   </label>
                   <label className="flex items-center justify-between cursor-pointer">
                      <span className="text-sm text-gray-700">Enhance Text Contrast</span>
                      <input 
                        type="checkbox" 
                        checked={options.enhanceContrast}
                        onChange={(e) => setOptions({...options, enhanceContrast: e.target.checked})}
                        className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                      />
                   </label>
                 </div>
              </div>
            </div>
            
            {/* Histogram - Only for active image */}
            {activeImage && <Histogram data={histogramData} />}
            
            {/* Action Buttons */}
            <div className="flex flex-col gap-2">
              <button
                onClick={downloadActiveImage}
                disabled={!processedImageSrc}
                className="w-full flex items-center justify-center gap-2 bg-gray-900 text-white py-3 rounded-xl hover:bg-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium shadow-md"
              >
                <Download className="w-4 h-4" />
                Download Current
              </button>
              
              {images.length > 1 && (
                <button
                  onClick={downloadBatch}
                  disabled={isProcessing}
                  className="w-full flex items-center justify-center gap-2 bg-indigo-600 text-white py-3 rounded-xl hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium shadow-md"
                >
                  <Archive className="w-4 h-4" />
                  {isProcessing ? 'Processing...' : `Download All (${images.length}) as ZIP`}
                </button>
              )}
            </div>
          </div>
        </aside>

        {/* Center - Preview Area */}
        <section className={`lg:col-span-6 flex flex-col h-full ${activeTab === 'editor' ? 'block' : 'hidden'} lg:block`}>
          <div className="flex-1 bg-gray-200/50 rounded-2xl border-2 border-dashed border-gray-300 flex items-center justify-center relative overflow-hidden group">
            
            {/* Camera Overlay */}
            {isCameraOpen && (
              <div className="absolute inset-0 z-50 bg-black flex flex-col items-center justify-center">
                 <video ref={videoRef} autoPlay playsInline className="w-full h-full object-cover" />
                 <div className="absolute bottom-6 flex gap-4">
                   <button onClick={capturePhoto} className="w-16 h-16 bg-white rounded-full border-4 border-gray-300 shadow-lg"></button>
                   <button onClick={stopCamera} className="px-4 py-2 bg-red-600 text-white rounded-full">Cancel</button>
                 </div>
              </div>
            )}

            {!activeImage ? (
              <div className="text-center p-8 pointer-events-none">
                <ImageIcon className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <h3 className="text-lg font-medium text-gray-900">No images</h3>
                <p className="text-sm text-gray-500">Upload multiple images to process them in batch.</p>
              </div>
            ) : (
               <div className="relative w-full h-full p-4 flex items-center justify-center">
                 {/* The Canvas (Hidden but functional for processing) */}
                 <canvas ref={canvasRef} className="hidden" />
                 
                 {/* The Display Image */}
                 <img 
                   src={processedImageSrc || activeImage.originalUrl} 
                   alt="Preview" 
                   className="max-w-full max-h-full object-contain shadow-2xl rounded-lg bg-[url('https://bg-patterns.netlify.app/squares.svg')] bg-white" 
                 />
                 
                 {/* Compare Button */}
                 <button 
                   className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-black/75 text-white px-4 py-2 rounded-full backdrop-blur-sm text-sm font-medium opacity-0 group-hover:opacity-100 transition-opacity z-10"
                   onMouseDown={() => setProcessedImageSrc(activeImage.originalUrl)}
                   onMouseUp={() => triggerProcessing()}
                   onTouchStart={() => setProcessedImageSrc(activeImage.originalUrl)}
                   onTouchEnd={() => triggerProcessing()}
                 >
                   Hold to Compare
                 </button>
               </div>
            )}
          </div>
        </section>

        {/* Right Sidebar - AI Panel */}
        <aside className={`lg:col-span-3 h-full ${activeTab === 'ai' ? 'block' : 'hidden'} lg:block`}>
          <GeminiPanel imageBase64={activeImage ? activeImage.originalUrl : null} />
        </aside>
      </main>
    </div>
  );
};

export default App;