<script lang="ts">
	import { onMount } from 'svelte';
	let { open, onClose, onLoad, onAppend } = $props<{
		open: boolean;
		onClose: () => void;
		onLoad: (preset: any) => void;
		onAppend: (preset: any) => void;
	}>();

	let presets: { name: string; category: string; graph: any }[] = $state([]);
	onMount(async () => {
		try {
			// Load embedded seed presets (bundled JSON imports)
			const modules = import.meta.glob('../presets/**/*.json', { eager: true }) as Record<
				string,
				any
			>;
			presets = Object.entries(modules).map(([path, mod]) => ({
				name: path.split('/').pop()?.replace('.json', '') || path,
				category: path.split('/').slice(-2, -1)[0],
				graph: (mod as any).default ?? mod
			}));
		} catch (e) {
			console.warn('Failed to load presets', e);
		}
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
	<aside class="panel" aria-label="Presets panel">
		<header class="hdr">
			<h3>Presets</h3>
			<button class="close" onclick={onClose}>×</button>
		</header>
		<div class="list">
			{#each presets as p}
				<div class="row">
					<div class="meta">
						<div class="name">{p.name}</div>
						<div class="cat">{p.category}</div>
					</div>
					<div class="actions">
						<button class="btn" onclick={() => onLoad(p.graph)}>Load</button>
						<button class="btn" onclick={() => onAppend(p.graph)}>Append</button>
					</div>
				</div>
			{/each}
		</div>
	</aside>
{/if}

<style>
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.35);
		z-index: 2800;
	}
	.panel {
		position: fixed;
		top: 0;
		right: 0;
		height: 100vh;
		width: 420px;
		max-width: 92vw;
		background: var(--bg-primary);
		border-left: 1px solid var(--border-color);
		box-shadow: -12px 0 32px var(--shadow-lg);
		z-index: 2801;
		display: flex;
		flex-direction: column;
	}
	.hdr {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: 12px 16px;
		border-bottom: 1px solid var(--border-color);
		background: var(--bg-secondary);
	}
	h3 {
		margin: 0;
		font-size: 16px;
	}
	.close {
		background: none;
		border: 0;
		font-size: 24px;
		color: var(--text-secondary);
		cursor: pointer;
	}
	.list {
		padding: 8px;
		overflow: auto;
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 10px 12px;
		border-bottom: 1px solid var(--border-light);
	}
	.meta .name {
		font-weight: 600;
	}
	.meta .cat {
		font-size: 12px;
		color: var(--text-secondary);
	}
	.btn {
		padding: 6px 10px;
		border: 1px solid var(--border-color);
		background: var(--bg-primary);
		color: var(--text-primary);
		border-radius: 6px;
		cursor: pointer;
	}
</style>
