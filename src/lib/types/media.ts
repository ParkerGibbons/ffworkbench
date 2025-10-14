export type FFprobeStream = {
  codec_type?: 'video' | 'audio' | string;
  codec_name?: string;
  width?: number;
  height?: number;
};

export type FFprobeFormat = {
  duration?: string | number;
  size?: string | number;
};

export type MediaProbe = {
  thumbnail: string;
  raw: { streams?: FFprobeStream[]; format?: FFprobeFormat } | undefined;
};

export function extractBasicInfo(probe: MediaProbe) {
  const streams = (probe?.raw?.streams ?? []) as FFprobeStream[];
  const format = (probe?.raw?.format ?? {}) as FFprobeFormat;
  const video = (streams.find((s) => s.codec_type === 'video') ?? {}) as FFprobeStream;
  const audio = (streams.find((s) => s.codec_type === 'audio') ?? {}) as FFprobeStream;
  return {
    width: video.width,
    height: video.height,
    codecVideo: video.codec_name,
    codecAudio: audio.codec_name,
    duration: Number((format.duration as number) || 0),
    size: Number((format.size as number) || 0)
  } as const;
}


