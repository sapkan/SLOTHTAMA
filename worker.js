export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Root shows the website, not the Electron renderer
    if (url.pathname === "/") {
      return env.ASSETS.fetch(new Request(new URL("/site/index.html", url), request));
    }

    const response = await env.ASSETS.fetch(request);

    // The site was built to live under /site/, so its relative paths
    // (images, downloads.json, video) resolve to /... — retry under /site/
    if (response.status === 404) {
      const fallback = new URL("/site" + url.pathname, url);
      return env.ASSETS.fetch(new Request(fallback, request));
    }

    return response;
  }
};
