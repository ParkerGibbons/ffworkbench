# FFmpeg Workbench Architecture

## Overview
A desktop application for visually building FFmpeg commands through a node-based graph interface.

## System Architecture

```
┌─────────────────────────────────────────┐
│         Svelte 5 Frontend               │
│  ┌───────────────────────────────────┐  │
│  │    Svelte Flow Node Editor        │  │
│  │  - Custom FFmpeg Nodes            │  │
│  │  - Graph State Management         │  │
│  │  - Real-time Validation           │  │
│  └───────────────────────────────────┘  │
│  ┌───────────────────────────────────┐  │
│  │    Command Generator              │  │
│  │  - Graph → FFmpeg Args            │  │
│  │  - Validation Engine              │  │
│  └───────────────────────────────────┘  │
└─────────────┬───────────────────────────┘
              │ IPC (Tauri)
              │
┌─────────────▼───────────────────────────┐
│         Rust Backend (Tauri)            │
│  ┌───────────────────────────────────┐  │
│  │    FFmpeg Executor                │  │
│  │  - Sidecar Process Management     │  │
│  │  - Progress Tracking              │  │
│  │  - Error Handling                 │  │
│  └───────────────────────────────────┘  │
│  ┌───────────────────────────────────┐  │
│  │    File System Access             │  │
│  │  - Secure Path Validation         │  │
│  │  - File I/O Operations            │  │
│  └───────────────────────────────────┘  │
└─────────────┬───────────────────────────┘
              │
              │
       ┌──────▼──────┐
       │   FFmpeg    │
       │  (Sidecar)  │
       └─────────────┘
```

## Data Flow

### 1. Graph Construction
User creates nodes (Input, Filter, Output) and connects them

### 2. Real-time Validation
```typescript
nodes/edges → validateGraph() → ValidationError[]
```

### 3. Command Generation
```typescript
nodes/edges → generateFFmpegCommand() → string[]
```

### 4. Execution
```typescript
Frontend: invoke('execute_ffmpeg', { args })
    ↓
Backend: spawn FFmpeg sidecar
    ↓
Progress: Parse stderr → emit events → Frontend
```

## Key Design Decisions

### Why Tauri?
- **Size**: 8x smaller than Electron
- **Performance**: Native Rust backend
- **Security**: Zero-trust permission model
- **Hardware Access**: Full GPU acceleration support

### Why Svelte Flow?
- **Maturity**: Production-ready, actively maintained
- **Svelte 5**: Built for modern Svelte with runes
- **Features**: Everything needed out of the box
- **Performance**: Optimized for large graphs

### Why Graph-Based?
- **Mental Model**: FFmpeg operations ARE graphs
- **Visualization**: See data flow clearly
- **Validation**: Easier to validate visually
- **Non-linear**: Complex operations intuitive

## State Management

### Graph State (Source of Truth)
```typescript
{
  nodes: Node[],        // FFmpeg operations
  edges: Edge[],        // Stream connections
  metadata: {           // FFmpeg capabilities
    filters: Map<string, FilterMetadata>,
    codecs: Map<string, CodecInfo>
  }
}
```

### Derived State
```typescript
ffmpegCommand: string[]    // Generated from graph
validationErrors: Error[]  // Current issues
isExecutable: boolean      // Can run FFmpeg?
```

### History State (Undo/Redo)
```typescript
{
  history: GraphState[],
  currentIndex: number
}
```

## Security Model

### Input Validation
1. Whitelist allowed filters
2. Validate parameter ranges
3. Sanitize file paths
4. Check for path traversal

### Tauri Permissions
```json
{
  "permissions": [
    "shell:allow-execute",  // FFmpeg only
    "fs:allow-read",        // Input files
    "fs:allow-write"        // Output files
  ]
}
```

### No Direct Shell Access
- All commands go through Rust backend
- No user-provided shell commands
- Parameterized arguments only

## Performance Considerations

### Frontend
- $state.raw() for nodes/edges (avoid deep reactivity)
- Debounced validation (300ms)
- Virtual scrolling for filter lists
- Lazy loading of FFmpeg metadata

### Backend
- Async command execution
- Streaming progress updates
- Efficient stderr parsing
- Process cleanup on errors

## Error Handling

### Validation Errors (Pre-execution)
- Missing required parameters
- Invalid stream connections
- Circular dependencies
- Unsupported operations

### Execution Errors (FFmpeg)
- Parse stderr for error messages
- Map to user-friendly descriptions
- Suggest fixes when possible
- Preserve FFmpeg output for debugging

## Testing Strategy

### Unit Tests
- Command generation logic
- Validation rules
- State management

### Integration Tests
- Tauri command invocations
- FFmpeg execution
- Progress tracking

### E2E Tests
- Complete workflows
- File I/O
- Error scenarios

## Future Enhancements
- Preset library (common operations)
- Command import (FFmpeg → graph)
- Batch processing
- Hardware acceleration UI
- Cloud encoding integration
