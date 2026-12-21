export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    // Show the website at the root instead of the Electron renderer
    if (url.pathname === "/") {
      return env.ASSETS.fetch(new Request(new URL("/site/index.html", url), request));
    }
    return env.ASSETS.fetch(request);
  }
};
