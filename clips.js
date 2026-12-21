// Copyright (c) 2026 sapkan. All rights reserved.
(() => {
  const config = typeof module === 'object' ? require('./config') : globalThis.SlothConfig;
  const { CLIP_DRAW_SIZE, CLIP_REFERENCE_WIDTH } = config;
  const clipOrder = {
    walk: ['walk'],
    climb: ['climb'],
    hang: ['hang', 'climb'],
    turn: ['turn', 'idle'],
    pause: ['idle', 'pause'],
    sleep: ['sleep'],
    held: ['held'],
    fall: ['fall'],
  };
  const positive = value => Number.isFinite(value) && value > 0;

  function sanitizeClips(raw) {
    const clips = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return clips;
    for (const [name, entry] of Object.entries(raw)) {
      if (!/^[a-z0-9][a-z0-9_-]*$/.test(name) || !entry || typeof entry !== 'object') continue;
      const { fps, frame_count, width, height, loop, stride_px } = entry;
      if (
        !positive(fps) ||
        typeof loop !== 'boolean' ||
        ![frame_count, width, height].every(value => Number.isSafeInteger(value) && value > 0) ||
        !positive(frame_count / fps)
      )
        continue;
      clips[name] = {
        name,
        fps,
        frame_count,
        width,
        height,
        loop,
        ...(positive(stride_px) ? { stride_px } : {}),
      };
    }
    return clips;
  }

  function chooseClip(clips, state) {
    const names = Object.hasOwn(clipOrder, state) ? clipOrder[state] : [];
    for (const name of names) {
      if (Object.hasOwn(clips, name)) return clips[name];
    }
    return null;
  }

  function speedForClip(clip, displayWidth, fallback) {
    if (
      !clip?.loop ||
      !positive(clip.stride_px) ||
      !positive(clip.width) ||
      !positive(clip.fps) ||
      !positive(clip.frame_count) ||
      !positive(displayWidth)
    )
      return fallback;
    const speed =
      clip.stride_px *
      (CLIP_DRAW_SIZE / clip.width) *
      (clip.fps / clip.frame_count) *
      (displayWidth / CLIP_REFERENCE_WIDTH);
    return positive(speed) ? speed : fallback;
  }

  function createPlayer(raw) {
    const clips = sanitizeClips(raw);
    const cache = new Map();
    let active = null;

    function videoFor(clip) {
      if (cache.has(clip.name)) return cache.get(clip.name);
      const video = document.createElement('video');
      const entry = { clip, video, failed: false, playing: false, distanceDriven: false };
      video.muted = true;
      video.playsInline = true;
      video.preload = 'auto';
      video.loop = clip.loop;
      video.addEventListener('error', () => {
        entry.failed = true;
      });
      video.src = `app/assets/sloth/${clip.name}.webm`;
      cache.set(clip.name, entry);
      return entry;
    }

    function select(state, name) {
      const clip =
        name === undefined ? chooseClip(clips, state) : Object.hasOwn(clips, name) ? clips[name] : null;
      if (active?.clip === clip || (!active && !clip)) return;
      stop();
      if (!clip) return;
      active = videoFor(clip);
      active.cachedTime = undefined;
      if (active.video.readyState >= 1 && !active.failed) active.video.currentTime = 0;
    }

    function draw(ctx, { x, y, width, height }, distance, playbackRate = 1) {
      if (!active || active.failed) return false;
      const { video, clip } = active;
      const gaitDistance = (clip.stride_px * CLIP_DRAW_SIZE) / clip.width;
      try {
        if (clip.loop && positive(gaitDistance) && Number.isFinite(distance)) {
          return drawGait(active, ctx, { x, y, width, height }, distance, gaitDistance);
        }
        if (video.playbackRate !== playbackRate) video.playbackRate = playbackRate;
        if (!active.playing) {
          active.playing = true;
          active.distanceDriven = false;
          video.play()?.catch(() => {
            /* A decoded first frame can still be drawn. */
          });
        }
        if (video.readyState < 2) return false;
        ctx.drawImage(video, x, y, width, height);
        return true;
      } catch {
        return false;
      }
    }

    function drawGait(entry, ctx, box, distance, stride) {
      const { video, clip } = entry;
      if (!entry.distanceDriven) video.pause();
      entry.distanceDriven = true;
      entry.playing = false;
      if (video.readyState >= 2 && !video.seeking) {
        if (entry.cachedTime !== video.currentTime) {
          if (!entry.frame) {
            entry.frame = document.createElement('canvas');
            entry.frame.width = clip.width;
            entry.frame.height = clip.height;
            entry.context = entry.frame.getContext('2d');
          }
          entry.context.clearRect(0, 0, clip.width, clip.height);
          entry.context.drawImage(video, 0, 0, clip.width, clip.height);
          entry.cachedTime = video.currentTime;
        }
        const phase = (((distance % stride) + stride) % stride) / stride;
        const frame = Math.min(clip.frame_count - 1, Math.floor(phase * clip.frame_count));
        const time = frame / clip.fps;
        if (Math.abs(video.currentTime - time) >= 0.5 / clip.fps) video.currentTime = time;
      }
      if (entry.cachedTime === undefined) return false;
      // Seek asynchronously and keep the last good alpha frame on screen.
      ctx.drawImage(entry.frame, box.x, box.y, box.width, box.height);
      return true;
    }

    function stop() {
      if (active) {
        active.video.pause();
        active.playing = false;
        active.distanceDriven = false;
      }
      active = null;
    }

    return { select, draw, stop };
  }

  const api = { sanitizeClips, chooseClip, speedForClip, createPlayer };
  if (typeof module === 'object') module.exports = api;
  else globalThis.SlothClips = api;
})();
