import type { FFmpegNode, FFmpegEdge } from '$lib/types/graph';
import type { FFmpegCommand } from '$lib/types/ffmpeg';

export function generateFFmpegCommand(allNodes: FFmpegNode[], edges: FFmpegEdge[]): FFmpegCommand {
  const inputs = allNodes.filter(n => n.type === 'input');
  const filters = allNodes.filter(n => n.type === 'filter');
  const outputs = allNodes.filter(n => n.type === 'output');

  const command: FFmpegCommand = {
    inputs: [],
    filters: [],
    outputs: [],
    args: ['-y', '-hide_banner']
  };

  // Add inputs
  inputs.forEach(input => {
    const inFile = (input.data as any)?.file as string | undefined;
    if (inFile) {
      command.inputs.push(inFile);
      command.args.push('-i', inFile);
    }
  });

  // Build filter complex graph if we have filters
  if (filters.length > 0) {
    // Only include filters that are upstream (connected) to at least one output
    const upstreamFilterIds = collectUpstreamFilterIds(allNodes, edges, outputs.map(o => o.id));
    const connectedFilters = filters.filter(f => upstreamFilterIds.has(f.id));
    const filterGraph = buildFilterGraph(allNodes, connectedFilters, edges);
    if (filterGraph) {
      command.filters.push(filterGraph);
      command.args.push('-filter_complex', filterGraph);
    }
  }

  // Map outputs
  outputs.forEach((output, idx) => {
    const od = output.data as any;
    if (od?.file) {
      // Ensure output file has an extension; default to mp4 for H.264
      const hasExt = /\.[^\/\\]+$/.test(od.file as string);
      const outputPath = hasExt ? (od.file as string) : `${od.file}.mp4`;
      command.outputs.push(outputPath);

      // Add output-specific options
      if (od.videoCodec) {
        command.args.push('-c:v', String(od.videoCodec));
      }

      // We'll only add audio codec if an audio stream is mapped below
      const requestedAudioCodec = od.audioCodec as string | undefined;

      if (requestedAudioCodec) {
        command.args.push('-c:a', String(requestedAudioCodec));
      }

      if (od.preset) {
        command.args.push('-preset', String(od.preset));
      }

      if (od.crf != null) {
        command.args.push('-crf', String(od.crf));
      }

      if (od.bitrate) {
        command.args.push('-b:v', String(od.bitrate));
      }

      // Map streams to this output (may be multiple -map flags)
      const selectors = getStreamSelectors(allNodes, output, edges);
      if (selectors.length > 0) {
        selectors.forEach((sel) => {
          command.args.push('-map', sel);
        });
      }

      // If an audio codec was set but no audio selector is present, remove the -c:a we added
      if (requestedAudioCodec) {
        const hasAudio = selectors.some((s) => /:\s*a(\b|:)/.test(s));
        if (!hasAudio) {
          // remove last occurrence of -c:a and its value
          for (let i = command.args.length - 1; i >= 1; i--) {
            if (command.args[i - 1] === '-c:a') {
              command.args.splice(i - 1, 2);
              break;
            }
          }
        }
      }

      command.args.push(outputPath);
    }
  });

  return command;
}

function buildFilterGraph(allNodes: FFmpegNode[], filters: FFmpegNode[], edges: FFmpegEdge[]): string | null {
  if (filters.length === 0) return null;

  const filterChains: string[] = [];
  const sortedFilters = topologicalSort(allNodes, filters, edges);

  sortedFilters.forEach(filter => {
    const filterStr = buildFilterString(filter);
    if (!filterStr) return; // skip unknown/no-op filters

    const inputLabels = getFilterInputs(allNodes, filter, edges);
    const outputLabel = getFilterOutputLabel(filter);
    const chain = `${inputLabels}${filterStr}[${outputLabel}]`;
    filterChains.push(chain);
  });

  if (filterChains.length === 0) return null;
  return filterChains.join(';');
}

