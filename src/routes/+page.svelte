<script lang="ts">
	import { SvelteFlow, Background, BackgroundVariant, Controls, MiniMap } from '@xyflow/svelte';
	import type { Node as FlowNode, NodeTypes } from '@xyflow/svelte';
	import '@xyflow/svelte/dist/style.css';

	import { createGraphState } from '$lib/graph/graphState.svelte';
	import InputNode from '$lib/nodes/InputNode.svelte';
	import FilterNode from '$lib/nodes/FilterNode.svelte';
	import OutputNode from '$lib/nodes/OutputNode.svelte';
	import type { FFmpegNode, FFmpegEdge, NodeData, OutputNodeData } from '$lib/types/graph';
	import { theme, toggleTheme, getCurrentTheme } from '$lib/stores/theme';
	import { invoke } from '@tauri-apps/api/core';
	import { listen } from '@tauri-apps/api/event';
	import { onMount } from 'svelte';
	import { getVersion } from '@tauri-apps/api/app';
	import AddFilterDialog from '$lib/dialogs/AddFilterDialog.svelte';
	import HelpPanel from '$lib/panels/HelpPanel.svelte';
	import PresetsPanel from '$lib/panels/PresetsPanel.svelte';
	import { applyPresetReplace, applyPresetAppend, type GraphPreset } from '$lib/graph/presets';
	import { HelpCircle, FolderPlus, Play, BookOpen, LayoutTemplate, Moon, Sun } from 'lucide-svelte';

	// Tauri API availability check
	let tauriAvailable = $state(false);

	// Initialize graph state
	const graphState = createGraphState();

	// Load saved state on initialization and detect Tauri environment (v1/v2 safe)
	if (typeof window !== 'undefined') {
		graphState.loadFromLocalStorage();
	}

	onMount(async () => {
		try {
			// Detect via known globals first (v1/v2)
			const hasGlobal =
				typeof window !== 'undefined' &&
				('__TAURI__' in (window as any) || '__TAURI_INTERNALS__' in (window as any));
			if (hasGlobal) {
				tauriAvailable = true;
				return;
			}

			// Fallback: try calling a benign API; will throw on web
			const v = await getVersion();
			tauriAvailable = typeof v === 'string';
		} catch {
			tauriAvailable = false;
		}
	});

	// Theme management
	let currentTheme = $state(getCurrentTheme());
	theme.subscribe((t) => (currentTheme = t));

	// Processing state
	let isProcessing = $state(false);
	let processingProgress = $state(0);
	let processingStatus = $state('');
	let outputFile = $state('');
	let unlistenProgress: (() => void) | null = null;

	// Preview state
	let showPreview = $state(false);
	let previewFile = $state('');

	// Node types for Svelte Flow
	const nodeTypes = {
		input: InputNode,
		filter: FilterNode,
		output: OutputNode
	} as unknown as NodeTypes;

	// Default viewport settings
	let viewport = $state({ x: 0, y: 0, zoom: 1 });

	// Dynamically tune grid visibility based on zoom
	$effect(() => {
		const z = viewport?.zoom ?? 1;
		const opacity = Math.min(1, Math.max(0, (z - 0.5) / 0.5));
		if (typeof document !== 'undefined') {
			document.documentElement.style.setProperty('--grid-opacity', String(opacity));
			document.documentElement.style.setProperty('--svelte-flow-zoom', String(z));
			const posX = -(viewport?.x ?? 0) + 'px';
			const posY = -(viewport?.y ?? 0) + 'px';
			document.documentElement.style.setProperty('--grid-pos-x', posX);
			document.documentElement.style.setProperty('--grid-pos-y', posY);
		}
	});

	// Handle new node creation from toolbar
	function addNode(type: string, position: { x: number; y: number }) {
		const nodeId = `${type}_${Date.now()}`;
		const newNode: FFmpegNode = {
			id: nodeId,
			type,
			position,
			data: getDefaultNodeData(type)
		};

		graphState.addNode(newNode);
	}

	// Filter picker dialog
	let showFilterDialog = $state(false);
	function openFilterPicker() {
		showFilterDialog = true;
	}
	let showHelp = $state(false);
	function toggleHelp() {
		showHelp = !showHelp;
	}

	let showPresets = $state(false);
	function openPresets() {
		showPresets = true;
	}
	function loadPreset(preset: GraphPreset) {
		const next = applyPresetReplace({ nodes: graphState.nodes, edges: graphState.edges }, preset);
		graphState.nodes = next.nodes;
		graphState.edges = next.edges;
		showPresets = false;
	}
	function appendPreset(preset: GraphPreset) {
		const next = applyPresetAppend({ nodes: graphState.nodes, edges: graphState.edges }, preset);
		graphState.nodes = next.nodes;
		graphState.edges = next.edges;
	}

	function handleAddFilter(name: string) {
		const nodeId = `filter_${Date.now()}`;
		addNode('filter', { x: 100, y: 200 });
		// Find the most recently added filter and set its selected filter name
		const last = graphState.nodes[graphState.nodes.length - 1];
		if (last && last.type === 'filter') {
			graphState.updateNode(last.id, { data: { ...(last as any).data, filterName: name } as any });
		}
	}

	function getDefaultNodeData(type: string): NodeData {
		switch (type) {
			case 'input':
				return {
					file: '',
					useVideoStream: true,
					useAudioStream: true,
					label: 'Input'
				};
			case 'filter':
				return {
					filterName: '',
					params: {},
					label: 'Filter'
				};
			case 'output':
				return {
					file: '',
					videoCodec: 'libx264',
					audioCodec: 'aac',
					preset: 'fast',
					crf: 23,
					label: 'Output'
				};
			default:
				// Fallback to a valid minimal InputNodeData
				return { file: '', useVideoStream: true, useAudioStream: true, label: 'Node' };
		}
	}

	// Handle edge creation
	function onConnect(connection: any) {
		const newEdge: FFmpegEdge = {
			id: `edge_${Date.now()}`,
			source: connection.source,
			target: connection.target,
			sourceHandle: connection.sourceHandle,
			targetHandle: connection.targetHandle,
			type: 'default'
		};

		graphState.addEdge(newEdge);
	}

	// Handle node deletion
	function onDelete() {
		const selectedNodes = graphState.nodes.filter((n) => graphState.selectedNodeIds.has(n.id));
		selectedNodes.forEach((node) => {
			graphState.deleteNode(node.id);
		});
	}

	// Handle keyboard shortcuts
	function handleKeyDown(event: KeyboardEvent) {
		if (event.key === 'Delete' || event.key === 'Backspace') {
			onDelete();
		}

		// Ctrl+A to select all
		if (event.ctrlKey && event.key === 'a') {
			event.preventDefault();
			const allNodeIds = new Set(graphState.nodes.map((n) => n.id));
			// Replace selection method with a helper on graphState if available; otherwise iterate
			graphState.nodes.forEach((n) => graphState.selectNode(n.id, true));
		}

		// Ctrl+D to duplicate selected
		if (event.ctrlKey && event.key === 'd') {
			event.preventDefault();
			graphState.duplicateSelectedNodes();
		}

		// Cmd/Ctrl+K opens filter picker
		if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
			event.preventDefault();
			openFilterPicker();
		}
	}

	// Export/Import functionality
	function exportGraph() {
		const graphJson = graphState.exportGraph();
		const blob = new Blob([graphJson], { type: 'application/json' });
		const url = URL.createObjectURL(blob);
		const a = document.createElement('a');
		a.href = url;
		a.download = 'ffmpeg-workbench-graph.json';
		a.click();
		URL.revokeObjectURL(url);
	}

	function importGraph(event: Event) {
		const target = event.target as HTMLInputElement;
		const file = target.files?.[0];
		if (file) {
			const reader = new FileReader();
			reader.onload = (e) => {
				const content = e.target?.result as string;
				if (graphState.importGraph(content)) {
					alert('Graph imported successfully!');
				} else {
					alert('Failed to import graph. Please check the file format.');
				}
			};
			reader.readAsText(file);
		}
	}

	async function executeFFmpeg() {
		if (!graphState.isValid || isProcessing) return;

		let lastStderrLines: string[] = [];
		try {
			isProcessing = true;
			processingProgress = 0;
			processingStatus = 'Starting FFmpeg processing...';
			let stderrLines: string[] = [];

			// Validate Tauri runtime availability
			if (!tauriAvailable) {
				throw new Error(
					'Tauri runtime not available. Please run the desktop app with "pnpm tauri:dev", not the web version.'
				);
			}

			// Set up progress listener with proper error handling
			unlistenProgress = await listen('ffmpeg-progress', (event) => {
				try {
					const progress = event?.payload as any;

					if (!progress) return;

					// Handle the new JSON progress format
					if (progress.frame !== undefined) {
						// Calculate percentage based on frame progress (this is a rough estimate)
						// In a real implementation, you'd parse time to calculate actual percentage
						processingProgress = Math.min(95, (progress.frame / 1000) * 100); // Rough estimate
					}

					if (progress.time) {
						processingStatus = `Processing: ${progress.time}`;
					}

					// Show bitrate and speed info if available
					if (progress.bitrate || progress.speed) {
						const bitrate = progress.bitrate ? ` @ ${progress.bitrate}` : '';
						const speed = progress.speed ? ` (${progress.speed}x)` : '';
						processingStatus = `Processing: ${progress.time || '...'}${bitrate}${speed}`;
					}
				} catch (error) {
					console.error('Error processing progress event:', error);
				}
			});

			// Debug: listen to raw stderr lines for the current run
			const unlistenStderr = await listen('ffmpeg-stderr', (e) => {
				const line = String((e as any)?.payload || '');
				lastStderrLines.push(line);
				// Keep only the last ~50 lines
				if (lastStderrLines.length > 50) lastStderrLines.shift();
				console.debug('ffmpeg-stderr:', line);
			});

			// Show the full command in status for debugging
			processingStatus = `Running: ffmpeg ${graphState.ffmpegCommand.args.join(' ')}`;

			// If no explicit output path was set, use a temp file in user's Downloads
			if (!graphState.outputNodes[0]?.data.file) {
				const inputNode = graphState.inputNodes[0];
				const inPath: string = (inputNode?.data as any)?.file || '';
				const lastSlash = inPath.lastIndexOf('/');
				const dir = lastSlash >= 0 ? inPath.slice(0, lastSlash) : '';
				const name = lastSlash >= 0 ? inPath.slice(lastSlash + 1) : inPath || 'output';
				const base = name.replace(/\.[^/.]+$/, '');
				const suggested = `${dir ? dir : ''}/${base}-preview.mp4`;
				graphState.updateNode(graphState.outputNodes[0].id, {
					data: { ...graphState.outputNodes[0].data, file: suggested } as any
				});
			}

			// Execute FFmpeg command
			const result = await invoke('execute_ffmpeg', {
				args: graphState.ffmpegCommand.args
			});

			processingStatus = 'Processing complete!';
			outputFile = (graphState.outputNodes[0]?.data as OutputNodeData)?.file || '';
			previewFile = outputFile;

			// Show preview panel
			showPreview = true;
		} catch (error) {
			processingStatus = `Error: ${error instanceof Error ? error.message : String(error)}`;
			// Surface up to 3 last stderr lines to help diagnose
			if (lastStderrLines.length > 0) {
				const tail = lastStderrLines.slice(-3).join('\n');
				processingStatus += `\n\nLast stderr:\n${tail}`;
			}
			console.error(
				'FFmpeg execution failed:',
				error,
				'\
Last lines:',
				lastStderrLines.slice(-5)
			);

			// If it's a Tauri API error, provide more specific guidance
			if (
				error instanceof Error &&
				(error.message.includes('Tauri API not available') ||
					error.message.includes('Tauri runtime not available'))
			) {
				processingStatus +=
					'\n\nMake sure you are running the desktop app (pnpm tauri:dev), not just the web version (pnpm dev).';
			}
		} finally {
			isProcessing = false;
			if (unlistenProgress) {
				try {
					unlistenProgress();
				} catch (e) {
					console.error('Error cleaning up progress listener:', e);
				}
				unlistenProgress = null;
			}
			try {
				// cleanup stderr listener if set
				// @ts-ignore
				unlistenStderr && unlistenStderr();
			} catch {}
		}
	}

	async function openFile(path: string) {
		try {
			await invoke('open_file', { path });
		} catch (error) {
			console.error('Failed to open file:', error);
		}
	}

	function closePreview() {
		showPreview = false;
		previewFile = '';
	}

	function getFileExtension(filename: string): string {
		return filename.split('.').pop()?.toLowerCase() || '';
	}

	function isVideoFile(filename: string): boolean {
		const videoExts = ['mp4', 'avi', 'mov', 'mkv', 'webm', 'flv', 'wmv'];
		return videoExts.includes(getFileExtension(filename));
	}

	function isAudioFile(filename: string): boolean {
		const audioExts = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma'];
		return audioExts.includes(getFileExtension(filename));
	}
