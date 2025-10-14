import tailwindcss from '@tailwindcss/vite';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [tailwindcss(), sveltekit()],
	// Ensure proper handling for Tauri
	clearScreen: false,
	server: {
		port: 5173,
		strictPort: false,
		watch: {
			ignored: ['**/src-tauri/**']
		}
	}
});
