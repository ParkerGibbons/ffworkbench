import type { FFmpegNode, FFmpegEdge, GraphState, ValidationError } from '$lib/types/graph';
import type { FFmpegCommand } from '$lib/types/ffmpeg';
import { generateFFmpegCommand } from './commandGenerator';
import { validateGraph } from './validation';

export function createGraphState() {
  // Core state using Svelte 5 runes
  let nodes = $state.raw<FFmpegNode[]>([]);
  let edges = $state.raw<FFmpegEdge[]>([]);
  let selectedNodeIds = $state<Set<string>>(new Set());

  // Derived state
  let ffmpegCommand = $derived(generateFFmpegCommand(nodes, edges));
  let validationErrors = $derived(validateGraph(nodes, edges));
  let isValid = $derived(validationErrors.filter(e => e.severity === 'error').length === 0);

  // Node map for quick lookups
  let nodeMap = $derived(new Map(nodes.map(n => [n.id, n])));

  // Edge map for quick lookups
  let edgeMap = $derived(new Map(edges.map(e => [e.id, e])));

  // Auto-save on state changes
  $effect(() => {
    // Debounce saving to avoid excessive localStorage writes
    const timeoutId = setTimeout(() => {
      saveToLocalStorage();
    }, 1000);

    return () => clearTimeout(timeoutId);
  });

  // Actions
  function addNode(node: FFmpegNode) {
    nodes = [...nodes, node];
  }

  function updateNode(id: string, updates: Partial<FFmpegNode>) {
    nodes = nodes.map(n =>
      n.id === id ? { ...n, ...updates } : n
    );
  }

  function deleteNode(id: string) {
    nodes = nodes.filter(n => n.id !== id);
    edges = edges.filter(e =>
      e.source !== id && e.target !== id
    );
    selectedNodeIds.delete(id);
  }

  function addEdge(edge: FFmpegEdge) {
    // Validate connection before adding
    if (validateEdgeConnection(edge, nodes)) {
      edges = [...edges, edge];
    }
  }

  function deleteEdge(id: string) {
    edges = edges.filter(e => e.id !== id);
  }

  function selectNode(id: string, multiSelect = false) {
    if (multiSelect) {
      const newSelected = new Set(selectedNodeIds);
      if (newSelected.has(id)) {
        newSelected.delete(id);
      } else {
        newSelected.add(id);
      }
      selectedNodeIds = newSelected;
    } else {
      selectedNodeIds = new Set([id]);
    }
  }

  function clearSelection() {
    selectedNodeIds = new Set();
  }

  function setSelectedNodeIds(ids: Set<string>) {
    selectedNodeIds = new Set(ids);
  }

  function duplicateSelectedNodes() {
    const selectedNodes = nodes.filter(n => selectedNodeIds.has(n.id));
    const newNodes = selectedNodes.map(node => ({
      ...node,
      id: `${node.id}_copy_${Date.now()}`,
      position: {
        x: node.position.x + 50,
        y: node.position.y + 50
      }
    }));

    nodes = [...nodes, ...newNodes];

    // Select the new nodes
    selectedNodeIds = new Set(newNodes.map(n => n.id));
  }

  function clearWorkbench() {
    nodes = [];
    edges = [];
    selectedNodeIds = new Set();
    clearLocalStorage();
  }

  function validateEdgeConnection(edge: FFmpegEdge, nodes: FFmpegNode[]): boolean {
    const sourceNode = nodes.find(n => n.id === edge.source);
    const targetNode = nodes.find(n => n.id === edge.target);

    if (!sourceNode || !targetNode) return false;

    // Check if handles are compatible
    if (edge.sourceHandle && edge.targetHandle) {
      const sourceStreamType = getStreamTypeFromHandle(edge.sourceHandle);
      const targetStreamType = getStreamTypeFromHandle(edge.targetHandle);

      if (sourceStreamType && targetStreamType) {
        return sourceStreamType === targetStreamType || targetStreamType === 'any';
      }
    }

    return true;
  }

  function getStreamTypeFromHandle(handleId: string): string | null {
    if (handleId.includes('video')) return 'video';
    if (handleId.includes('audio')) return 'audio';
    if (handleId.includes('subtitle')) return 'subtitle';
    return null;
  }

  function getNodesByType(type: string): FFmpegNode[] {
    return nodes.filter(n => n.type === type);
  }

  function getConnectedNodes(nodeId: string): FFmpegNode[] {
    const connectedNodeIds = new Set<string>();

    edges.forEach(edge => {
      if (edge.source === nodeId) {
        connectedNodeIds.add(edge.target);
      }
      if (edge.target === nodeId) {
        connectedNodeIds.add(edge.source);
      }
    });

    return nodes.filter(n => connectedNodeIds.has(n.id));
  }

  function exportGraph(): string {
    return JSON.stringify({ nodes, edges }, null, 2);
  }

  function importGraph(graphJson: string): boolean {
    try {
      const { nodes: importedNodes, edges: importedEdges } = JSON.parse(graphJson);

      // Validate imported data
      if (!Array.isArray(importedNodes) || !Array.isArray(importedEdges)) {
        return false;
      }

      nodes = importedNodes;
      edges = importedEdges;
      selectedNodeIds = new Set();

      return true;
    } catch (error) {
      console.error('Failed to import graph:', error);
      return false;
    }
  }

  // Persistence functions
  function saveToLocalStorage(): void {
    if (typeof window !== 'undefined') {
      try {
        const graphData = {
          nodes,
          edges,
          timestamp: Date.now()
        };
        localStorage.setItem('ffworkbench-graph', JSON.stringify(graphData));
      } catch (error) {
        console.error('Failed to save to localStorage:', error);
      }
    }
  }

  function loadFromLocalStorage(): boolean {
    if (typeof window !== 'undefined') {
      try {
        const savedData = localStorage.getItem('ffworkbench-graph');
        if (savedData) {
          const { nodes: savedNodes, edges: savedEdges } = JSON.parse(savedData);

          // Validate saved data
          if (Array.isArray(savedNodes) && Array.isArray(savedEdges)) {
            nodes = savedNodes;
            edges = savedEdges;
            selectedNodeIds = new Set();
            return true;
          }
        }
      } catch (error) {
        console.error('Failed to load from localStorage:', error);
      }
    }
    return false;
  }

  function clearLocalStorage(): void {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('ffworkbench-graph');
      } catch (error) {
        console.error('Failed to clear localStorage:', error);
      }
    }
  }

  return {
    // State
    get nodes() { return nodes; },
    set nodes(value) { nodes = value; },
    get edges() { return edges; },
    set edges(value) { edges = value; },
    get selectedNodeIds() { return selectedNodeIds; },

    // Derived state
    get ffmpegCommand() { return ffmpegCommand; },
    get validationErrors() { return validationErrors; },
    get isValid() { return isValid; },
    get nodeMap() { return nodeMap; },
    get edgeMap() { return edgeMap; },

    // Computed helpers
    get inputNodes() { return getNodesByType('input'); },
    get filterNodes() { return getNodesByType('filter'); },
    get outputNodes() { return getNodesByType('output'); },

    // Actions
    addNode,
    updateNode,
    deleteNode,
    addEdge,
    deleteEdge,
    selectNode,
    clearSelection,
    setSelectedNodeIds,
    duplicateSelectedNodes,

    // Utilities
    getConnectedNodes,
    exportGraph,
    importGraph,
    loadFromLocalStorage,
    clearWorkbench
  };
}
