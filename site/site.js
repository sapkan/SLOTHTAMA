'use strict';
(() => {
  const agent = navigator.userAgent;
  const mobile =
    /Android|iPad|iPhone|iPod/i.test(agent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const platform = /Windows/i.test(agent)
    ? 'windows'
    : /Macintosh|Mac OS/i.test(agent)
      ? 'macos'
      : /Linux/i.test(agent)
        ? 'linux'
        : '';
  const action = document.querySelector('#primary-download');
  if (mobile) {
    document.querySelector('#mobile-note').hidden = false;
    document.querySelector('#copy-link').onclick = async () => {
      const status = document.querySelector('#copy-status');
      try {
        const url = new URL(location.href);
        url.hash = '';
        await navigator.clipboard.writeText(url.href);
        status.textContent = 'Page link copied.';
      } catch {
        status.textContent = 'Copy the address from your browser.';
      }
    };
  } else if (platform && action) {
    const download = document.querySelector('[data-download="' + platform + '"]');
    if (download) {
      action.href = download.href;
      action.textContent = download.textContent;
    }
  }
  document.querySelector('#load-demo').onclick = event => {
    event.preventDefault();
    const link = event.currentTarget;
    // Creating the frame on demand defers every demo request until this click.
    const iframe = document.createElement('iframe');
    iframe.src = link.href;
    iframe.title = 'Slothy! browser preview (limited)';
    iframe.width = '1120';
    iframe.height = '815';
    document.querySelector('#demo-frame').append(iframe);
    link.hidden = true;
    iframe.focus();
  };
  const tour = document.querySelector('.tour video');
  const playTour = document.querySelector('#play-tour');
  if (tour && playTour) {
    // Keep the still visible without showing a loading spinner before playback.
    tour.controls = false;
    playTour.hidden = false;
    playTour.onclick = async () => {
      try {
        await tour.play();
        tour.controls = true;
        playTour.hidden = true;
        tour.focus({ preventScroll: true });
      } catch {
        playTour.textContent = 'Retry tour';
        document.querySelector('.gallery').open = true;
      }
    };
  }
  const video = document.querySelector('.hero video');
  if (!video) return;
  const toggle = document.querySelector('#motion');
  video.controls = false;
  toggle.hidden = false;
  video.addEventListener('play', () => {
    toggle.textContent = 'Pause clip';
  });
  video.addEventListener('pause', () => {
    toggle.textContent = 'Play clip';
  });
  toggle.onclick = () => {
    if (video.paused)
      video.play().catch(() => {
        toggle.textContent = 'Retry clip';
      });
    else video.pause();
  };
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  function updateMotion() {
    if (motion.matches) video.pause();
    else if (!navigator.connection?.saveData) video.play().catch(() => {});
  }
  motion.addEventListener('change', updateMotion);
  if ('requestIdleCallback' in window) requestIdleCallback(updateMotion, { timeout: 2000 });
  else window.addEventListener('load', updateMotion, { once: true });
})();
