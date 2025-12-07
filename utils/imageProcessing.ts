import { HistogramData, ProcessingOptions } from '../types';

export const processImage = (
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  options: ProcessingOptions
): HistogramData[] => {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const histogram: Record<number, number> = {};

  // Initialize histogram buckets
  for (let i = 0; i < 256; i++) histogram[i] = 0;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    
    // Calculate luminance (perceived brightness)
    const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
    
    // Calculate Saturation (HSV model approximation)
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    const saturation = max === 0 ? 0 : delta / max; // 0.0 to 1.0

    let newR = r, newG = g, newB = b;

    const isColor = saturation > (options.colorThreshold / 100);

    if (options.preserveColors && isColor) {
      // It's a color, keep it exactly as is
      newR = r;
      newG = g;
      newB = b;
    } else if (options.invertGrayscale) {
      // It's grayscale (black/white/gray), invert it
      // Simple inversion: 255 - val
      newR = 255 - r;
      newG = 255 - g;
      newB = 255 - b;

      // Enhance contrast for text readability if requested
      if (options.enhanceContrast) {
        // Simple distinct cutoff logic
        // If it was very dark (now very light), make it pure white
        if (luminance < options.blackThreshold) {
           newR = 255; newG = 255; newB = 255;
        }
        // If it was very bright (now very dark), make it pure black
        else if (luminance > options.whiteThreshold) {
           newR = 0; newG = 0; newB = 0;
        }
      }
    }

    data[i] = newR;
    data[i + 1] = newG;
    data[i + 2] = newB;
    
    // Record histogram of the processed pixel
    const newLuminance = Math.floor(0.299 * newR + 0.587 * newG + 0.114 * newB);
    histogram[newLuminance] = (histogram[newLuminance] || 0) + 1;
  }

  ctx.putImageData(imageData, 0, 0);

  // Convert histogram to Recharts format
  return Object.keys(histogram).map(key => ({
    value: Number(key),
    count: histogram[Number(key)]
  }));
};

export const processImageOffscreen = async (
  sourceUrl: string,
  options: ProcessingOptions
): Promise<Blob | null> => {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
         resolve(null);
         return;
      }
      ctx.drawImage(img, 0, 0);
      
      // Use the existing logic to modify the canvas
      processImage(ctx, canvas.width, canvas.height, options);
      
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    };
    img.onerror = (e) => {
      console.error("Failed to load image for offscreen processing", e);
      resolve(null);
    };
    img.src = sourceUrl;
  });
};

export const fileToDataUrl = (file: File): Promise<string> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => resolve(e.target?.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};