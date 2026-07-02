// Netlify serverless function.
// Runs on Netlify's server, NOT in the browser — so the API key stays hidden from users.
// URL once deployed: /.netlify/functions/ask-ai
//
// Uses Google's Gemini API (has a FREE tier — no credit card, no paid credits needed
// for light/personal use, only rate-limited). Get a free key at:
// https://aistudio.google.com/apikey

exports.handler = async function (event) {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method Not Allowed" };
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return {
      statusCode: 500,
      body: JSON.stringify({
        error: "GEMINI_API_KEY set nahi hai. Netlify dashboard -> Site configuration -> Environment variables me isse add karein. Free key yahan se milegi: https://aistudio.google.com/apikey"
      })
    };
  }

  try {
    const { systemPrompt, userContent } = JSON.parse(event.body);

    // userContent from the frontend looks like:
    // [ { type:"image", source:{ type:"base64", media_type, data } }, { type:"text", text } ]
    // Convert it into Gemini's "parts" format.
    const parts = userContent.map((item) => {
      if (item.type === "image") {
        return {
          inline_data: {
            mime_type: item.source.media_type,
            data: item.source.data
          }
        };
      }
      return { text: item.text };
    });

    const geminiUrl =
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=" +
      apiKey;

    const response = await fetch(geminiUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts }]
      })
    });

    const raw = await response.json();

    if (!response.ok) {
      return {
        statusCode: response.status,
        body: JSON.stringify({ error: raw.error ? raw.error.message : "Gemini API error" })
      };
    }

    const text =
      raw.candidates &&
      raw.candidates[0] &&
      raw.candidates[0].content &&
      raw.candidates[0].content.parts
        ? raw.candidates[0].content.parts.map((p) => p.text || "").join("\n")
        : "";

    // Reshape into the same { content: [{text}] } format the frontend already expects,
    // so index.html needs no changes.
    return {
      statusCode: 200,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: [{ text }] })
    };
  } catch (err) {
    return {
      statusCode: 500,
      body: JSON.stringify({ error: err.message })
    };
  }
};
