# FFmpeg Implementation Patterns

## Command Generation Patterns

### Basic Conversion
```typescript
// Graph: Input → Output
// Command: ffmpeg -i input.mp4 output.mp4

function generateBasicConversion(input: Node, output: Node): string[] {
  return [
    '-i', input.data.file,
    output.data.file
  ];
}
```

### With Codec Selection
```typescript
// Graph: Input → Output (with codec settings)
// Command: ffmpeg -i input.mp4 -c:v libx264 -crf 23 output.mp4

function generateWithCodec(input: Node, output: Node): string[] {
  const args = ['-i', input.data.file];

  if (output.data.videoCodec) {
    args.push('-c:v', output.data.videoCodec);
  }

  if (output.data.crf) {
    args.push('-crf', output.data.crf.toString());
  }

  args.push(output.data.file);
  return args;
}
```

### Simple Filter
```typescript
// Graph: Input → Scale Filter → Output
// Command: ffmpeg -i input.mp4 -vf scale=1280:720 output.mp4

function generateWithSimpleFilter(
  input: Node,
  filter: Node,
  output: Node
): string[] {
  return [
    '-i', input.data.file,
    '-vf', buildSimpleFilter(filter),
    output.data.file
  ];
}

function buildSimpleFilter(filter: Node): string {
  const { filterName, params } = filter.data;

  if (Object.keys(params).length === 0) {
    return filterName;
  }

  const paramStr = Object.entries(params)
    .map(([k, v]) => `${k}=${v}`)
    .join(':');

  return `${filterName}=${paramStr}`;
}
```

### Complex Filter Graph
```typescript
// Graph: Input → Multiple Filters → Output
// Command: ffmpeg -i input.mp4 -filter_complex "[0:v]scale=1280:720[scaled];[scaled]overlay[out]" -map "[out]" output.mp4

function generateComplexFilter(nodes: Node[], edges: Edge[]): string[] {
  const input = nodes.find(n => n.type === 'input');
  const filters = nodes.filter(n => n.type === 'filter');
  const output = nodes.find(n => n.type === 'output');

  const args = ['-i', input.data.file];

  // Build filter graph
  const filterGraph = buildFilterGraph(filters, edges);
  if (filterGraph) {
    args.push('-filter_complex', filterGraph);

    // Map the final output
    const finalLabel = getFinalOutputLabel(filters, edges);
    args.push('-map', `[${finalLabel}]`);
  }

  args.push(output.data.file);
  return args;
}

function buildFilterGraph(filters: Node[], edges: Edge[]): string {
  const chains: string[] = [];

  // Process filters in topological order
  const sorted = topologicalSort(filters, edges);

  sorted.forEach(filter => {
    const inputLabels = getInputLabels(filter, edges);
    const outputLabel = getOutputLabel(filter);

    const filterStr = buildFilterString(filter);
    const chain = `${inputLabels}${filterStr}[${outputLabel}]`;

    chains.push(chain);
  });

  return chains.join(';');
}
```

## Stream Handling Patterns

### Multiple Input Streams
```typescript
// Two inputs with stream selection
// Command: ffmpeg -i video.mp4 -i audio.mp3 -map 0:v -map 1:a output.mp4

function generateMultipleInputs(nodes: Node[]): string[] {
  const inputs = nodes.filter(n => n.type === 'input');
  const output = nodes.find(n => n.type === 'output');

  const args: string[] = [];

  // Add all inputs
  inputs.forEach(input => {
    args.push('-i', input.data.file);
  });

  // Map specific streams
  inputs.forEach((input, idx) => {
    if (input.data.useVideoStream) {
      args.push('-map', `${idx}:v`);
    }
    if (input.data.useAudioStream) {
      args.push('-map', `${idx}:a`);
    }
  });

  args.push(output.data.file);
  return args;
}
```

### Stream Copy (No Re-encoding)
```typescript
// Copy streams without re-encoding
// Command: ffmpeg -i input.mp4 -c copy -ss 00:00:10 -t 00:00:30 output.mp4

function generateStreamCopy(input: Node, output: Node): string[] {
  return [
    '-i', input.data.file,
    '-c', 'copy',  // Copy all streams
    ...(output.data.startTime ? ['-ss', output.data.startTime] : []),
    ...(output.data.duration ? ['-t', output.data.duration] : []),
    output.data.file
  ];
}
```

## Validation Patterns

