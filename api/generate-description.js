module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Método não permitido." });
  }
  const apiKey = process.env.OPENAI_API_KEY;
  const supabaseUrl = process.env.SUPABASE_URL || "https://tactotmpobodvvgfnoev.supabase.co";
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY || "sb_publishable_n4DUrfvGD10uIaWkUZHW4w_FMNFSfhL";
  if (!apiKey) {
    return res.status(503).json({ error: "A integração ainda precisa ser configurada nas variáveis da Vercel." });
  }
  const auth = req.headers.authorization || "";
  if (!auth.startsWith("Bearer ")) return res.status(401).json({ error: "Faça login para usar a geração de descrição." });
  try {
    const userCheck = await fetch(supabaseUrl.replace(/\/$/, "") + "/auth/v1/user", {
      headers: { apikey: supabaseAnonKey, Authorization: auth }
    });
    if (!userCheck.ok) return res.status(401).json({ error: "Sessão inválida. Entre novamente." });
    const body = req.body || {};
    const name = String(body.name || "").slice(0, 120);
    const category = String(body.category || "").slice(0, 80);
    const size = String(body.size || "").slice(0, 40);
    const color = String(body.color || "").slice(0, 60);
    const image = typeof body.image === "string" ? body.image : "";
    if (!name && !image) return res.status(400).json({ error: "Informe o nome da peça ou envie uma foto." });
    if (image && (!/^data:image\/(jpeg|png|webp);base64,/.test(image) || image.length > 7000000)) {
      return res.status(400).json({ error: "A foto precisa ser JPG, PNG ou WEBP e ter até aproximadamente 5 MB." });
    }
    const content = [{
      type: "input_text",
      text: "Crie uma descrição comercial em português do Brasil para uma peça de roupa da loja Belíssima Moda Feminina. Use linguagem natural, atraente e objetiva, adequada a anúncio de loja. Dados fornecidos pelo lojista: nome: " + (name || "não informado") + "; categoria: " + (category || "não informada") + "; tamanho: " + (size || "não informado") + "; cor: " + (color || "não informada") + ". Se houver foto, descreva somente características visíveis com segurança. Não invente tecido, composição, medidas, marca, caimento, benefícios ou detalhes que não possam ser confirmados. Não inclua preço, estoque, hashtags ou emojis em excesso. Retorne somente a descrição pronta, em 2 a 4 frases."
    }];
    if (image) content.push({ type: "input_image", image_url: image, detail: "low" });
    const ai = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + apiKey },
      body: JSON.stringify({
        model: process.env.OPENAI_MODEL || "gpt-6.3-astra",
        store: false,
        input: [{ role: "user", content }]
      })
    });
    const result = await ai.json();
    if (!ai.ok) return res.status(502).json({ error: result?.error?.message || "O serviço de IA não conseguiu gerar a descrição." });
    const description = result.output_text || (result.output || [])
      .flatMap(item => item.content || [])
      .filter(item => item.type === "output_text")
      .map(item => item.text).join("\n").trim();
    if (!description) return res.status(502).json({ error: "A IA retornou uma resposta vazia. Tente novamente." });
    return res.status(200).json({ description });
  } catch (error) {
    console.error("generate-description error:", error);
    return res.status(500).json({ error: "Erro interno ao gerar a descrição." });
  }
};
