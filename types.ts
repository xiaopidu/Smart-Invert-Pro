export interface ProcessingOptions {
  colorThreshold: number; // 0-100, determines what counts as "color" vs "grayscale"
  blackThreshold: number; // 0-255, dark cutoff
  whiteThreshold: number; // 0-255, bright cutoff
  invertGrayscale: boolean; // Whether to invert neutral tones
  preserveColors: boolean; // Whether to keep colored pixels as is
  enhanceContrast: boolean; // Simple gamma/contrast boost
}

export interface HistogramData {
  value: number;
  count: number;
}

export interface BatchImage {
  id: string;
  file: File;
  originalUrl: string;
  name: string;
}

export enum AppState {
  IDLE = 'IDLE',
  PROCESSING = 'PROCESSING',
  ANALYZING = 'ANALYZING',
}

export type Tab = 'editor' | 'ai';