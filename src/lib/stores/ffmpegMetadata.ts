import type { FilterMetadata } from '$lib/types/ffmpeg';
import { writable } from 'svelte/store';

// Comprehensive FFmpeg filter library with proper metadata
export const ffmpegFilters = writable<Map<string, FilterMetadata>>(new Map([
  // Video Filters
  ['scale', {
    name: 'scale',
    description: 'Scale the input video size and/or convert the image format',
    parameters: [
      { name: 'w', type: 'int', description: 'Output video width', required: true, min: 1, max: 8192 },
      { name: 'h', type: 'int', description: 'Output video height', required: true, min: 1, max: 8192 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['crop', {
    name: 'crop',
    description: 'Crop the input video',
    parameters: [
      { name: 'w', type: 'int', description: 'Output video width', required: true, min: 1 },
      { name: 'h', type: 'int', description: 'Output video height', required: true, min: 1 },
      { name: 'x', type: 'int', description: 'Horizontal crop start position', default: 0, min: 0 },
      { name: 'y', type: 'int', description: 'Vertical crop start position', default: 0, min: 0 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['rotate', {
    name: 'rotate',
    description: 'Rotate the input video',
    parameters: [
      { name: 'angle', type: 'float', description: 'Rotation angle in radians', default: 0, min: -3.14, max: 3.14 },
      { name: 'ow', type: 'int', description: 'Output width (0 = auto)', default: 0, min: 0 },
      { name: 'oh', type: 'int', description: 'Output height (0 = auto)', default: 0, min: 0 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['flip', {
    name: 'hflip',
    description: 'Horizontally flip the input video',
    parameters: [],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['vflip', {
    name: 'vflip',
    description: 'Vertically flip the input video',
    parameters: [],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['transpose', {
    name: 'transpose',
    description: 'Transpose rows with columns and rotate 90 degrees',
    parameters: [
      { name: 'dir', type: 'enum', description: 'Transpose direction', options: ['0', '1', '2', '3'], default: '0' }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['blur', {
    name: 'boxblur',
    description: 'Blur the input video',
    parameters: [
      { name: 'luma_radius', type: 'float', description: 'Luma blur radius', default: 2.0, min: 0, max: 10 },
      { name: 'luma_power', type: 'int', description: 'Luma blur power', default: 1, min: 1, max: 5 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['sharpen', {
    name: 'unsharp',
    description: 'Sharpen the input video',
    parameters: [
      { name: 'luma_msize_x', type: 'int', description: 'Luma matrix horizontal size', default: 5, min: 3, max: 23 },
      { name: 'luma_msize_y', type: 'int', description: 'Luma matrix vertical size', default: 5, min: 3, max: 23 },
      { name: 'luma_amount', type: 'float', description: 'Luma sharpen amount', default: 1.0, min: 0, max: 5 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['brightness', {
    name: 'eq',
    description: 'Adjust brightness, contrast, saturation',
    parameters: [
      { name: 'brightness', type: 'float', description: 'Brightness adjustment', default: 0, min: -1, max: 1 },
      { name: 'contrast', type: 'float', description: 'Contrast adjustment', default: 1, min: 0, max: 3 },
      { name: 'saturation', type: 'float', description: 'Saturation adjustment', default: 1, min: 0, max: 3 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['grayscale', {
    name: 'hue',
    description: 'Transform video hue, saturation, brightness',
    parameters: [
      { name: 's', type: 'float', description: 'Saturation (0 = grayscale)', default: 1, min: 0, max: 2 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['vignette', {
    name: 'vignette',
    description: 'Create a vignette effect',
    parameters: [
      { name: 'angle', type: 'string', description: 'Vignette angle', default: 'PI/4' },
      { name: 'x0', type: 'float', description: 'Vignette center X', default: 0.5, min: 0, max: 1 },
      { name: 'y0', type: 'float', description: 'Vignette center Y', default: 0.5, min: 0, max: 1 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  // Audio Filters
  ['volume', {
    name: 'volume',
    description: 'Change input audio volume',
    parameters: [
      { name: 'volume', type: 'float', description: 'Volume level', default: 1.0, min: 0, max: 10 }
    ],
    inputs: ['audio'],
    outputs: ['audio']
  }],

  ['normalize', {
    name: 'loudnorm',
    description: 'EBU R128 loudness normalization',
    parameters: [
      { name: 'I', type: 'float', description: 'Integrated loudness target', default: -24.0, min: -70, max: -5 },
      { name: 'TP', type: 'float', description: 'Maximum true peak', default: -2.0, min: -9, max: 0 }
    ],
    inputs: ['audio'],
    outputs: ['audio']
  }],

  ['highpass', {
    name: 'highpass',
    description: 'Apply a high-pass filter',
    parameters: [
      { name: 'frequency', type: 'int', description: 'Cutoff frequency (Hz)', default: 200, min: 1, max: 20000 }
    ],
    inputs: ['audio'],
    outputs: ['audio']
  }],

  ['lowpass', {
    name: 'lowpass',
    description: 'Apply a low-pass filter',
    parameters: [
      { name: 'frequency', type: 'int', description: 'Cutoff frequency (Hz)', default: 3000, min: 1, max: 20000 }
    ],
    inputs: ['audio'],
    outputs: ['audio']
  }],

  // Video/Audio Filters
  ['overlay', {
    name: 'overlay',
    description: 'Overlay one video on top of another',
    parameters: [
      { name: 'x', type: 'int', description: 'Horizontal offset', default: 0, min: 0 },
      { name: 'y', type: 'int', description: 'Vertical offset', default: 0, min: 0 }
    ],
    inputs: ['video', 'video'],
    outputs: ['video']
  }],

  ['concat', {
    name: 'concat',
    description: 'Concatenate multiple inputs',
    parameters: [
      { name: 'n', type: 'int', description: 'Number of inputs', required: true, min: 2, max: 10 },
      { name: 'v', type: 'boolean', description: 'Concatenate video streams', default: true },
      { name: 'a', type: 'boolean', description: 'Concatenate audio streams', default: true }
    ],
    inputs: ['video', 'audio'],
    outputs: ['video', 'audio']
  }],

  ['trim', {
    name: 'trim',
    description: 'Trim the input to a specified duration',
    parameters: [
      { name: 'start', type: 'float', description: 'Start time (seconds)', default: 0, min: 0 },
      { name: 'end', type: 'float', description: 'End time (seconds)', min: 0 }
    ],
    inputs: ['video', 'audio'],
    outputs: ['video', 'audio']
  }],

  ['fade', {
    name: 'fade',
    description: 'Fade in/out video or audio',
    parameters: [
      { name: 'type', type: 'enum', description: 'Fade type', options: ['in', 'out'], default: 'in' },
      { name: 'start_time', type: 'float', description: 'Start time (seconds)', default: 0, min: 0 },
      { name: 'duration', type: 'float', description: 'Fade duration (seconds)', default: 1, min: 0 }
    ],
    inputs: ['video', 'audio'],
    outputs: ['video', 'audio']
  }],

  ['speed', {
    name: 'setpts',
    description: 'Change the playback speed',
    parameters: [
      { name: 'speed', type: 'float', description: 'Playback speed multiplier', default: 1.0, min: 0.1, max: 10 }
    ],
    inputs: ['video', 'audio'],
    outputs: ['video', 'audio']
  }],

  ['reverse', {
    name: 'reverse',
    description: 'Reverse the input',
    parameters: [],
    inputs: ['video', 'audio'],
    outputs: ['video', 'audio']
  }],

  // Color Correction Filters
  ['colorbalance', {
    name: 'colorbalance',
    description: 'Adjust color balance',
    parameters: [
      { name: 'rs', type: 'float', description: 'Red shadow adjustment', default: 0, min: -1, max: 1 },
      { name: 'gs', type: 'float', description: 'Green shadow adjustment', default: 0, min: -1, max: 1 },
      { name: 'bs', type: 'float', description: 'Blue shadow adjustment', default: 0, min: -1, max: 1 },
      { name: 'rm', type: 'float', description: 'Red midtone adjustment', default: 0, min: -1, max: 1 },
      { name: 'gm', type: 'float', description: 'Green midtone adjustment', default: 0, min: -1, max: 1 },
      { name: 'bm', type: 'float', description: 'Blue midtone adjustment', default: 0, min: -1, max: 1 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['curves', {
    name: 'curves',
    description: 'Adjust color curves',
    parameters: [
      { name: 'preset', type: 'enum', description: 'Color curve preset', options: ['none', 'color_negative', 'cross_process', 'darker', 'increase_contrast', 'lighter', 'linear_contrast', 'medium_contrast', 'negative', 'strong_contrast', 'vintage'], default: 'none' }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  // Special Effects
  ['edge', {
    name: 'edgedetect',
    description: 'Detect edges in the video',
    parameters: [
      { name: 'low', type: 'float', description: 'Low threshold', default: 0.1, min: 0, max: 1 },
      { name: 'high', type: 'float', description: 'High threshold', default: 0.4, min: 0, max: 1 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['emboss', {
    name: 'convolution',
    description: 'Apply convolution filter (emboss effect)',
    parameters: [
      { name: '0m', type: 'string', description: 'Convolution matrix', default: '-2 0 0 0 1 0 0 0 2' }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['sepia', {
    name: 'colorchannelmixer',
    description: 'Apply sepia tone effect',
    parameters: [
      { name: 'rr', type: 'float', description: 'Red to red', default: 0.393, min: 0, max: 1 },
      { name: 'rg', type: 'float', description: 'Red to green', default: 0.769, min: 0, max: 1 },
      { name: 'rb', type: 'float', description: 'Red to blue', default: 0.189, min: 0, max: 1 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  // Motion Effects
  ['slowmo', {
    name: 'minterpolate',
    description: 'Frame interpolation for slow motion',
    parameters: [
      { name: 'fps', type: 'int', description: 'Output frame rate', default: 60, min: 1, max: 120 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['stabilize', {
    name: 'vidstabdetect',
    description: 'Video stabilization - detection phase',
    parameters: [
      { name: 'stepsize', type: 'int', description: 'Step size for comparison', default: 6, min: 1, max: 32 },
      { name: 'shakiness', type: 'int', description: 'Shakiness factor', default: 10, min: 1, max: 10 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['stabilize_transform', {
    name: 'vidstabtransform',
    description: 'Video stabilization - transform phase',
    parameters: [
      { name: 'input', type: 'string', description: 'Stabilization data file', required: true }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  // Audio Enhancement
  ['denoise', {
    name: 'afftdn',
    description: 'Audio noise reduction',
    parameters: [
      { name: 'nr', type: 'float', description: 'Noise reduction level', default: 0.5, min: 0, max: 1 },
      { name: 'nf', type: 'int', description: 'Noise floor', default: -50, min: -80, max: -20 }
    ],
    inputs: ['audio'],
    outputs: ['audio']
  }],

  ['compressor', {
    name: 'compand',
    description: 'Audio compressor/expander',
    parameters: [
      { name: 'attacks', type: 'float', description: 'Attack time (seconds)', default: 0.3, min: 0, max: 1 },
      { name: 'decays', type: 'float', description: 'Decay time (seconds)', default: 0.8, min: 0, max: 1 }
    ],
    inputs: ['audio'],
    outputs: ['audio']
  }],

  ['equalizer', {
    name: 'equalizer',
    description: 'Audio equalizer',
    parameters: [
      { name: 'frequency', type: 'int', description: 'Center frequency (Hz)', default: 1000, min: 20, max: 20000 },
      { name: 'width_type', type: 'enum', description: 'Width type', options: ['h', 'q', 'o', 's', 'k'], default: 'q' },
      { name: 'width', type: 'float', description: 'Band width', default: 1.0, min: 0.1, max: 10 },
      { name: 'g', type: 'float', description: 'Gain (dB)', default: 0, min: -20, max: 20 }
    ],
    inputs: ['audio'],
    outputs: ['audio']
  }],

  // Format Conversion
  ['format', {
    name: 'format',
    description: 'Convert pixel format',
    parameters: [
      { name: 'pix_fmts', type: 'string', description: 'Pixel format', default: 'yuv420p' }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['fps', {
    name: 'fps',
    description: 'Change frame rate',
    parameters: [
      { name: 'fps', type: 'int', description: 'Target frame rate', default: 30, min: 1, max: 120 }
    ],
    inputs: ['video'],
    outputs: ['video']
  }],

  ['sample_rate', {
    name: 'aresample',
    description: 'Change audio sample rate',
    parameters: [
      { name: 'sample_rate', type: 'int', description: 'Target sample rate', default: 44100, min: 8000, max: 192000 }
    ],
    inputs: ['audio'],
    outputs: ['audio']
  }],

  ['channels', {
    name: 'channelmap',
    description: 'Remap audio channels',
    parameters: [
      { name: 'channel_layout', type: 'string', description: 'Target channel layout', default: 'stereo' }
    ],
    inputs: ['audio'],
    outputs: ['audio']
  }]
]));

// Helper functions for working with filters
export function getFilterByName(name: string): FilterMetadata | undefined {
  let filter: FilterMetadata | undefined;
  ffmpegFilters.subscribe(filters => {
    filter = filters.get(name);
  })();
  return filter;
}

export function getFiltersByType(type: 'video' | 'audio' | 'both'): FilterMetadata[] {
  let filters: FilterMetadata[] = [];
  ffmpegFilters.subscribe(filterMap => {
    filters = Array.from(filterMap.values()).filter(filter => {
      return filter.inputs.some(input => input === type || input === 'video' && input === 'audio');
    });
  })();
  return filters;
}

export function getFiltersByCategory(category: string): FilterMetadata[] {
  const categories: Record<string, string[]> = {
    'resize': ['scale', 'crop', 'pad'],
    'transform': ['rotate', 'flip', 'vflip', 'transpose'],
    'effects': ['blur', 'sharpen', 'brightness', 'grayscale', 'vignette', 'edge', 'emboss', 'sepia'],
    'color': ['colorbalance', 'curves', 'format'],
    'motion': ['slowmo', 'stabilize', 'stabilize_transform', 'speed'],
    'audio': ['volume', 'normalize', 'highpass', 'lowpass', 'denoise', 'compressor', 'equalizer', 'sample_rate', 'channels'],
    'composite': ['overlay', 'concat'],
    'editing': ['trim', 'fade', 'reverse']
  };

  const filterNames = categories[category] || [];
  let filters: FilterMetadata[] = [];

  ffmpegFilters.subscribe(filterMap => {
    filters = filterNames.map(name => filterMap.get(name)).filter(Boolean) as FilterMetadata[];
  })();

  return filters;
}
