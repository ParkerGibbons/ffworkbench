<script lang="ts">
	import { Handle, Position, type NodeProps } from '@xyflow/svelte';
	import type { FilterNodeData } from '$lib/types/graph';
	import type { FilterMetadata } from '$lib/types/ffmpeg';

	let { id, data, selected }: NodeProps = $props();
	// Narrow data locally for strong typing
	let filterData = data as unknown as FilterNodeData;

	// Local state
	let selectedFilter = $state(filterData.filterName || '');
	let params = $state(filterData.params || {});

	// Import comprehensive filter library
	import { ffmpegFilters } from '$lib/stores/ffmpegMetadata';

	// Get available filters from the store
	let availableFilters = $state<Map<string, FilterMetadata>>(new Map());

	// Subscribe to filter updates
	ffmpegFilters.subscribe((filters) => {
		availableFilters = filters;
	});

	// Current filter metadata
	let currentFilter = $derived(availableFilters.get(selectedFilter));

	// Sync changes back to parent data
	$effect(() => {
		(data as any).filterName = selectedFilter;
		(data as any).params = params;
	});

	function handleFilterChange(event: Event) {
		const target = event.target as HTMLSelectElement;
		selectedFilter = target.value;

		// Reset params when filter changes
		if (currentFilter) {
			params = {};
			// Set default values
			currentFilter.parameters.forEach((param) => {
				if (param.default !== undefined) {
					params[param.name] = param.default;
				}
			});
		}
	}

	function handleParamChange(paramName: string, value: string) {
		if (currentFilter) {
			const paramDef = currentFilter.parameters.find((p) => p.name === paramName);
			if (paramDef) {
				switch (paramDef.type) {
					case 'int':
						const intVal = parseInt(value);
						params[paramName] = isNaN(intVal)
							? paramDef.default || 0
							: Math.max(paramDef.min || -Infinity, Math.min(paramDef.max || Infinity, intVal));
						break;
					case 'float':
						const floatVal = parseFloat(value);
						params[paramName] = isNaN(floatVal)
							? paramDef.default || 0
							: Math.max(paramDef.min || -Infinity, Math.min(paramDef.max || Infinity, floatVal));
						break;
					case 'boolean':
						params[paramName] = value === 'true';
						break;
					case 'enum':
						params[paramName] = value;
						break;
					default:
						params[paramName] = value;
				}
			}
		}
	}

	function getHandleStyle(index: number, type: 'input' | 'output') {
		const colors = ['var(--video)', 'var(--audio)', 'var(--accent-primary)', '#9C27B0'];
		const color = colors[index % colors.length];
		return `top: ${(index + 1) * 30}px; background: ${color}; box-shadow: 0 0 6px color-mix(in oklab, ${color}, transparent 60%);`;
	}
</script>

<div class="filter-node" class:selected>
	<div class="node-header">
		<strong>Filter</strong>
	</div>

	<div class="node-body">
		<label class="filter-select-label">
			Filter Type:
			<select class="filter-select nodrag" value={selectedFilter} onchange={handleFilterChange}>
				<option value="">Select...</option>
				{#each [...availableFilters.keys()] as filterName}
					<option value={filterName}>{filterName}</option>
				{/each}
			</select>
		</label>

		{#if currentFilter}
			<div class="filter-description">
				{currentFilter.description}
			</div>

			<div class="parameters">
				{#each currentFilter.parameters as param}
					<label class="param-label">
						<span class="param-name">{param.name}:</span>
						{#if param.type === 'int' || param.type === 'float'}
							<input
								type="number"
								class="param-input nodrag"
								value={params[param.name] || ''}
								min={param.min}
								max={param.max}
								step={param.type === 'float' ? '0.1' : '1'}
								onchange={(e) =>
									handleParamChange(param.name, (e.target as HTMLInputElement).value)}
							/>
						{:else if param.type === 'boolean'}
							<input
								type="checkbox"
								class="param-checkbox nodrag"
								checked={params[param.name] || false}
								onchange={(e) =>
									handleParamChange(
										param.name,
										(e.target as HTMLInputElement).checked ? 'true' : 'false'
									)}
							/>
						{:else if param.type === 'enum' && param.options}
							<select
								class="param-select nodrag"
								value={params[param.name] || ''}
								onchange={(e) =>
									handleParamChange(param.name, (e.target as HTMLInputElement).value)}
							>
								<option value="">Select...</option>
								{#each param.options as option}
									<option value={option}>{option}</option>
								{/each}
							</select>
						{:else}
							<input
								type="text"
								class="param-input nodrag"
								value={params[param.name] || ''}
								onchange={(e) =>
									handleParamChange(param.name, (e.target as HTMLInputElement).value)}
							/>
						{/if}
						<span class="param-hint">{param.description}</span>
					</label>
				{/each}
			</div>
		{/if}
	</div>

	<!-- Input handles -->
	{#each currentFilter?.inputs || [] as inputType, i}
		<Handle
			type="target"
			position={Position.Left}
			id={`in-${i}`}
			style={getHandleStyle(i, 'input')}
		/>
	{/each}

	<!-- Output handles -->
	{#each currentFilter?.outputs || [] as outputType, i}
		<Handle
			type="source"
			position={Position.Right}
			id={`out-${i}`}
			style={getHandleStyle(i, 'output')}
		/>
	{/each}
</div>

<style>
	.filter-node {
		background: var(--bg-primary);
		border: 2px solid var(--border-color);
		border-radius: 8px;
		padding: 12px;
		min-width: 220px;
		transition: all 0.2s;
	}

	.filter-node.selected {
		border-color: var(--accent-primary);
		box-shadow: 0 0 0 3px rgba(13, 110, 253, 0.2);
	}

	.node-header {
		font-weight: bold;
		margin-bottom: 8px;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--border-light);
		color: #ff6f00;
	}

	.node-body {
		font-size: 12px;
		color: var(--text-primary);
	}

	.filter-select-label {
		display: block;
		margin-bottom: 8px;
		font-weight: 500;
		color: var(--text-primary);
	}

	.filter-select {
		width: 100%;
		padding: 4px;
		border: 1px solid var(--border-color);
		border-radius: 4px;
		margin-top: 2px;
		background: var(--bg-primary);
		color: var(--text-primary);
	}

	.filter-description {
		font-size: 11px;
		color: var(--text-secondary);
		margin-bottom: 12px;
		padding: 8px;
		background: var(--bg-secondary);
		border-radius: 4px;
		font-style: italic;
	}

	.parameters {
		margin-top: 8px;
	}

	.param-label {
		display: block;
		margin-bottom: 8px;
	}

	.param-name {
		display: block;
		font-size: 11px;
		font-weight: 500;
		margin-bottom: 2px;
		color: var(--text-primary);
	}

	.param-input,
	.param-select {
		width: 100%;
		padding: 3px;
		border: 1px solid var(--border-color);
		border-radius: 3px;
		font-size: 11px;
		background: var(--bg-primary);
		color: var(--text-primary);
	}

	.param-checkbox {
		margin: 0;
	}

	.param-hint {
		display: block;
		font-size: 10px;
		color: var(--text-secondary);
		margin-top: 2px;
		font-style: italic;
	}
</style>
