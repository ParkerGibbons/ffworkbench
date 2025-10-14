# Node System Documentation

## Node Types

### 1. Input Node
**Purpose**: Specify input media files

**Properties**:
```typescript
interface InputNodeData {
  file: string;              // File path
  streams: StreamInfo[];     // Detected streams
  duration: number;          // Duration in seconds
  useVideoStream: boolean;   // Include video
  useAudioStream: boolean;   // Include audio
}
```

**Handles**:
- Outputs: `video`, `audio` (based on available streams)

**Validation**:
- File must exist
- File must be readable
- At least one stream must be enabled

### 2. Filter Node
**Purpose**: Apply FFmpeg filters

**Properties**:
```typescript
interface FilterNodeData {
  filterName: string;                    // e.g., "scale", "overlay"
  params: Record<string, any>;          // Filter parameters
  metadata?: FilterMetadata;            // FFmpeg filter metadata
}
```

**Handles**:
- Inputs: Based on filter (e.g., scale has 1 video input)
- Outputs: Based on filter (e.g., scale has 1 video output)

**Validation**:
- Filter name must be valid
- All required parameters must be set
- Parameter values within allowed ranges
- Connected to appropriate stream types

### 3. Output Node
**Purpose**: Specify output file and encoding settings

**Properties**:
```typescript
interface OutputNodeData {
  file: string;              // Output file path
  videoCodec?: string;       // e.g., "libx264", "libx265"
  audioCodec?: string;       // e.g., "aac", "mp3"
  preset?: string;           // Encoding preset
  crf?: number;              // Quality (0-51)
  bitrate?: string;          // Target bitrate
}
```

**Handles**:
- Inputs: `video`, `audio` (accept multiple streams)

**Validation**:
- Output path must be writable
- At least one input connected
- Codec supported by FFmpeg

### 4. Utility Nodes

#### Concat Node
**Purpose**: Concatenate multiple inputs

```typescript
interface ConcatNodeData {
  inputs: number;            // Number of inputs
  streamType: 'video' | 'audio' | 'both';
}
```

#### Split Node
**Purpose**: Duplicate stream

```typescript
interface SplitNodeData {
  outputs: number;           // Number of outputs (2-4)
  streamType: 'video' | 'audio';
}
```

## Creating Custom Nodes

### Template Structure

```svelte
<!-- lib/nodes/CustomNode.svelte -->
<script lang="ts">
  import { Handle, Position, type NodeProps } from '@xyflow/svelte';

  // 1. Props (from parent graph)
  let { id, data }: NodeProps = $props();

  // 2. Local state
  let localValue = $state(data.initialValue || '');

  // 3. Sync changes back to parent
  $effect(() => {
    data.currentValue = localValue;
  });

  // 4. Handlers
  function handleChange(event: Event) {
    const target = event.target as HTMLInputElement;
    localValue = target.value;
  }
</script>

<!-- 5. Template -->
<div class="custom-node">
  <div class="node-header">
    <strong>{data.label || 'Custom Node'}</strong>
  </div>

  <div class="node-body">
    <input
      type="text"
      value={localValue}
      onchange={handleChange}
      class="nodrag"  <!-- Important: prevent dragging when interacting -->
    />
  </div>

  <!-- 6. Handles -->
  <Handle type="target" position={Position.Left} id="in" />
  <Handle type="source" position={Position.Right} id="out" />
</div>

<!-- 7. Styles -->
<style>
  .custom-node {
    background: white;
    border: 2px solid #ddd;
    border-radius: 8px;
    padding: 10px;
    min-width: 180px;
  }

  .node-header {
    font-weight: bold;
    margin-bottom: 8px;
    padding-bottom: 8px;
    border-bottom: 1px solid #eee;
  }

  .node-body {
    font-size: 12px;
  }

  input {
    width: 100%;
    padding: 4px;
  }
</style>
```

### Registering Custom Nodes

```typescript
// In main component
import InputNode from '$lib/nodes/InputNode.svelte';
import FilterNode from '$lib/nodes/FilterNode.svelte';
import OutputNode from '$lib/nodes/OutputNode.svelte';

const nodeTypes = {
  input: InputNode,
  filter: FilterNode,
  output: OutputNode
};

<SvelteFlow bind:nodes bind:edges {nodeTypes} />
```

