import type { FFmpegNode, FFmpegEdge } from '$lib/types/graph';

export type GraphPreset = { nodes: FFmpegNode[]; edges: FFmpegEdge[] };

export function applyPresetReplace(current: { nodes: FFmpegNode[]; edges: FFmpegEdge[] }, preset: GraphPreset) {
  return { nodes: preset.nodes, edges: preset.edges };
}

export function applyPresetAppend(current: { nodes: FFmpegNode[]; edges: FFmpegEdge[] }, preset: GraphPreset) {
  const offset = Date.now();
  const idMap = new Map<string, string>();
  const nodes = preset.nodes.map((n) => {
    const newId = `${n.id}_${offset}`;
    idMap.set(n.id, newId);
    return { ...n, id: newId, position: { x: n.position.x + 40, y: n.position.y + 40 } };
  });
  const edges = preset.edges.map((e) => ({ ...e, id: `${e.id}_${offset}`, source: idMap.get(e.source) || e.source, target: idMap.get(e.target) || e.target }));
  return { nodes: [...current.nodes, ...nodes], edges: [...current.edges, ...edges] };
}