</script>

<svelte:window onkeydown={handleKeyDown} />

<div class="app">
	<!-- Toolbar -->
	<div class="toolbar">
		<div class="toolbar-section">
			<h1>ff-workbench</h1>
		</div>

		<div class="toolbar-section">
			<button
				class="toolbar-btn icon"
				onclick={() => addNode('input', { x: 100, y: 100 })}
				title="Add Input"
			>
				<FolderPlus size={16} />
				<span>Input</span>
			</button>
			<button class="toolbar-btn icon" onclick={openFilterPicker} title="Add Filter">
				<BookOpen size={16} />
				<span>Filter</span>
			</button>
			<button
				class="toolbar-btn icon"
				onclick={() => addNode('output', { x: 100, y: 300 })}
				title="Add Output"
			>
				<FolderPlus size={16} />
				<span>Output</span>
			</button>
			<button class="toolbar-btn icon" onclick={toggleHelp} title="Help">
				<HelpCircle size={16} />
				<span>Help</span>
			</button>
			<button class="toolbar-btn icon" onclick={openPresets} title="Presets">
				<LayoutTemplate size={16} />
				<span>Presets</span>
			</button>
		</div>

		<div class="toolbar-section">
			<button
				class="toolbar-btn"
				onclick={onDelete}
				disabled={graphState.selectedNodeIds.size === 0}
			>
				Delete
			</button>
			<button class="toolbar-btn" onclick={exportGraph}>Export</button>
			<label class="toolbar-btn file-input-label">
				Import
				<input type="file" accept=".json" onchange={importGraph} style="display: none;" />
			</label>
			<button class="toolbar-btn" onclick={() => graphState.clearWorkbench()}> Clear All </button>
		</div>

		<div class="toolbar-section">
			<button class="toolbar-btn icon" onclick={toggleTheme} title="Theme">
				{#if $theme === 'light'}<Moon size={16} />{:else}<Sun size={16} />{/if}
				<span>{$theme === 'light' ? 'Dark' : 'Light'}</span>
			</button>
			<button
				class="toolbar-btn primary"
				onclick={executeFFmpeg}
				disabled={!graphState.isValid || isProcessing}
				title={tauriAvailable
					? 'Process files with FFmpeg'
					: 'Tauri runtime not available - run with pnpm tauri:dev'}
			>
				<Play size={16} />
				<span>{isProcessing ? 'Processing…' : 'Process Files'}</span>
			</button>
		</div>
	</div>

	<!-- Main Flow Editor -->
	<div class="flow-container">
		<SvelteFlow
			bind:nodes={graphState.nodes}
			bind:edges={graphState.edges}
			{nodeTypes}
			bind:viewport
			onconnect={onConnect}
			fitView
			attributionPosition="bottom-left"
		>
			<Background variant={BackgroundVariant.Dots} size={1} gap={24} />
			<Controls />
			<MiniMap />
		</SvelteFlow>
	</div>

	<!-- Status Bar -->
	<div class="status-bar">
		<div class="status-item">
			<span>Nodes: {graphState.nodes.length}</span>
		</div>
		<div class="status-item">
			<span>Edges: {graphState.edges.length}</span>
		</div>
		<div class="status-item">
			{#if graphState.validationErrors.length > 0}
				<span class="error"
					>Errors: {graphState.validationErrors.filter((e) => e.severity === 'error').length}</span
				>
			{:else}
				<span class="success">Valid</span>
			{/if}
		</div>
		<div class="status-item">
			<span>Selected: {graphState.selectedNodeIds.size}</span>
		</div>
		<div class="status-item">
			<span class={tauriAvailable ? 'success' : 'warning'}>
				{tauriAvailable ? 'Desktop' : 'Web Only'}
			</span>
		</div>
	</div>

	<!-- Processing Status Panel -->
	{#if isProcessing || processingStatus}
		<div class="processing-panel">
			<h3>Processing Status</h3>
			<div class="processing-content">
				<div class="processing-status">
					<span class="status-text">{processingStatus}</span>
				</div>
				{#if isProcessing}
					<div class="progress-container">
						<div class="progress-bar">
							<div class="progress-fill" style="width: {processingProgress}%"></div>
						</div>
						<span class="progress-text">{Math.round(processingProgress)}%</span>
					</div>
				{/if}
				{#if outputFile}
					<div class="output-info">
						<span class="output-label">Output:</span>
						<span class="output-path" title={outputFile}>{outputFile.split('/').pop()}</span>
					</div>
				{/if}
			</div>
		</div>
	{/if}

	<!-- Preview Panel -->
	{#if showPreview && previewFile}
		<div class="preview-panel">
			<div class="preview-header">
				<h3>Processing Complete</h3>
				<button class="preview-close" onclick={closePreview}>×</button>
			</div>
			<div class="preview-content">
				<div class="preview-file-info">
					<div class="preview-icon" aria-hidden="true"></div>
					<div class="preview-details">
						<div class="preview-filename">{previewFile.split('/').pop()}</div>
						<div class="preview-path" title={previewFile}>{previewFile}</div>
						<div class="preview-actions">
							<button class="preview-btn primary" onclick={() => openFile(previewFile)}>
								Open File
							</button>
							<button class="preview-btn secondary" onclick={closePreview}> Done </button>
						</div>
					</div>
				</div>
			</div>
		</div>
	{/if}

	<!-- Add Filter Picker -->
	<AddFilterDialog
		open={showFilterDialog}
		onSelect={handleAddFilter}
		onClose={() => {
			showFilterDialog = false;
		}}
	/>

	<PresetsPanel
		open={showPresets}
		onClose={() => (showPresets = false)}
		onLoad={loadPreset}
		onAppend={appendPreset}
	/>

	<!-- Help Panel -->
	<HelpPanel
		open={showHelp}
		onClose={() => {
			showHelp = false;
		}}
	/>

	<!-- Validation Errors Panel -->
	{#if graphState.validationErrors.length > 0}
		<div class="validation-panel">
			<h3>Validation Issues</h3>
			<div class="error-list">
				{#each graphState.validationErrors as error}
					<div
						class="error-item"
						class:error={error.severity === 'error'}
						class:warning={error.severity === 'warning'}
					>
						<span class="error-message">{error.message}</span>
						{#if error.fix}
							<span class="error-fix">{error.fix}</span>
						{/if}
					</div>
				{/each}
			</div>
		</div>
	{/if}
</div>

<style>
	.app {
		height: 100vh;
		display: flex;
		flex-direction: column;
		font-family: 'Berkeley Mono', monospace;
		background: var(--bg-primary);
		color: var(--text-primary);
		transition:
			background-color 0.3s ease,
			color 0.3s ease;
	}

	.toolbar {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 12px 20px;
		background: var(--bg-secondary);
		border-bottom: 1px solid var(--border-color);
		gap: 20px;
		position: sticky;
		top: 0;
		z-index: 100;
		backdrop-filter: saturate(120%) blur(2px);
	}

	.toolbar-section {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.toolbar h1 {
		margin: 0;
		font-size: 18px;
		font-weight: 600;
		color: var(--text-primary);
	}

	.toolbar-btn {
		padding: 6px 12px;
		border: 1px solid var(--border-color);
		background: var(--bg-primary);
		border-radius: 4px;
		cursor: pointer;
		font-size: 12px;
		transition: all 0.2s;
	}

	.toolbar-btn.icon {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}

	.toolbar-btn:hover {
		background: var(--bg-tertiary);
	}

	.toolbar-btn:disabled {
		opacity: 0.5;
		cursor: not-allowed;
	}

	.toolbar-btn.primary {
		background: var(--accent-primary);
		color: white;
		border-color: var(--accent-primary);
	}

	.toolbar-btn.primary:hover {
		background: var(--accent-hover);
	}

	.file-input-label {
		cursor: pointer;
	}

	.flow-container {
		flex: 1;
		background: var(--bg-secondary);
	}

	.status-bar {
		display: flex;
		align-items: center;
		padding: 8px 20px;
		background: var(--bg-tertiary);
		border-top: 1px solid var(--border-color);
		gap: 20px;
		font-size: 12px;
	}

	.status-item {
		color: var(--text-secondary);
		min-width: 0;
	}

	.status-item > span {
		display: inline-block;
		max-width: 20vw;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.error {
		color: var(--danger);
		font-weight: 500;
	}

	.success {
		color: var(--success);
		font-weight: 500;
	}

	.validation-panel {
		position: absolute;
		top: 60px;
		right: 20px;
		width: 300px;
		background: var(--bg-primary);
		border: 1px solid var(--border-color);
		border-radius: 8px;
		box-shadow: 0 4px 12px var(--shadow-lg);
		z-index: 1000;
	}

	.validation-panel h3 {
		margin: 0;
		padding: 12px;
		background: var(--bg-secondary);
		border-bottom: 1px solid var(--border-color);
		font-size: 14px;
	}

	.error-list {
		max-height: 200px;
		overflow-y: auto;
	}

	.error-item {
		padding: 8px 12px;
		border-bottom: 1px solid #f0f0f0;
		font-size: 12px;
	}

	.error-item.warning {
		background: rgba(255, 193, 7, 0.1);
		border-left: 3px solid var(--warning);
	}

	.error-item.error {
		background: rgba(220, 53, 69, 0.1);
		border-left: 3px solid var(--danger);
	}

	.error-message {
		display: block;
		color: var(--text-primary);
		margin-bottom: 2px;
	}

	.error-fix {
		display: block;
		color: var(--text-secondary);
		font-style: italic;
		font-size: 11px;
	}
	/* Canvas pane fallback dot grid */
	:global(.svelte-flow__pane) {
		background-color: var(--canvas-bg) !important;
		background-image: radial-gradient(
			circle at center,
			color-mix(
					in oklab,
					var(--canvas-dot),
					transparent calc(100% - (var(--grid-opacity, 1) * 100%))
				)
				1px,
			transparent 1px
		) !important;
		background-size: calc(var(--canvas-gap) * (1 / var(--svelte-flow-zoom, 1)))
			calc(var(--canvas-gap) * (1 / var(--svelte-flow-zoom, 1))) !important;
	}

	/* Focus ring & reduced motion */
	:global(button:focus-visible) {
		outline: 2px solid var(--accent-primary);
		outline-offset: 2px;
	}

	@media (prefers-reduced-motion: reduce) {
		.app,
		.toolbar-btn,
		.preview-btn,
		.progress-fill {
			transition: none;
		}
	}

	/* Svelte Flow customizations */
	:global(.svelte-flow) {
		font-family: 'Berkeley Mono', monospace;
	}

	:global(.svelte-flow__node) {
		font-size: 12px;
	}

	:global(.svelte-flow__edge-text) {
		font-size: 10px;
	}

	/* CSS Variables for theming */
	:root {
		--bg-primary: #ffffff;
		--bg-secondary: #f8f9fa;
		--bg-tertiary: #e9ecef;
		--text-primary: #212529;
		--text-secondary: #6c757d;
		--text-muted: #adb5bd;
		--border-color: #dee2e6;
		--border-light: #f1f3f4;
		--accent-primary: #007bff;
		--accent-hover: #0056b3;
		--success: #28a745;
		--warning: #ffc107;
		--danger: #dc3545;
		--shadow: rgba(0, 0, 0, 0.1);
		--shadow-lg: rgba(0, 0, 0, 0.15);
	}

	/* Dark mode variables */
	:root[data-theme='dark'] {
		--bg-primary: #1a1a1a;
		--bg-secondary: #2d2d2d;
		--bg-tertiary: #404040;
		--text-primary: #ffffff;
		--text-secondary: #b3b3b3;
		--text-muted: #888888;
		--border-color: #444444;
		--border-light: #333333;
		--accent-primary: #0d6efd;
		--accent-hover: #0b5ed7;
		--success: #198754;
		--warning: #ffc107;
		--danger: #dc3545;
		--shadow: rgba(0, 0, 0, 0.3);
		--shadow-lg: rgba(0, 0, 0, 0.5);
	}

	/* Theme-aware styles */
	.toolbar {
		background: var(--bg-secondary);
		border-bottom: 1px solid var(--border-color);
		box-shadow: 0 2px 4px var(--shadow);
	}

	.toolbar h1 {
		color: var(--text-primary);
	}

	.toolbar-btn {
		background: var(--bg-primary);
		border-color: var(--border-color);
		color: var(--text-primary);
	}

	.toolbar-btn:hover {
		background: var(--bg-tertiary);
	}

	.toolbar-btn.primary {
		background: var(--accent-primary);
		border-color: var(--accent-primary);
		color: white;
	}

	.toolbar-btn.primary:hover {
		background: var(--accent-hover);
	}

	.flow-container {
		background: var(--bg-secondary);
	}

	.status-bar {
		background: var(--bg-tertiary);
		border-top: 1px solid var(--border-color);
	}

	.status-item {
		color: var(--text-secondary);
	}

	.error {
		color: var(--danger);
	}

	.success {
		color: var(--success);
	}

	.warning {
		color: var(--warning);
	}

	.validation-panel {
		background: var(--bg-primary);
		border-color: var(--border-color);
		box-shadow: 0 4px 12px var(--shadow-lg);
	}

	.validation-panel h3 {
		background: var(--bg-secondary);
		border-bottom: 1px solid var(--border-color);
		color: var(--text-primary);
	}

	.error-item.warning {
		background: rgba(255, 193, 7, 0.1);
		border-left-color: var(--warning);
	}

	.error-item.error {
		background: rgba(220, 53, 69, 0.1);
		border-left-color: var(--danger);
	}

	.error-message {
		color: var(--text-primary);
	}

	.error-fix {
		color: var(--text-secondary);
	}

	/* Processing Panel */
	.processing-panel {
		position: absolute;
		top: 60px;
		right: 20px;
		width: 350px;
		background: var(--bg-primary);
		border: 1px solid var(--border-color);
		border-radius: 8px;
		box-shadow: 0 4px 12px var(--shadow-lg);
		z-index: 1000;
	}

	.processing-panel h3 {
		margin: 0;
		padding: 12px;
		background: var(--accent-primary);
		color: white;
		border-bottom: 1px solid var(--border-color);
		font-size: 14px;
		border-radius: 8px 8px 0 0;
	}

	.processing-content {
		padding: 16px;
	}

	.processing-status {
		margin-bottom: 12px;
	}

	.status-text {
		font-size: 13px;
		color: var(--text-primary);
		font-weight: 500;
		white-space: pre-wrap;
	}

	.progress-container {
		display: flex;
		align-items: center;
		gap: 8px;
		margin-bottom: 12px;
	}

	.progress-bar {
		flex: 1;
		height: 8px;
		background: var(--bg-tertiary);
		border-radius: 4px;
		overflow: hidden;
	}

	.progress-fill {
		height: 100%;
		background: var(--accent-primary);
		transition: width 0.3s ease;
		border-radius: 4px;
	}

	.progress-text {
		font-size: 12px;
		color: var(--text-secondary);
		font-weight: 600;
		min-width: 35px;
		text-align: right;
	}

	.output-info {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 8px;
		background: var(--bg-secondary);
		border-radius: 6px;
		border: 1px solid var(--border-light);
	}

	.output-label {
		font-size: 12px;
		color: var(--text-secondary);
		font-weight: 500;
	}

	.output-path {
		flex: 1;
		font-size: 12px;
		color: var(--text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* Preview Panel */
	.preview-panel {
		position: absolute;
		top: 50%;
		left: 50%;
		transform: translate(-50%, -50%);
		width: 500px;
		max-width: 90vw;
		background: var(--bg-primary);
		border: 1px solid var(--border-color);
		border-radius: 12px;
		box-shadow: 0 8px 32px var(--shadow-lg);
		z-index: 2000;
	}

	.preview-header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 16px 20px;
		border-bottom: 1px solid var(--border-color);
	}

	.preview-header h3 {
		margin: 0;
		font-size: 16px;
		color: var(--text-primary);
	}

	.preview-close {
		background: none;
		border: none;
		font-size: 24px;
		color: var(--text-secondary);
		cursor: pointer;
		padding: 0;
		width: 32px;
		height: 32px;
		display: flex;
		align-items: center;
		justify-content: center;
		border-radius: 50%;
		transition: all 0.2s;
	}

	.preview-close:hover {
		background: var(--bg-tertiary);
		color: var(--text-primary);
	}

	.preview-content {
		padding: 20px;
	}

	.preview-file-info {
		display: flex;
		align-items: center;
		gap: 16px;
	}

	.preview-icon {
		font-size: 48px;
		flex-shrink: 0;
	}

	.preview-details {
		flex: 1;
		min-width: 0;
	}

	.preview-filename {
		font-size: 16px;
		font-weight: 600;
		color: var(--text-primary);
		margin-bottom: 4px;
		word-break: break-all;
	}

	.preview-path {
		font-size: 12px;
		color: var(--text-secondary);
		margin-bottom: 16px;
		word-break: break-all;
	}

	.preview-actions {
		display: flex;
		gap: 8px;
	}

	.preview-btn {
		padding: 8px 16px;
		border: 1px solid var(--border-color);
		border-radius: 6px;
		font-size: 12px;
		cursor: pointer;
		transition: all 0.2s;
	}

	.preview-btn.primary {
		background: var(--accent-primary);
		color: white;
		border-color: var(--accent-primary);
	}

	.preview-btn.primary:hover {
		background: var(--accent-hover);
	}

	.preview-btn.secondary {
		background: var(--bg-primary);
		color: var(--text-primary);
	}

	.preview-btn.secondary:hover {
		background: var(--bg-tertiary);
	}

	/* Node theming */
	:global(.svelte-flow__node) {
		background: var(--bg-primary) !important;
		border-color: var(--border-color) !important;
		color: var(--text-primary) !important;
	}

	:global(.svelte-flow__node.selected) {
		border-color: var(--accent-primary) !important;
		box-shadow:
			0 0 0 2px color-mix(in oklab, var(--accent-primary), transparent 60%),
			0 0 12px color-mix(in oklab, var(--accent-primary), transparent 82%) !important;
	}

	:global(.svelte-flow__edge-path) {
		stroke: var(--border-color) !important;
		filter: drop-shadow(0 0 2px color-mix(in oklab, var(--accent-primary), transparent 85%));
	}

	:global(.svelte-flow__edge-text) {
		background: var(--bg-primary) !important;
		color: var(--text-primary) !important;
		border-color: var(--border-color) !important;
	}

	:global(.svelte-flow__controls) {
		background: var(--bg-primary) !important;
		border-color: var(--border-color) !important;
	}

	:global(.svelte-flow__controls-button) {
		background: var(--bg-secondary) !important;
		border-color: var(--border-color) !important;
		color: var(--text-primary) !important;
	}

	:global(.svelte-flow__controls-button:hover) {
		background: var(--bg-tertiary) !important;
	}

	:global(.svelte-flow__minimap) {
		background: var(--bg-primary) !important;
		border-color: var(--border-color) !important;
	}

	:global(.svelte-flow__minimap-mask) {
		fill: var(--bg-secondary) !important;
	}

	:global(.svelte-flow__minimap-node) {
		fill: var(--accent-primary) !important;
		stroke: none !important;
	}
</style>