## Node Communication

### Parent to Node (Props)
```typescript
// Parent sets data
nodes = [{
  id: '1',
  type: 'filter',
  data: {
    filterName: 'scale',
    params: { w: 1280, h: 720 }
  }
}];

// Node receives via $props()
let { id, data }: NodeProps = $props();
```

### Node to Parent (Updates)
```typescript
// Node updates data
$effect(() => {
  data.params = localParams;
});

// Parent reads updated data
$effect(() => {
  console.log('Node data changed:', nodes[0].data);
});
```

### Node to Node (via Edges)
```typescript
import { useNodesData, useNodeConnections } from '@xyflow/svelte';

// Get connected nodes
let { id } = $props();
let connections = useNodeConnections({ nodeId: id, type: 'target' });
let connectedData = useNodesData(connections.map(c => c.source));

// Use connected node data
let inputValue = $derived(connectedData[0]?.value || 0);
```

## Handle Configuration

### Simple Handles
```svelte
<!-- Single input, single output -->
<Handle type="target" position={Position.Left} />
<Handle type="source" position={Position.Right} />
```

### Multiple Handles
```svelte
<!-- Video and audio inputs -->
<Handle
  type="target"
  position={Position.Left}
  id="video"
  style="top: 20px; background: #4CAF50;"
/>
<Handle
  type="target"
  position={Position.Left}
  id="audio"
  style="top: 50px; background: #2196F3;"
/>
```

### Conditional Handles
```svelte
<script>
  let { data } = $props();
</script>

{#if data.hasVideoInput}
  <Handle type="target" position={Position.Left} id="video" />
{/if}

{#if data.hasAudioInput}
  <Handle type="target" position={Position.Left} id="audio" />
{/if}
```

### Connection Validation
```svelte
<Handle
  type="target"
  position={Position.Left}
  isConnectable={(connection) => {
    // Only allow video-to-video connections
    return connection.sourceHandle === 'video';
  }}
/>
```

## Styling Patterns

### Node States
```svelte
<script>
  let { selected, data } = $props();
  let hasError = $derived(data.validationError !== undefined);
</script>

<div
  class="node"
  class:selected
  class:error={hasError}
>
  <!-- Content -->
</div>

<style>
  .node {
    background: white;
    border: 2px solid #ddd;
    transition: all 0.2s;
  }

  .node.selected {
    border-color: #1976D2;
    box-shadow: 0 0 0 3px rgba(25, 118, 210, 0.2);
  }

  .node.error {
    border-color: #D32F2F;
  }
</style>
```

### Handle Styling by Type
```svelte
<Handle
  type="source"
  position={Position.Right}
  id="video"
  style="background: #4CAF50; width: 12px; height: 12px;"
/>

<Handle
  type="source"
  position={Position.Right}
  id="audio"
  style="background: #2196F3; width: 12px; height: 12px;"
/>
```

## Best Practices

### 1. Use nodrag Class
Prevent dragging when interacting with controls:
```svelte
<input class="nodrag" />
<select class="nodrag" />
<button class="nodrag" />
```

### 2. Debounce Expensive Updates
```typescript
let updateTimeout: ReturnType<typeof setTimeout>;

function debouncedUpdate(value: any) {
  clearTimeout(updateTimeout);
  updateTimeout = setTimeout(() => {
    data.value = value;
  }, 300);
}
```

### 3. Validate on Change
```typescript
$effect(() => {
  const errors = validateNodeData(data);
  data.validationError = errors.length > 0 ? errors[0] : undefined;
});
```

### 4. Provide Visual Feedback
```svelte
{#if data.validationError}
  <div class="error-message">
    {data.validationError.message}
  </div>
{/if}
```

### 5. Keep Nodes Focused
- Each node should do one thing
- Extract complex logic to utilities
- Keep render simple and fast

## Testing Nodes

```typescript
import { render } from '@testing-library/svelte';
import FilterNode from './FilterNode.svelte';

test('updates params on input change', async () => {
  const data = {
    filterName: 'scale',
    params: {}
  };

  const { getByLabelText } = render(FilterNode, {
    props: { id: '1', data }
  });

  const widthInput = getByLabelText('Width');
  await fireEvent.input(widthInput, { target: { value: '1920' } });

  expect(data.params.w).toBe(1920);
});
```
