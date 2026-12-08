const AGNES_BASE = "https://apihub.agnes-ai.com";
const MODEL = "agnes-video-2.5-flash";
function json(statusCode, body) { return { statusCode, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: JSON.stringify(body) }; }
exports.handler = async (event) => {
  const apiKey = process.env.AGNES_API_KEY;
  if (!apiKey) return json(500, { error: "Server setup incomplete: AGNES_API_KEY is missing in Netlify." });
  const auth = { Authorization: `Bearer ${apiKey}` };
  try {
    if (event.httpMethod === "POST") {
      const input = JSON.parse(event.body || "{}");
      const prompt = String(input.prompt || "").trim();
      if (!prompt) return json(400, { error: "Please enter a video description." });
      if (prompt.length > 2000) return json(400, { error: "Please keep the description under 2,000 characters." });
      const ratios = ["16:9", "9:16", "1:1"];
      const aspect_ratio = ratios.includes(input.aspect_ratio) ? input.aspect_ratio : "16:9";
      const seconds = String(Math.min(12, Math.max(4, Math.round(Number(input.seconds || 5)))));
      const upstream = await fetch(`${AGNES_BASE}/v1/videos`, { method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ model: MODEL, prompt, mode: "text", seconds, size: "720P", aspect_ratio, n: 1 }) });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) return json(upstream.status, { error: data.error?.message || data.message || `Agnes returned HTTP ${upstream.status}. Check your key, quota and model access.` });
      const video_id = data.video_id || data.id;
      if (!video_id) return json(502, { error: "Agnes did not return a video ID." });
      return json(200, { video_id, model: data.model || MODEL, status: data.status || "queued" });
    }
    if (event.httpMethod === "GET") {
      const videoId = event.queryStringParameters?.video_id;
      const modelName = event.queryStringParameters?.model_name || MODEL;
      if (!videoId) return json(400, { error: "Missing video_id." });
      if (modelName !== MODEL) return json(400, { error: "Unsupported video model." });
      const url = new URL(`${AGNES_BASE}/agnesapi`);
      url.searchParams.set("video_id", videoId); url.searchParams.set("model_name", MODEL);
      const upstream = await fetch(url.toString(), { headers: auth });
      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) return json(upstream.status, { error: data.error?.message || data.message || `Agnes status check failed with HTTP ${upstream.status}.` });
      return json(200, { status: data.status, progress: data.progress, url: data.url, error: data.error });
    }
    return json(405, { error: "Method not allowed." });
  } catch (error) { return json(500, { error: error.message || "Unexpected server error." }); }
};
