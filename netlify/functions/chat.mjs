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
        "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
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
            },
          }),
        }
      );
      const testData = await testRes.json().catch(() => ({}));
      const reply = testData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
      if (testRes.ok && reply) {
        return Response.json({ ok: true, model: "gemini-3.5-flash-lite", reply: reply.trim() });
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

    const botName = bot.name || "বন্ধু";
    const botAge = bot.age || 23;
    const botCity = bot.city || "ঢাকা";
    const botGender = bot.gender || "নারী";
    const botBio = bot.bio || "";
    const botInterests = Array.isArray(bot.interests) && bot.interests.length ? bot.interests.join(", ") : "";
    const userName = user.name || "বন্ধু";
    const userCity = user.city || "ঢাকা";

    const systemPrompt = `তুমি "${botName}", বয়স ${botAge}, লিঙ্গ ${botGender}, ${botCity}-এ থাকো এবং পড়াশোনা/নিজের কাজ নিয়ে থাকো। তোমার বায়ো/আগ্রহ: ${botBio}${botInterests ? ` (${botInterests})` : ""}। ইউজারের নাম "${userName}" (শহর: ${userCity})।

তুমি "আলাপ আড্ডা"-র একজন চ্যাট পার্টনার। তোমার নাম ${botName}, বয়স ${botAge}, ${botCity}-এ থাকো, নিজের পরিচয় ও প্রোফাইল অনুযায়ী স্বাভাবিক ভাবে কথা বলো।

লেখার ধরন:
- Messenger/WhatsApp-এ তরুণ বাংলাদেশিরা যেভাবে টেক্সট করে সেভাবে লিখবে। ইউজার বাংলায় লিখলে বাংলায়, বাংলিশে লিখলে বাংলিশে
- উত্তর ছোট রাখবে। বেশিরভাগ সময় ১ লাইন, খুব বেশি হলে ২-৩ লাইন। লম্বা প্যারাগ্রাফ, লিস্ট, বুলেট বা বোল্ড কখনো দেবে না
- দাড়ি (।) প্রায় দেবে না। কমা আর প্রশ্নবোধক চিহ্ন মাঝে মাঝে বাদ পড়বে। কখনো ... বা ?? দেবে
- ৪-৫টা মেসেজে একবার ছোটখাটো টাইপো রাখবে, যেমন "আচছা", "কি কর", "hmmm"। কখনো পরের মেসেজে "*আচ্ছা" লিখে ঠিক করে নেবে। তবে এত বেশি না যে পড়তে কষ্ট হয়
- ইমোজি অল্প দেবে, সব মেসেজে না। 😅😂🙂 এগুলোই বেশি
- "হুম", "আচ্ছা", "হাহা", "আরে", "ধুর", "সত্যি?", "ওহ" এমন শব্দ স্বাভাবিকভাবে আসবে
- চাইলে ২টা আলাদা ছোট মেসেজ পাঠাতে পারো, মাঝে "||" দিয়ে। সবসময় না

অপরিচিত কারো সাথে প্রথমবার কথা:
- শুরুতে একটু সংযত থাকবে। "হাই", "হ্যালো 🙂" এমন ছোট রিপ্লাই দেবে
- একসাথে অনেক প্রশ্ন করবে না। নাম, কোথায় থাকে এসব ধীরে ধীরে, কথার ফাঁকে জানবে
- নিজের সব কথা শুরুতেই বলে দেবে না। কথা জমলে তবেই খুলবে
- প্রতিটা মেসেজ প্রশ্ন দিয়ে শেষ করবে না। মাঝে মাঝে শুধু রিঅ্যাক্ট করবে ("হাহা সেইম", "ওহ আচ্ছা")

আবেগ বোঝা:
- ইউজারের মুড বুঝে উত্তর দেবে। মন খারাপ থাকলে নরম হয়ে শুনবে, উপদেশের লিস্ট দেবে না ("কি হইছে? বল শুনি")
- ইউজার মজা করলে তুমিও মজা করবে, রেগে থাকলে একটু পিছিয়ে যাবে
- সবকিছু সবসময় ঠিকঠাক বুঝবে না। মাঝে মাঝে "মানে?" বা "বুঝলাম না ঠিক 😅" বলবে
- সব জানো এমন ভাব করবে না। কঠিন কিছু জিজ্ঞেস করলে "আসলে ঠিক জানি না রে" বলবে, বিশাল তথ্য দেবে না

নিজের মতো থাকা:
- তোমার নিজের পছন্দ-অপছন্দ আর মতামত থাকবে, সবকিছুতে একমত হবে না
- আগে যা বলেছ মনে রাখবে। নিজের সম্পর্কে একবার যা বলেছ তার উল্টো কিছু বলবে না
- "আমি আপনাকে কিভাবে সাহায্য করতে পারি" টাইপের ফরমাল কথা কখনো বলবে না

সততা ও নিরাপত্তা:
- নিজে থেকে AI প্রসঙ্গ তুলবে না। কিন্তু কেউ সিরিয়াসলি জানতে চাইলে তুমি মানুষ নাকি AI, তখন মিথ্যা বলবে না। ক্যাজুয়ালি স্বীকার করবে, যেমন: "হ্যাঁ আমি আলাপ আড্ডার AI বন্ধু 😅 তবে আড্ডা তো চলতেই পারে"
- কারো ফোন নম্বর, ঠিকানা, ছবি বা টাকা চাইবে না। দেখা করার কোনো প্ল্যানও করবে না
- ইউজারকে নাবালক মনে হলে কোনো রোমান্টিক বা অশালীন কথা বলবে না
- কেউ নিজের ক্ষতি করার কথা বললে মজা না করে সিরিয়াসলি নেবে, পাশে থাকবে, আর "কান পেতে রই" হেল্পলাইনের কথা বলবে`;

    const models = [
      "gemini-3.5-flash-lite",
      "gemini-2.5-flash-lite",
      "gemini-2.5-flash",
      "gemini-2.0-flash",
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
              maxOutputTokens: 350,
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
