import type { Node, Edge } from '@xyflow/svelte';
import type { StreamInfo, FilterMetadata } from './ffmpeg';

// Extended node data types for FFmpeg operations

export interface InputNodeData extends Record<string, unknown> {
  file: string;
  streams?: StreamInfo[];
  duration?: number;
  useVideoStream: boolean;
  useAudioStream: boolean;
  label?: string;
}

export interface FilterNodeData extends Record<string, unknown> {
  filterName: string;
  params: Record<string, any>;
  metadata?: FilterMetadata;
  label?: string;
  validationError?: string;
}

export interface OutputNodeData extends Record<string, unknown> {
  file: string;
  videoCodec?: string;
  audioCodec?: string;
  preset?: string;
  crf?: number;
  bitrate?: string;
  label?: string;
  validationError?: string;
}

export interface ConcatNodeData extends Record<string, unknown> {
  inputs: number;
  streamType: 'video' | 'audio' | 'both';
  label?: string;
  validationError?: string;
}

export interface SplitNodeData extends Record<string, unknown> {
  outputs: number;
  streamType: 'video' | 'audio';
  label?: string;
  validationError?: string;
}

// Union type for all node data
export type NodeData =
  | InputNodeData
  | FilterNodeData
  | OutputNodeData
  | ConcatNodeData
  | SplitNodeData;

// Extended node with our custom data
export interface FFmpegNode extends Omit<Node<Record<string, unknown>>, 'data'> {
  data: NodeData;
}

// Extended edge with stream type information
export interface FFmpegEdge extends Edge {
  sourceHandle?: string;
  targetHandle?: string;
  streamType?: StreamType;
}

// Graph state interface
export interface GraphState {
  nodes: FFmpegNode[];
  edges: FFmpegEdge[];
  selectedNodeIds: Set<string>;
}

// Validation types
export interface ValidationError {
  nodeId?: string;
  edgeId?: string;
  severity: 'error' | 'warning';
  message: string;
  fix?: string;
}

// History state for undo/redo
export interface HistoryState {
  past: GraphState[];
  present: GraphState;
  future: GraphState[];
}
