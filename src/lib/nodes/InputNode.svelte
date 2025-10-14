<script lang="ts">
	import { Handle, Position, type NodeProps } from '@xyflow/svelte';
	import type { InputNodeData } from '$lib/types/graph';
	import { listen } from '@tauri-apps/api/event';
	import { onMount, onDestroy } from 'svelte';
	import { invoke } from '@tauri-apps/api/core';
	import type { MediaProbe } from '$lib/types/media';
	import { extractBasicInfo } from '$lib/types/media';

	let { id, data, selected }: NodeProps = $props();
	// Narrow the data type locally
	let inputData = data as unknown as InputNodeData;

	// Local state
	let filePath = $state(inputData.file || '');
	let useVideo = $state(inputData.useVideoStream ?? true);
	let useAudio = $state(inputData.useAudioStream ?? true);
	let isDragOver = $state(false);
	let fileInfo = $state<{
		size?: number;
		type?: string;
		duration?: string;
		w?: number;
		h?: number;
		thumb?: string;
	} | null>(null);

	// Sync changes back to parent data
	$effect(() => {
		(data as any).file = filePath;
		(data as any).useVideoStream = useVideo;
		(data as any).useAudioStream = useAudio;
	});

	async function handleFileSelect() {
		console.log('Input node clicked, opening file selector...');
		try {
			// Try to use Tauri file dialog if available
			const { open } = await import('@tauri-apps/plugin-dialog');
			const selected = await open({
				multiple: false,
				directory: false,
				title: 'Select Input File'
			});
			if (selected && typeof selected === 'string') {
				console.log('File selected via dialog:', selected);
				validateAndSetFile(selected);
			} else {
				console.log('No file selected via dialog');
			}
		} catch (dialogError) {
			// Fallback to prompt if dialog fails
			console.log('Dialog failed, using prompt fallback:', dialogError);
			const path = prompt('Enter file path (e.g., /Users/parkergibbons/Downloads/IMG_0333.MOV):');
			if (path) {
				console.log('File path selected via prompt:', path);
				validateAndSetFile(path);
			} else {
				console.log('No file path provided');
			}
		}
	}

	function handleDragOver(event: DragEvent) {
		event.preventDefault();
		event.stopPropagation();
		console.log('Drag over input node');
		isDragOver = true;
	}

	function handleDragLeave(event: DragEvent) {
		event.preventDefault();
		event.stopPropagation();
		console.log('Drag leave input node');
		isDragOver = false;
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		event.stopPropagation();
		console.log('Drop on input node');
		isDragOver = false;

		// In Tauri, prefer global file-drop event; here we just end the visual state
	}

	function validateAndSetFile(path: string) {
		// Basic file validation
		if (!path) return;

		// Check if file exists (in a real implementation)
		// For now, we'll assume the path is valid
		filePath = path;

		// Extract file info
		const fileName = path.split('/').pop() || path;
		const extension = fileName.split('.').pop()?.toLowerCase();

		// Determine file type
		const videoExtensions = ['mp4', 'avi', 'mov', 'mkv', 'webm', 'flv', 'wmv'];
		const audioExtensions = ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma'];

		let fileType = 'unknown';
		if (videoExtensions.includes(extension || '')) {
			fileType = 'video';
		} else if (audioExtensions.includes(extension || '')) {
			fileType = 'audio';
		}

		// Probe real metadata via Tauri backend (best effort)
		probe(path);

		// Auto-detect streams based on file type
		if (fileType === 'video') {
			useVideo = true;
			useAudio = true;
		} else if (fileType === 'audio') {
			useVideo = false;
			useAudio = true;
		}

		async function probe(path: string) {
			try {
				const res = (await invoke('probe_media', { path })) as MediaProbe;
				const basic = extractBasicInfo(res);
				fileInfo = {
					type: videoExtensions.includes((path.split('.').pop() || '').toLowerCase())
						? 'video'
						: 'audio',
					size: basic.size,
					duration: basic.duration
						? new Date(basic.duration * 1000).toISOString().substring(11, 19)
						: undefined,
					w: basic.width,
					h: basic.height,
					thumb: res.thumbnail
				};
			} catch (e) {
				console.warn('probe failed', e);
			}
		}
	}

	let unlistenFileDrop: (() => void) | null = null;

	onMount(async () => {
		// Accept Tauri global file-drop anywhere; apply to this node if it's selected or hovered
		try {
			const unlisten = await listen<string[] | { paths: string[] }>('tauri://file-drop', (e) => {
				console.log('Global file-drop event received:', e);
				const payload: any = (e as any)?.payload;
				const paths: string[] = Array.isArray(payload) ? payload : payload?.paths || [];
				if (!paths || paths.length === 0) return;
				console.log('File paths received:', paths);
				if (selected || isDragOver) {
					console.log('Setting file from global drop:', paths[0]);
					validateAndSetFile(paths[0]);
				} else {
					console.log('Ignoring global drop - node not selected or hovered');
				}
			});
			unlistenFileDrop = unlisten;
		} catch (error) {
			console.error('Failed to set up global file-drop listener:', error);
		}
	});

	onDestroy(() => {
		if (unlistenFileDrop) {
			try {
				unlistenFileDrop();
			} catch {}
		}
	});

	function formatFileSize(bytes: number): string {
		if (bytes === 0) return '0 B';
		const k = 1024;
		const sizes = ['B', 'KB', 'MB', 'GB'];
		const i = Math.floor(Math.log(bytes) / Math.log(k));
		return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
	}
</script>

<div
	class="input-node"
	class:selected
	role="button"
	tabindex="0"
	onkeydown={(e) => e.key === 'Enter' && handleFileSelect()}