### Parameter Validation
```typescript
function validateFilterParams(
  filter: Node,
  metadata: FilterMetadata
): ValidationError[] {
  const errors: ValidationError[] = [];
  const { params } = filter.data;

  metadata.parameters.forEach(paramDef => {
    const value = params[paramDef.name];

    // Required parameter missing
    if (paramDef.required && value === undefined) {
      errors.push({
        nodeId: filter.id,
        severity: 'error',
        message: `Missing required parameter: ${paramDef.name}`,
        fix: `Set ${paramDef.name} in the filter settings`
      });
    }

    // Type validation
    if (value !== undefined) {
      if (paramDef.type === 'int' && !Number.isInteger(value)) {
        errors.push({
          nodeId: filter.id,
          severity: 'error',
          message: `Parameter ${paramDef.name} must be an integer`,
          fix: `Use a whole number for ${paramDef.name}`
        });
      }

      // Range validation
      if (paramDef.min !== undefined && value < paramDef.min) {
        errors.push({
          nodeId: filter.id,
          severity: 'error',
          message: `${paramDef.name} must be >= ${paramDef.min}`,
          fix: `Increase ${paramDef.name} to at least ${paramDef.min}`
        });
      }
    }
  });

  return errors;
}
```

### Stream Type Validation
```typescript
function validateConnection(edge: Edge, nodes: Node[]): ValidationError | null {
  const source = nodes.find(n => n.id === edge.source);
  const target = nodes.find(n => n.id === edge.target);

  if (!source || !target) return null;

  // Get stream types
  const sourceType = getStreamType(source, edge.sourceHandle);
  const targetType = getStreamType(target, edge.targetHandle);

  // Check compatibility
  if (sourceType !== targetType && targetType !== 'any') {
    return {
      edgeId: edge.id,
      severity: 'error',
      message: `Cannot connect ${sourceType} stream to ${targetType} input`,
      fix: `Use a ${targetType} source or change the filter`
    };
  }

  return null;
}
```

## Progress Tracking Pattern

```typescript
function parseProgress(line: string): ProgressData | null {
  // Example line: "frame= 1234 fps= 30 q=28.0 size=  5120kB time=00:00:41.13 bitrate=1019.2kbits/s speed=1.0x"

  const frameMatch = line.match(/frame=\s*(\d+)/);
  const fpsMatch = line.match(/fps=\s*([\d.]+)/);
  const timeMatch = line.match(/time=(\d{2}):(\d{2}):([\d.]+)/);
  const sizeMatch = line.match(/size=\s*(\d+)kB/);

  if (!frameMatch) return null;

  const frame = parseInt(frameMatch[1]);
  const fps = fpsMatch ? parseFloat(fpsMatch[1]) : 0;

  let timeSeconds = 0;
  if (timeMatch) {
    const [, hours, minutes, seconds] = timeMatch;
    timeSeconds = parseInt(hours) * 3600 + parseInt(minutes) * 60 + parseFloat(seconds);
  }

  return {
    frame,
    fps,
    timeSeconds,
    sizeKB: sizeMatch ? parseInt(sizeMatch[1]) : 0
  };
}
```

## Error Handling Pattern

```typescript
function parseFFmpegError(stderr: string): string {
  // Common FFmpeg errors with user-friendly messages

  if (stderr.includes('No such file or directory')) {
    return 'Input file not found. Check the file path.';
  }

  if (stderr.includes('Invalid data found when processing input')) {
    return 'Input file is corrupted or invalid format.';
  }

  if (stderr.includes('Encoder') && stderr.includes('not found')) {
    const codecMatch = stderr.match(/Encoder '(\w+)' not found/);
    const codec = codecMatch ? codecMatch[1] : 'unknown';
    return `Codec '${codec}' is not available. Try a different codec.`;
  }

  if (stderr.includes('Permission denied')) {
    return 'Cannot access file. Check file permissions.';
  }

  // Return last line of stderr as fallback
  const lines = stderr.trim().split('\n');
  return lines[lines.length - 1];
}
```

## Common FFmpeg Command Patterns

### Trim Video
```
ffmpeg -i input.mp4 -ss 00:00:10 -t 00:00:30 -c copy output.mp4
```

### Scale Video
```
ffmpeg -i input.mp4 -vf scale=1280:720 output.mp4
```

### Convert to MP3
```
ffmpeg -i input.mp4 -vn -ar 44100 -ac 2 -b:a 192k output.mp3
```

### Extract Frame
```
ffmpeg -i input.mp4 -ss 00:00:10 -frames:v 1 frame.jpg
```

### Concatenate Videos
```
ffmpeg -f concat -safe 0 -i files.txt -c copy output.mp4
```
Where files.txt contains:
```
file 'video1.mp4'
file 'video2.mp4'
```

### Add Audio to Video
```
ffmpeg -i video.mp4 -i audio.mp3 -c:v copy -c:a aac -map 0:v:0 -map 1:a:0 output.mp4
```

### Hardware Acceleration (NVENC)
```
ffmpeg -i input.mp4 -c:v h264_nvenc -preset fast -b:v 5M output.mp4
```
