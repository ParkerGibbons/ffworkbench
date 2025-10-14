import type { FFmpegNode, FFmpegEdge, ValidationError } from '$lib/types/graph';

export function validateGraph(
  nodes: FFmpegNode[],
  edges: FFmpegEdge[]
): ValidationError[] {
  const errors: ValidationError[] = [];

  // 1. Check for disconnected nodes
  const connectedNodeIds = new Set<string>(
    edges.flatMap(e => [e.source, e.target])
  );

  nodes.forEach(node => {
    if (!connectedNodeIds.has(node.id) && node.type !== 'input') {
      errors.push({
        nodeId: node.id,
        severity: 'warning',
        message: `Node "${getNodeLabel(node)}" is not connected`,
        fix: 'Connect this node to the processing chain or remove it'
      });
    }
  });

  // 2. Validate each node has required parameters
  nodes.forEach(node => {
    const nodeErrors = validateNode(node);
    errors.push(...nodeErrors);
  });

  // 3. Validate stream type compatibility
  edges.forEach(edge => {
    const streamError = validateStreamConnection(edge, nodes);
    if (streamError) errors.push(streamError);
  });

  // 4. Check for cycles (FFmpeg doesn't support cycles)
  const cycleError = detectCycles(nodes, edges);
  if (cycleError) errors.push(cycleError);

  // 5. Ensure at least one output
  const hasOutput = nodes.some(n => n.type === 'output');
  if (!hasOutput) {
    errors.push({
      severity: 'error',
      message: 'Graph must have at least one output node',
      fix: 'Add an output node to specify where the result should be saved'
    });
  }

  // 6. Ensure at least one input
  const hasInput = nodes.some(n => n.type === 'input');
  if (!hasInput) {
    errors.push({
      severity: 'error',
      message: 'Graph must have at least one input node',
      fix: 'Add an input node to specify the source file'
    });
  }

  return errors;
}

function validateNode(node: FFmpegNode): ValidationError[] {
  const errors: ValidationError[] = [];

  switch (node.type) {
    case 'input':
      if (!node.data.file) {
        errors.push({
          nodeId: node.id,
          severity: 'error',
          message: 'Input node must specify a file',
          fix: 'Select an input file'
        });
      }
      break;

    case 'filter':
      const filterErrors = validateFilterNode(node);
      errors.push(...filterErrors);
      break;

    case 'output':
      if (!node.data.file) {
        errors.push({
          nodeId: node.id,
          severity: 'error',
          message: 'Output node must specify a destination file',
          fix: 'Enter an output file path'
        });
      }
      break;
  }

  return errors;
}

function validateFilterNode(node: FFmpegNode): ValidationError[] {
  const errors: ValidationError[] = [];
  const { filterName, params } = node.data as any;

  if (!filterName) {
    errors.push({
      nodeId: node.id,
      severity: 'error',
      message: 'Filter node must specify a filter type',
      fix: 'Choose a filter from the dropdown'
    });
    return errors; // Can't validate params without filter name
  }

  // Validate filter parameters based on filter metadata
  // This would be more comprehensive with actual FFmpeg metadata
  switch (filterName) {
    case 'scale':
      if (!params.w && !params.width) {
        errors.push({
          nodeId: node.id,
          severity: 'error',
          message: 'Scale filter requires width parameter',
          fix: 'Set width (w) parameter for scale filter'
        });
      }
      if (!params.h && !params.height) {
        errors.push({
          nodeId: node.id,
          severity: 'error',
          message: 'Scale filter requires height parameter',
          fix: 'Set height (h) parameter for scale filter'
        });
      }
      break;

    case 'overlay':
      if (params.x === undefined) {
        errors.push({
          nodeId: node.id,
          severity: 'warning',
          message: 'Overlay x position not set, using default (0)',
          fix: 'Set x parameter for overlay position'
        });
      }
      if (params.y === undefined) {
        errors.push({
          nodeId: node.id,
          severity: 'warning',
          message: 'Overlay y position not set, using default (0)',
          fix: 'Set y parameter for overlay position'
        });
      }
      break;
  }

  return errors;
}

function validateStreamConnection(
  edge: FFmpegEdge,
  nodes: FFmpegNode[]
): ValidationError | null {
  const sourceNode = nodes.find(n => n.id === edge.source);
  const targetNode = nodes.find(n => n.id === edge.target);

  if (!sourceNode || !targetNode) return null;

  // Check if handles are compatible
  const sourceHandle = edge.sourceHandle;
  const targetHandle = edge.targetHandle;

  if (sourceHandle && targetHandle) {
    const sourceStreamType = getStreamTypeFromHandle(sourceHandle);
    const targetStreamType = getStreamTypeFromHandle(targetHandle);

    if (sourceStreamType && targetStreamType) {
      // Basic compatibility check
      if (sourceStreamType !== targetStreamType && targetStreamType !== 'any') {
        return {
          edgeId: edge.id,
          severity: 'error',
          message: `Cannot connect ${sourceStreamType} stream to ${targetStreamType} input`,
          fix: `Use a ${targetStreamType} source or change the filter`
        };
      }
    }
  }

  return null;
}

function getStreamTypeFromHandle(handleId: string): string | null {
  if (handleId.includes('video') || handleId.includes('v')) return 'video';
  if (handleId.includes('audio') || handleId.includes('a')) return 'audio';
  if (handleId.includes('subtitle') || handleId.includes('s')) return 'subtitle';
  return null;
}

function detectCycles(nodes: FFmpegNode[], edges: FFmpegEdge[]): ValidationError | null {
  // Simple cycle detection
  const visited = new Set<string>();
  const visiting = new Set<string>();

  function hasCycle(nodeId: string): boolean {
    if (visiting.has(nodeId)) return true;
    if (visited.has(nodeId)) return false;

    visiting.add(nodeId);

    const outgoingEdges = edges.filter(e => e.source === nodeId);
    for (const edge of outgoingEdges) {
      if (hasCycle(edge.target)) {
        return true;
      }
    }

    visiting.delete(nodeId);
    visited.add(nodeId);
    return false;
  }

  for (const node of nodes) {
    if (!visited.has(node.id) && hasCycle(node.id)) {
      return {
        severity: 'error',
        message: 'Filter graph contains a cycle. FFmpeg filter graphs must be acyclic.',
        fix: 'Remove the cycle by reconnecting nodes or use a different filter structure'
      };
    }
  }

  return null;
}

function getNodeLabel(node: FFmpegNode): string {
  return node.data.label || node.type || node.id;
}