>
	<div class="node-header">
		<strong>Input</strong>
	</div>

	<div class="node-body">
		<div
			class="file-drop-zone"
			class:nodrag={!filePath}
			class:drag-over={isDragOver}
			role="button"
			tabindex="0"
			onkeydown={(e) => e.key === 'Enter' && handleFileSelect()}
			ondragover={handleDragOver}
			ondragleave={handleDragLeave}
			ondrop={handleDrop}
			onclick={handleFileSelect}
		>
			{#if filePath}
				<div class="file-info">
					<div
						class="thumb"
						aria-hidden="true"
						style={fileInfo?.thumb ? `background-image:url(${fileInfo.thumb})` : ''}
					></div>
					<div class="file-details">
						<div class="file-name" title={filePath}>
							{filePath.split('/').pop() || filePath}
						</div>
						{#if fileInfo}
							<div class="file-meta">
								<span class="file-type">{fileInfo.type}</span>
								{#if fileInfo.w && fileInfo.h}
									<span class="file-dim">{fileInfo.w}×{fileInfo.h}</span>
								{/if}
								<span class="file-size">{formatFileSize(fileInfo.size || 0)}</span>
								{#if fileInfo.duration}
									<span class="file-duration">{fileInfo.duration}</span>
								{/if}
							</div>
						{/if}
					</div>
					<button class="change-file" onclick={handleFileSelect}> Change </button>
				</div>
			{:else}
				<div class="drop-prompt">
					<div class="drop-icon">{isDragOver ? '📥' : '📁'}</div>
					<div class="drop-text">
						{isDragOver ? 'Drop file here' : 'Drop file here or click to select'}
					</div>
					<button class="select-file-btn" onclick={handleFileSelect}>Select File</button>
				</div>
			{/if}
		</div>

		<div class="stream-options">
			<label class="stream-checkbox">
				<input type="checkbox" bind:checked={useVideo} class="nodrag" />
				<span>Video</span>
			</label>

			<label class="stream-checkbox">
				<input type="checkbox" bind:checked={useAudio} class="nodrag" />
				<span>Audio</span>
			</label>
		</div>
	</div>

	<!-- Output handles based on selected streams -->
	{#if useVideo}
		<Handle
			type="source"
			position={Position.Right}
			id="video"
			style="top: 30px; background: var(--video); box-shadow: 0 0 6px color-mix(in oklab, var(--video), transparent 60%);"
		/>
	{/if}

	{#if useAudio}
		<Handle
			type="source"
			position={Position.Right}
			id="audio"
			style="top: {useVideo
				? 60
				: 30}px; background: var(--audio); box-shadow: 0 0 6px color-mix(in oklab, var(--audio), transparent 60%);"
		/>
	{/if}
</div>

<style>
	.input-node {
		background: var(--bg-primary);
		border: 2px solid var(--border-color);
		border-radius: 8px;
		padding: 12px;
		min-width: 200px;
		transition: all 0.2s;
	}

	.input-node.selected {
		border-color: var(--accent-primary);
		box-shadow: 0 0 0 3px rgba(13, 110, 253, 0.2);
	}

	.node-header {
		font-weight: bold;
		margin-bottom: 8px;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--border-light);
		color: #2e7d32;
	}

	.node-body {
		font-size: 12px;
		color: var(--text-primary);
	}

	.file-drop-zone {
		border: 2px dashed var(--border-color);
		border-radius: 6px;
		padding: 8px;
		margin-bottom: 12px;
		cursor: pointer;
		transition: all 0.2s;
	}

	.file-drop-zone:hover,
	.file-drop-zone.drag-over {
		border-color: var(--accent-primary);
		background: var(--bg-secondary);
	}

	.file-info {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.thumb {
		width: 48px;
		height: 36px;
		border-radius: 4px;
		background: var(--bg-tertiary);
		background-size: cover;
		background-position: center;
		flex-shrink: 0;
	}

	.file-details {
		flex: 1;
		min-width: 0;
	}

	.file-name {
		font-size: 11px;
		color: var(--text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
		margin-bottom: 2px;
	}

	.file-meta {
		display: flex;
		gap: 8px;
		font-size: 10px;
		color: var(--text-secondary);
	}
	.file-dim {
		opacity: 0.9;
	}

	.file-type {
		background: var(--bg-tertiary);
		padding: 1px 4px;
		border-radius: 3px;
		font-weight: 500;
	}

	.file-size,
	.file-duration {
		opacity: 0.8;
	}

	.change-file {
		background: var(--accent-primary);
		color: white;
		border: none;
		border-radius: 4px;
		padding: 2px 6px;
		font-size: 10px;
		cursor: pointer;
	}

	.drop-prompt {
		text-align: center;
		color: var(--text-secondary);
	}

	.drop-icon {
		font-size: 16px;
		margin-bottom: 4px;
	}

	.drop-text {
		font-size: 11px;
		margin-bottom: 8px;
	}

	.select-file-btn {
		background: var(--accent-primary);
		color: white;
		border: none;
		border-radius: 4px;
		padding: 6px 12px;
		font-size: 11px;
		cursor: pointer;
		transition: background-color 0.2s;
	}

	.select-file-btn:hover {
		background: var(--accent-hover);
	}

	.stream-options {
		display: flex;
		gap: 12px;
		margin-top: 8px;
	}

	.stream-checkbox {
		display: flex;
		align-items: center;
		gap: 4px;
		font-size: 11px;
		cursor: pointer;
		color: var(--text-primary);
	}

	.stream-checkbox input {
		margin: 0;
	}
</style>
