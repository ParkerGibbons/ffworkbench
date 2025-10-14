// Core FFmpeg types for the workbench

export type StreamType = 'video' | 'audio' | 'subtitle' | 'unknown';

export interface StreamInfo {
  index: number;
  type: StreamType;
  codec: string;
  width?: number;
  height?: number;
  sample_rate?: number;
  channels?: number;
  duration?: number;
}

export interface FilterMetadata {
  name: string;
  description: string;
  parameters: FilterParameter[];
  inputs: StreamType[];
  outputs: StreamType[];
}

export interface FilterParameter {
  name: string;
  type: 'int' | 'float' | 'string' | 'boolean' | 'enum';
  description: string;
  default?: any;
  min?: number;
  max?: number;
  options?: string[];
  required?: boolean;
}

export interface FFmpegCommand {
  inputs: string[];
  filters: string[];
  outputs: string[];
  args: string[];
}

export interface ProgressData {
  frame?: number;
  fps?: number;
  time?: string;
  percent?: number;
  size?: string;
  bitrate?: string;
  speed?: string;
}
