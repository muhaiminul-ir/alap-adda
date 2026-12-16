export default async (req) => {
  const apiKey = (
    (typeof Netlify !== "undefined" && Netlify.env?.get("GEMINI_API_KEY")) ||
    process.env.GEMINI_API_KEY ||
    ""
  ).trim();

  if (req.method === "GET") {
    return Response.json({ status: "ready", keySet: Boolean(apiKey) });
  }

  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  if (!apiKey) {
    return Response.json({ error: "GEMINI_API_KEY missing" }, { status: 500 });
  }

  try {
    const { bot = {}, user = {}, history = [] } = await req.json();

    const cleanHistory = [];
    for (const m of history.slice(-12)) {
      const role = m.sender === "me" ? "user" : "model";
      const text = String(m.text || "").trim().slice(0, 300);
      if (!text) continue;
      if (cleanHistory.length === 0 && role !== "user") continue;
      const last = cleanHistory[cleanHistory.length - 1];
      if (last && last.role === role) {
        last.parts[0].text += "\n" + text;
      } else {
        cleanHistory.push({ role, parts: [{ text }] });
      }
    }

    if (!cleanHistory.length) {
      return Response.json({ error: "Empty history" }, { status: 400 });
    }

    const systemPrompt = `তুমি "${bot.name || "বন্ধু"}", বয়স ${bot.age || 23}, শহর ${bot.city || "ঢাকা"}, লিঙ্গ ${bot.gender || "নারী"}।
তোমার পরিচয়/আগ্রহ: ${bot.bio || ""} (${(bot.interests || []).join(", ")})।
তুমি "${user.name || "বন্ধু"}"-এর সাথে বাংলাদেশের একটি চ্যাট অ্যাপে (আলাপ) কথা বলছো।

কথা বলার নিয়ম:
- সাধারণ বাংলাদেশি মানুষের মতো ক্যাজুয়াল বাংলায় (বা ইউজার বাংলিশে লিখলে হালকা বাংলা/বাংলিশ মিশিয়ে) কথা বলো।
- কখনো নিজেকে AI বা বট বলবে না।
- উত্তর ছোট রাখো (১-২ লাইন)। বইয়ের মতো দাঁড়ি (।) বা অতিরিক্ত ফরমাল ভাষা ব্যবহার কোরো না।
- ইউজার যা জিজ্ঞেস করবে সেটার অর্থ বুঝে সরাসরি উত্তর দাও।
- ২টি আলাদা ছোট মেসেজ পাঠাতে চাইলে মাঝখানে "||" দাও (যেমন: আরে না রে 😅 || এমনি একটু ব্যস্ত ছিলাম)।`;

    const models = [
      "gemini-2.5-flash-lite",
      "gemini-2.5-flash",
      "gemini-2.0-flash",
      "gemini-2.0-flash-lite",
    ];

    let rawText = "";
    let lastError = "No model responded";

    for (const model of models) {
      const apiRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: cleanHistory,
            generationConfig: {
              temperature: 0.9,
              maxOutputTokens: 400,
            },
          }),
        }
      );

      const data = await apiRes.json().catch(() => ({}));
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";

      if (apiRes.ok && text) {
        rawText = text;
        break;
      }
      lastError = data?.error?.message || `HTTP ${apiRes.status} (${model})`;
    }

    if (!rawText) {
      return Response.json({ error: lastError }, { status: 502 });
    }

    const replies = rawText
      .replace(/^["']|["']$/g, "")
      .split("||")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);

    return Response.json({ replies });
  } catch (err) {
    return Response.json({ error: err?.message || "Server error" }, { status: 500 });
  }
};

export const config = {
  path: "/api/chat",
};
