<script lang="ts">
	import { Handle, Position, type NodeProps } from '@xyflow/svelte';
	import type { OutputNodeData } from '$lib/types/graph';

	let { id, data, selected }: NodeProps = $props();
	// Narrow the data type locally
	let outputData = data as unknown as OutputNodeData;

	// Local state
	let filePath = $state(outputData.file || '');
	let videoCodec = $state(outputData.videoCodec || 'libx264');
	let audioCodec = $state(outputData.audioCodec || 'aac');
	let preset = $state(outputData.preset || 'fast');
	let crf = $state(outputData.crf || 23);
	let bitrate = $state(outputData.bitrate || '');

	// Preview support
	let previewUrl = $state<string>('');
	function setPreview(path: string) {
		if (path) previewUrl = path.startsWith('file://') ? path : `file://${path}`;
	}

	// Available codecs and presets
	const videoCodecs = [
		{ value: 'libx264', label: 'H.264 (libx264)' },
		{ value: 'libx265', label: 'H.265 (libx265)' },
		{ value: 'libvpx', label: 'VP8 (libvpx)' },
		{ value: 'libvpx-vp9', label: 'VP9 (libvpx-vp9)' },
		{ value: 'copy', label: 'Copy (no re-encode)' }
	];

	const audioCodecs = [
		{ value: 'aac', label: 'AAC' },
		{ value: 'mp3', label: 'MP3' },
		{ value: 'opus', label: 'Opus' },
		{ value: 'copy', label: 'Copy (no re-encode)' }
	];

	const presets = [
		{ value: 'ultrafast', label: 'Ultra Fast' },
		{ value: 'superfast', label: 'Super Fast' },
		{ value: 'veryfast', label: 'Very Fast' },
		{ value: 'faster', label: 'Faster' },
		{ value: 'fast', label: 'Fast' },
		{ value: 'medium', label: 'Medium' },
		{ value: 'slow', label: 'Slow' },
		{ value: 'slower', label: 'Slower' },
		{ value: 'veryslow', label: 'Very Slow' }
	];

	// Sync changes back to parent data
	$effect(() => {
		(data as any).file = filePath;
		(data as any).videoCodec = videoCodec;
		(data as any).audioCodec = audioCodec;
		(data as any).preset = preset;
		(data as any).crf = crf;
		(data as any).bitrate = bitrate;
	});

	$effect(() => {
		setPreview(filePath);
	});

	async function handleFileSelect() {
		try {
			const { save } = await import('@tauri-apps/plugin-dialog');
			const suggested = filePath || 'output.mp4';
			const selected = await save({
				title: 'Choose output file',
				defaultPath: suggested
			});
			if (selected && typeof selected === 'string') {
				filePath = selected;
			}
		} catch (e) {
			const path = prompt('Enter output file path (e.g., ~/Desktop/output.mp4):');
			if (path) {
				filePath = path;
			}
		}
	}

	function handleDragOver(event: DragEvent) {
		event.preventDefault();
		event.stopPropagation();
	}

	function handleDrop(event: DragEvent) {
		event.preventDefault();
		event.stopPropagation();
		// For portability, prefer the Save dialog over reading dropped paths here
	}
</script>

<div class="output-node" class:selected>
	<div class="node-header">
		<strong>Output</strong>
	</div>

	<div class="node-body">
		<div
			class="file-drop-zone"
			class:nodrag={!filePath}
			role="button"
			tabindex="0"
			onkeydown={(e) => e.key === 'Enter' && handleFileSelect()}
			ondragover={handleDragOver}
			ondrop={handleDrop}
			onclick={handleFileSelect}
		>
			{#if filePath}
				<div class="file-info">
					<div class="file-name" title={filePath}>
						{filePath.split('/').pop() || filePath}
					</div>
					<button class="change-file" onclick={handleFileSelect}> Change </button>
				</div>
			{:else}
				<div class="drop-prompt">
					<div class="drop-icon">💾</div>
					<div class="drop-text">Drop file here or click to select output</div>
				</div>
			{/if}
		</div>

		<div class="preview" aria-hidden={!previewUrl}>
			{#if previewUrl}
				<video src={previewUrl} controls class="player"></video>
			{/if}
		</div>

		<div class="codec-settings">
			<label class="setting-label">
				Video Codec:
				<select class="codec-select nodrag" bind:value={videoCodec}>
					{#each videoCodecs as codec}
						<option value={codec.value}>{codec.label}</option>
					{/each}
				</select>
			</label>

			<label class="setting-label">
				Audio Codec:
				<select class="codec-select nodrag" bind:value={audioCodec}>
					{#each audioCodecs as codec}
						<option value={codec.value}>{codec.label}</option>
					{/each}
				</select>
			</label>

			<label class="setting-label">
				Preset:
				<select class="preset-select nodrag" bind:value={preset}>
					{#each presets as presetOption}
						<option value={presetOption.value}>{presetOption.label}</option>
					{/each}
				</select>
			</label>

			<label class="setting-label">
				Quality (CRF):
				<input type="range" class="crf-slider nodrag" min="0" max="51" bind:value={crf} />
				<span class="crf-value">{crf}</span>
			</label>

			<label class="setting-label">
				Bitrate:
				<input
					type="text"
					class="bitrate-input nodrag"
					placeholder="e.g., 5M, 1000k"
					bind:value={bitrate}
				/>
			</label>
		</div>
	</div>

	<!-- Input handles - accept any stream type -->
	<Handle
		type="target"
		position={Position.Left}
		id="video"
		style="top: 30px; background: var(--video); box-shadow: 0 0 6px color-mix(in oklab, var(--video), transparent 60%);"
	/>
	<Handle
		type="target"
		position={Position.Left}
		id="audio"
		style="top: 60px; background: var(--audio); box-shadow: 0 0 6px color-mix(in oklab, var(--audio), transparent 60%);"
	/>
</div>

<style>
	.output-node {
		background: var(--bg-primary);
		border: 2px solid var(--border-color);
		border-radius: 8px;
		padding: 12px;
		min-width: 220px;
		transition: all 0.2s;
	}

	.preview {
		margin-bottom: 8px;
	}
	.player {
		width: 100%;
		max-height: 180px;
		border-radius: 6px;
		background: #000;
	}

	.output-node.selected {
		border-color: var(--accent-primary);
		box-shadow: 0 0 0 3px rgba(13, 110, 253, 0.2);
	}

	.node-header {
		font-weight: bold;
		margin-bottom: 8px;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--border-light);
		color: #e91e63;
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

	.file-drop-zone:hover {
		border-color: var(--accent-primary);
		background: var(--bg-secondary);
	}

	.file-info {
		display: flex;
		align-items: center;
		gap: 8px;
	}

	.file-name {
		flex: 1;
		font-size: 11px;
		color: var(--text-primary);
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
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
	}

	.codec-settings {
		display: flex;
		flex-direction: column;
		gap: 8px;
	}

	.setting-label {
		display: flex;
		flex-direction: column;
		gap: 2px;
		color: var(--text-primary);
	}

	.codec-select,
	.preset-select {
		padding: 3px;
		border: 1px solid var(--border-color);
		border-radius: 3px;
		font-size: 11px;
		background: var(--bg-primary);
		color: var(--text-primary);
	}

	.crf-slider {
		width: 100%;
		margin: 2px 0;
	}

	.crf-value {
		font-size: 10px;
		color: var(--text-secondary);
		text-align: center;
	}

	.bitrate-input {
		padding: 3px;
		border: 1px solid var(--border-color);
		border-radius: 3px;
		font-size: 11px;
		background: var(--bg-primary);
		color: var(--text-primary);
	}
</style>
