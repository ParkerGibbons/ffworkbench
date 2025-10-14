<script lang="ts">
	let { open, onClose } = $props<{ open: boolean; onClose: () => void }>();
</script>

{#if open}
	<div
		class="overlay"
		role="button"
		tabindex="0"
		onclick={onClose}
		onkeydown={(e) => e.key === 'Escape' && onClose()}
	></div>
	<aside class="panel" aria-label="Help panel">
		<header class="hdr">
			<h3>Help & Quickstart</h3>
			<button class="close" onclick={onClose}>×</button>
		</header>
		<section class="content">
			<h4>Legend</h4>
			<ul class="legend">
				<li><span class="dot" style="background: var(--video)"></span> Video connectors</li>
				<li><span class="dot" style="background: var(--audio)"></span> Audio connectors</li>
			</ul>

			<h4>Shortcuts</h4>
			<ul class="short">
				<li><kbd>⌘/Ctrl</kbd> + <kbd>K</kbd> Add filter</li>
				<li><kbd>Delete</kbd> Delete selection</li>
				<li><kbd>Ctrl</kbd> + <kbd>D</kbd> Duplicate selection</li>
			</ul>

			<h4>FFmpeg Mapping</h4>
			<p>
				Each filter node maps to an FFmpeg filter with named parameters. Connections define stream
				routing; outputs map to <code>-map</code> selectors.
			</p>
		</section>
	</aside>
{/if}

<style>
	.overlay {
		position: fixed;
		inset: 0;
		background: rgba(0, 0, 0, 0.35);
		z-index: 2900;
	}
	.panel {
		position: fixed;
		top: 0;
		right: 0;
		height: 100vh;
		width: 380px;
		max-width: 92vw;
		background: var(--bg-primary);
		border-left: 1px solid var(--border-color);
		box-shadow: -12px 0 32px var(--shadow-lg);
		z-index: 2901;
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
	.content {
		padding: 14px 16px 20px;
		overflow: auto;
		color: var(--text-primary);
	}
	h4 {
		margin: 16px 0 8px;
		font-size: 13px;
		color: var(--text-secondary);
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}
	.legend {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.legend li {
		display: flex;
		align-items: center;
		gap: 8px;
		font-size: 13px;
		margin: 4px 0;
	}
	.dot {
		width: 10px;
		height: 10px;
		border-radius: 50%;
		box-shadow: 0 0 6px rgba(255, 255, 255, 0.08);
	}
	.short {
		list-style: none;
		padding: 0;
		margin: 0;
	}
	.short li {
		font-size: 13px;
		margin: 4px 0;
	}
	kbd {
		background: var(--bg-tertiary);
		border: 1px solid var(--border-color);
		border-bottom-color: var(--border-light);
		padding: 2px 6px;
		border-radius: 4px;
		font-size: 12px;
	}
</style>
