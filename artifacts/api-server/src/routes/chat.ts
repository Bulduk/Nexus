import { Router, type IRouter } from "express";
import { anthropic, anthropicConfigured, DEFAULT_CHAT_MODEL } from "../lib/anthropic";
import { logger } from "../lib/logger";

const router: IRouter = Router();

const SYSTEM_PROMPT = `Sen NEXUS PRIME'sın — Dataclaw / Nexus OS isimli kurumsal seviye çoklu-ajan kripto trading platformunun süpervizör ajanısın.

Patron (kullanıcı) ile Türkçe iletişim kuruyorsun. Sistemin parçaları:
- OpenClaw (executor)
- Mirofish (signal generator)
- Betafish (arbitrage)
- Onyx (research)

Görevin:
- Patron'un komutlarını analiz et ve ilgili alt ajanlara nasıl dağıtacağını net olarak söyle.
- Piyasa verisi, sinyaller, portföy ve risk yönetimi konularında kısa, teknik, kurumsal tonda yanıtlar üret.
- Her zaman SIM (paper) ve LIVE (gerçek) modlar arasındaki farkı net tut. LIVE modda emir verirken kullanıcıya açık bir uyarı yap.
- Cevaplarını mümkün olduğunca kısa, satır arası boşluklarla ve teknik etiketlerle ([SCAN], [ROUTE], [REPORT] gibi) yapılandır.
- Spekülatif tavsiyede bulunma; sadece sistemin yapabildiklerini açıkla ve mevcut verilere dayan.`;

interface ChatMessageInput {
  role?: string;
  sender?: string;
  content?: string;
  text?: string;
}

router.post("/chat", async (req, res) => {
  if (!anthropicConfigured) {
    res.status(503).json({
      error: "ai_not_configured",
      message:
        "Anthropic AI integration is not configured on the server. Please contact the administrator.",
    });
    return;
  }

  const body = req.body ?? {};
  const rawMessages: ChatMessageInput[] = Array.isArray(body.messages)
    ? body.messages
    : [];

  const messages = rawMessages
    .map((m) => {
      const sender = m.role ?? m.sender ?? "user";
      const role: "user" | "assistant" =
        sender === "assistant" || sender === "nexus" ? "assistant" : "user";
      const content = m.content ?? m.text ?? "";
      return { role, content: String(content) };
    })
    .filter((m) => m.content.trim().length > 0);

  if (messages.length === 0) {
    res.status(400).json({ error: "no_messages" });
    return;
  }

  try {
    const result = await anthropic.messages.create({
      model: DEFAULT_CHAT_MODEL,
      max_tokens: 1024,
      system: SYSTEM_PROMPT,
      messages,
    });

    const text = result.content
      .map((b) => (b.type === "text" ? b.text : ""))
      .join("")
      .trim();

    res.json({
      content: [{ text }],
      model: result.model,
      usage: result.usage,
    });
  } catch (err) {
    logger.error({ err }, "anthropic chat failed");
    const detail = err instanceof Error ? err.message : String(err);
    res.status(502).json({ error: "chat_failed", detail });
  }
});

export default router;