// Collect filter node IDs that feed into any of the given outputs (backwards traversal)
function collectUpstreamFilterIds(allNodes: FFmpegNode[], edges: FFmpegEdge[], outputIds: string[]): Set<string> {
  const idToNode = new Map(allNodes.map(n => [n.id, n]));
  const visited = new Set<string>();
  const result = new Set<string>();

  function visit(nodeId: string) {
    if (visited.has(nodeId)) return;
    visited.add(nodeId);
    const incoming = edges.filter(e => e.target === nodeId);
    for (const e of incoming) {
      const src = idToNode.get(e.source);
      if (!src) continue;
      if (src.type === 'filter') {
        result.add(src.id);
        visit(src.id);
      } else if (src.type === 'input' || src.type === 'split') {
        // stop at inputs/splits, but continue traversing beyond splits if needed
        visit(src.id);
      } else {
        visit(src.id);
      }
    }
  }

  outputIds.forEach(visit);
  return result;
}

function topologicalSort(allNodes: FFmpegNode[], nodes: FFmpegNode[], edges: FFmpegEdge[]): FFmpegNode[] {
  // Simple topological sort for filter graph
  // In a real implementation, you'd want a more robust algorithm

  const sorted: FFmpegNode[] = [];
  const visited = new Set<string>();
  const visiting = new Set<string>();

  function visit(node: FFmpegNode): boolean {
    if (visiting.has(node.id)) {
      // Cycle detected
      return false;
    }

    if (visited.has(node.id)) {
      return true;
    }

    visiting.add(node.id);

    // Visit dependencies (nodes that this node depends on)
    const dependencies = edges
      .filter(e => e.target === node.id)
      .map(e => allNodes.find(n => n.id === e.source))
      .filter(Boolean) as FFmpegNode[];

    for (const dep of dependencies) {
      if (!visit(dep)) {
        return false;
      }
    }

    visiting.delete(node.id);
    visited.add(node.id);
    sorted.push(node);

    return true;
  }

  // Visit all nodes
  for (const node of nodes) {
    if (!visited.has(node.id)) {
      if (!visit(node)) {
        // Cycle detected, return nodes in dependency order as best effort
        return nodes;
      }
    }
  }

  return sorted;
}

function getFilterInputs(allNodes: FFmpegNode[], filter: FFmpegNode, edges: FFmpegEdge[]): string {
  const inputEdges = edges.filter(e => e.target === filter.id);

  if (inputEdges.length === 0) {
    // No explicit inputs connected; treat filter as passthrough of 0:v
    return '[0:v]';
  }

  const labelsSet = new Set<string>();
  inputEdges.forEach((edge) => {
    const sourceNode = allNodes.find(n => n.id === edge.source);
    if (sourceNode) {
      const label = getOutputPadForFilterGraph(allNodes, sourceNode, edge.sourceHandle);
      if (label) {
        labelsSet.add(`[${label}]`);
      }
    }
  });

  const labels = Array.from(labelsSet);
  return labels.join('');
}

function getFilterOutputLabel(filter: FFmpegNode): string {
  // Generate a unique label for this filter's output
  return `${filter.id}_out`;
}

