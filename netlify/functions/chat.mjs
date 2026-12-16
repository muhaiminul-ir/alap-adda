export default async (req) => {
  const apiKey = (
    (typeof Netlify !== "undefined" && Netlify.env?.get("GEMINI_API_KEY")) ||
    process.env.GEMINI_API_KEY ||
    ""
  ).trim();

  const url = new URL(req.url);

  if (req.method === "GET") {
    if (url.searchParams.get("test") === "1") {
      if (!apiKey) {
        return Response.json(
          { ok: false, error: "GEMINI_API_KEY missing in Netlify environment variables" },
          { status: 500 }
        );
      }
      const testRes = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: "হ্যালো, এক শব্দে উত্তর দাও।" }] }],
            generationConfig: {
              maxOutputTokens: 50,
              thinkingConfig: { thinkingBudget: 0 },
            },
          }),
        }
      );
      const testData = await testRes.json().catch(() => ({}));
      const reply = testData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (testRes.ok && reply) {
        return Response.json({ ok: true, model: "gemini-2.5-flash", reply: reply.trim() });
      }
      return Response.json(
        {
          ok: false,
          status: testRes.status,
          error: testData?.error?.message || testData,
        },
        { status: 502 }
      );
    }

    return Response.json({ status: "ready", keySet: Boolean(apiKey) });
  }

  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  if (!apiKey) {
    return Response.json({ error: "GEMINI_API_KEY missing" }, { status: 500 });
  }

  try {
    const body = await req.json();
    const bot = body.bot || {};
    const user = body.user || {};
    const rawList = Array.isArray(body.history)
      ? body.history
      : Array.isArray(body.messages)
      ? body.messages
      : body.message
      ? [{ sender: "me", text: body.message }]
      : [];

    const cleanHistory = [];
    for (const m of rawList.slice(-12)) {
      const rawSender = m.sender || m.from || m.role || "";
      const role = rawSender === "me" || rawSender === "user" ? "user" : "model";
      const text = String(m.text || m.content || "").trim().slice(0, 350);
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
তুমি "${user.name || "বন্ধু"}" (শহর: ${user.city || "ঢাকা"})-এর সাথে বাংলাদেশের একটি চ্যাট অ্যাপে (আলাপ) কথা বলছো।

কথা বলার নিয়ম:
- সাধারণ তরুণ বাংলাদেশি মানুষের মতো Messenger/WhatsApp-এ টেক্সট করার ঢঙে ক্যাজুয়াল বাংলায় (বা ইউজার বাংলিশে লিখলে হালকা বাংলা/বাংলিশ মিশিয়ে) কথা বলো।
- কখনো নিজেকে AI বা বট বলবে না।
- উত্তর খুব ছোট রাখো (১-২ লাইন)। বইয়ের সাধু ভাষা বা ফরমাল দাঁড়ি (।) ব্যবহার কোরো না।
- ইউজার যা জিজ্ঞেস করবে বা বলবে সেটার অর্থ বুঝে সরাসরি ও স্বাভাবিক মানুষের মতো উত্তর দাও।
- চাইলে ২টি আলাদা ছোট মেসেজ পাঠাতে পারো, মাঝখানে "||" দিয়ে (যেমন: আরে না রে 😅 || এমনি একটু ব্যস্ত ছিলাম)। সবসময় ২টা দিতে হবে না।`;

    const models = [
      "gemini-2.5-flash",
      "gemini-2.5-flash-lite",
      "gemini-2.0-flash",
    ];

    let rawText = "";
    let lastError = "No model responded";

    for (const model of models) {
      const generationConfig = {
        temperature: 0.9,
        maxOutputTokens: 350,
      };
      if (model.startsWith("gemini-2.5")) {
        generationConfig.thinkingConfig = { thinkingBudget: 0 };
      }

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
            generationConfig,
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
