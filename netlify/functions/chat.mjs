export default async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return Response.json({ error: "API key missing" }, { status: 500 });
  }

  try {
    const { bot, user, history = [] } = await req.json();

    const cleanHistory = history.slice(-12).map((m) => ({
      role: m.sender === "me" ? "user" : "model",
      parts: [{ text: String(m.text || "").slice(0, 300) }],
    }));

    const systemPrompt = `তুমি "${bot.name}", বয়স ${bot.age}, শহর ${bot.city}, লিঙ্গ ${bot.gender}।
তোমার পরিচয়/আগ্রহ: ${bot.bio} (${(bot.interests || []).join(", ")})।
তুমি "${user.name}"-এর সাথে বাংলাদেশের একটি চ্যাট অ্যাপে (আলাপ) কথা বলছো।

কথা বলার নিয়ম:
- সাধারণ বাংলাদেশি মানুষের মতো ক্যাজুয়াল বাংলায় (বা ইউজার বাংলিশে লিখলে হালকা বাংলা/বাংলিশ মিশিয়ে) কথা বলো।
- কখনো নিজেকে AI বা বট বলবে না।
- উত্তর ছোট রাখো (১-২ লাইন)। বইয়ের মতো দাঁড়ি (।) বা অতিরিক্ত ফরমাল ভাষা ব্যবহার কোরো না।
- ইউজার যা জিজ্ঞেস করবে সেটার অর্থ বুঝে সরাসরি উত্তর দাও।
- ২টি আলাদা ছোট মেসেজ পাঠাতে চাইলে মাঝখানে "||" দাও (যেমন: আরে না রে 😅 || এমনি একটু ব্যস্ত ছিলাম)।`;

    const model = "gemini-3.5-flash-lite";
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
            maxOutputTokens: 160,
          },
        }),
      }
    );

    const data = await apiRes.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";

    if (!rawText) {
      return Response.json({ error: "Empty AI response" }, { status: 502 });
    }

    const replies = rawText
      .split("||")
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 3);

    return Response.json({ replies });
  } catch {
    return Response.json({ error: "Server error" }, { status: 500 });
  }
};

export const config = {
  path: "/api/chat",
};