function buildFilterString(filter: FFmpegNode): string | null {
  const { filterName, params } = filter.data as any;

  if (!filterName) {
    return null; // skip
  }

  // Map friendly names to actual FFmpeg filters
  const filterAlias: Record<string, string> = {
    flip: 'vflip',
    blur: 'boxblur',
    sepia: 'colorchannelmixer'
  };
  const actualName = filterAlias[filterName] || filterName;

  // Special-case: sepia preset using colorchannelmixer
  if (filterName === 'sepia') {
    // Optional intensity parameter (0..1). Default 1 (full sepia)
    const intensityRaw = params?.intensity;
    const t = typeof intensityRaw === 'number' ? Math.min(1, Math.max(0, intensityRaw)) : 1;
    // Sepia target matrix
    const S = [
      0.393, 0.769, 0.189,
      0.349, 0.686, 0.168,
      0.272, 0.534, 0.131
    ];
    // Identity matrix
    const I = [
      1, 0, 0,
      0, 1, 0,
      0, 0, 1
    ];
    // Linear interpolate identity->sepia by t
    const M = S.map((s, i) => I[i] + (s - I[i]) * t);
    const mstr = M.map((v) => Number(v.toFixed(3))).join(':');
    return `${actualName}=${mstr}`;
  }

  // Special-case: grayscale to hue=s=0 (or format=gray)
  if (filterName === 'grayscale') {
    return 'hue=s=0';
  }

  if (Object.keys(params).length === 0) {
    return actualName;
  }

  const paramStr = Object.entries(params)
    .filter(([_, value]) => value !== undefined && value !== '')
    .map(([key, value]) => {
      const v = typeof value === 'number' ? String(value) : String(value);
      if (actualName === 'boxblur') {
        // Normalize option keys to ffmpeg-accepted names
        const keyMap: Record<string, string> = {
          luma_radius: 'lr',
          lr: 'lr',
          luma_power: 'lp',
          lp: 'lp',
          chroma_radius: 'cr',
          cr: 'cr',
          chroma_power: 'cp',
          cp: 'cp',
          alpha_radius: 'ar',
          ar: 'ar',
          alpha_power: 'ap',
          ap: 'ap'
        };
        const mappedKey = keyMap[key] || key;
        return `${mappedKey}=${v}`;
      }
      return `${key}=${v}`;
    })
    .join(':');

  return `${actualName}=${paramStr}`;
}

function getStreamSelectors(allNodes: FFmpegNode[], output: FFmpegNode, edges: FFmpegEdge[]): string[] {
  const inputEdges = edges.filter(e => e.target === output.id);

  if (inputEdges.length === 0) {
    // Fallback to map default video stream of first input
    return ['0:v:0'];
  }

  const selectorsSet = new Set<string>();

  inputEdges.forEach(edge => {
    const sourceNode = allNodes.find(n => n.id === edge.source);
    if (!sourceNode) return;

    if (sourceNode.type === 'input') {
      // Determine input index for this source node
      const inputIndex = allNodes.filter(n => n.type === 'input').findIndex(n => n.id === sourceNode.id);
      if (inputIndex >= 0) {
        if (edge.sourceHandle?.includes('video')) selectorsSet.add(`${inputIndex}:v:0`);
        if (edge.sourceHandle?.includes('audio')) selectorsSet.add(`${inputIndex}:a:0`);
      }
      return;
    }

    // For filters, map by labeled pad
    const label = getOutputLabelForNode(sourceNode, edge.sourceHandle);
    if (label) selectorsSet.add(`[${label}]`);
  });

  return Array.from(selectorsSet);
}

function getOutputLabelForNode(node: FFmpegNode, handleId?: string): string | null {
  switch (node.type) {
    case 'input':
      // Only used for -map selectors; not for filter graph
      if (handleId?.includes('video')) return 'v';
      if (handleId?.includes('audio')) return 'a';
      return 'v';

    case 'filter':
      return `${node.id}_out`;

    case 'split':
      // Split nodes need special handling
      return handleId?.replace('out-', '') || 'v';

    default:
      return null;
  }
}

// For filter graphs, inputs must reference stream pads like 0:v or 1:a
function getOutputPadForFilterGraph(allNodes: FFmpegNode[], node: FFmpegNode, handleId?: string): string | null {
  if (node.type === 'input') {
    const inputs = allNodes.filter(n => n.type === 'input');
    const inputIndex = inputs.findIndex(n => n.id === node.id);
    if (inputIndex < 0) return null;
    if (handleId?.includes('audio')) return `${inputIndex}:a`;
    return `${inputIndex}:v`;
  }
  if (node.type === 'filter') {
    return `${node.id}_out`;
  }
  return null;
}
