<script lang="ts">
	import { onMount } from 'svelte';
	import { ffmpegFilters } from '$lib/stores/ffmpegMetadata';
	import type { FilterMetadata } from '$lib/types/ffmpeg';

	let { open, onSelect, onClose } = $props<{
		open: boolean;
		onSelect: (filterName: string) => void;
		onClose: () => void;
	}>();

	let query = $state('');
	let all: FilterMetadata[] = $state([]);
	let filtered: FilterMetadata[] = $derived(
		all.filter((f) =>
			(f.name + ' ' + (f.description || '')).toLowerCase().includes(query.toLowerCase())
		)
	);

	ffmpegFilters.subscribe((map) => {
		all = Array.from(map.values());
	});

	function handleSelect(name: string) {
		onSelect?.(name);
		onClose?.();
	}

	let inputEl: HTMLInputElement | null = $state(null);
	onMount(() => {
		if (open && inputEl) inputEl.focus();
	});
</script>

{#if open}
	<div
		class="overlay"
		role="button"
		tabindex="0"
		onclick={onClose}
		onkeydown={(e) => e.key === 'Escape' && onClose()}
	></div>
	<div class="dialog" role="dialog" aria-modal="true">
		<div class="dialog-header">
			<input
				bind:this={inputEl}
				class="search"
				placeholder="Search filters…"
				bind:value={query}
				onkeydown={(e) => e.key === 'Escape' && onClose()}
			/>
		</div>
		<div class="list" role="listbox">
			{#each filtered as f}
				<button
					class="row"
					role="option"
					aria-selected="false"
					onclick={() => handleSelect(f.name)}
					title={f.description}
				>
					<span class="name">{f.name}</span>
					{#if f.description}<span class="desc">{f.description}</span>{/if}
				</button>
			{/each}
			{#if filtered.length === 0}
				<div class="empty">No matches</div>
			{/if}
		</div>
	</div>
{/if}

<style>
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.4);
		z-index: 3000;
	}
	.dialog {
		position: fixed;
		top: 10%;
		left: 50%;
		transform: translateX(-50%);
		width: 640px;
		max-width: 92vw;
		background: var(--bg-primary);
		border: 1px solid var(--border-color);
		border-radius: 12px;
		box-shadow: 0 12px 40px var(--shadow-lg);
		z-index: 3001;
		overflow: hidden;
	}
	.dialog-header {
		padding: 12px;
		border-bottom: 1px solid var(--border-color);
		background: var(--bg-secondary);
	}
	.search {
		width: 100%;
		padding: 10px 12px;
		font-size: 14px;
		border-radius: 8px;
		border: 1px solid var(--border-color);
		background: var(--bg-primary);
		color: var(--text-primary);
	}
	.list {
		max-height: 420px;
		overflow-y: auto;
	}
	.row {
		display: flex;
		width: 100%;
		text-align: left;
		gap: 8px;
		padding: 10px 12px;
		border: 0;
		background: transparent;
		color: var(--text-primary);
		cursor: pointer;
		border-bottom: 1px solid var(--border-light);
	}
	.row:hover {
		background: var(--bg-secondary);
	}
	.name {
		font-weight: 600;
		min-width: 140px;
	}
	.desc {
		color: var(--text-secondary);
		font-size: 12px;
	}
	.empty {
		padding: 16px;
		color: var(--text-secondary);
	}
</style>
