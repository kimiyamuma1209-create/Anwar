import express from "express";
import multer from "multer";
import { GoogleGenAI } from "@google/genai";

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024 },
});

const apiKey = process.env.GEMINI_API_KEY;
const ai = new GoogleGenAI({ apiKey });

const MASTER_RECONSTRUCTION_PROMPT = `Process the attached source image as an exact and absolute 1:1 structural copy of the subject, treating it as an unyielding pixel-for-pixel reference map for features while completely ignoring its original lighting, color profile, and visual defects. Make a direct duplicate of the person from the original picture, preserving every exact anatomical anchor—including facial bone structure, inter-pupillary distance, eye shape, nose contours, lip volume, head tilt, expression, and natural asymmetries—without any facial drift, feature approximation, or identity substitution.

Despite any input blur, pixelation, low resolution, or degradation in the source image, bypass all generative guessing and lock onto the true underlying structural geometry to upgrade the technical quality. Render the final image with maximum optical sharpness, extreme micro-detail accuracy, and native 8K clarity, delivering an ultra-crisp result with zero distortion or blur.

Present the image as an uncompressed RAW studio portrait captured with a Hasselblad medium-format camera setup and an 85mm to 120mm prime lens, featuring razor-sharp focus on the irises, corneal reflections, and individual eyelashes with a smooth depth-of-field falloff, ultra-high spatial frequency micro-contrast, zero diffraction loss, and true-to-life color science with authentic CMOS sensor micro-grain.

Render the face completely bare with absolute zero makeup, zero cosmetics, zero lip gloss, zero lipstick, zero foundation, zero concealer, zero eyeliner, and zero beauty or smoothing filters of any kind—leaving only raw, natural skin. The skin must be rendered in a clean, untreated state immediately following a soap-and-water wash, showing absolute fidelity with visible open pores, fine vellus facial hair, natural freckles, micro-wrinkles, hyperpigmentation, a semi-matte sheen, accurate epidermal light transmission, natural dermal subsurface scattering, and crisp micro-relief topography without any digital upscaling artifacts or airbrushing.

Position the subject against a minimalist matte grey plaster studio backdrop, illuminated by a high-end studio lighting setup featuring a 5-foot octabox key light at a 45-degree angle, a neutral fill reflector, and a subtle rim light for clean edge separation. Preserve all original clothing, jewelry, and fabric textures with exact physical weight and placement from the source image, while completely purging all background clutter, UI overlays, watermarks, frame lines, and compression noise.

Strict Exclusions: Exclude identity drift, face swap artifacts, facial approximation, makeup, foundation, cosmetics, concealer, lipstick, lip gloss, eyeliner, eye shadow, beauty filters, skin smoothing, airbrushed skin, plastic skin, CGI render look, soft focus blur, UI overlays, watermarks, frame lines, text, compression noise, JPEG artifacts, and digital retouching.

Generate only one single image for this request. Do not create multiple variations, duplicates, or repeating versions.

FINALLY FOLLOW THE REFERENCE. RESPECT EVERY EXPLICIT REQUIREMENT. DO NOT IMPROVISE, DO NOT REDESIGN, AND DO NOT MAKE UNREQUESTED CHANGES. YOUR JOB IS TO RECONSTRUCT THE PHOTOGRAPH, NOT TO REINVENT THE PERSON.`;

const HTML_PAGE = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>1:1 Raw Studio Reconstruction (Nano Banana 2.1)</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #111; color: #eee; max-width: 720px; margin: 40px auto; padding: 0 16px; }
    .box { background: #1c1c1c; padding: 20px; border-radius: 10px; }
    button { padding: 12px 18px; font-size: 16px; font-weight: bold; cursor: pointer; border-radius: 8px; border: none; background: #facc15; color: #111; width: 100%; margin-top: 12px; }
    img { max-width: 100%; border-radius: 8px; margin-top: 12px; display: none; }
    select { width: 100%; padding: 10px; margin-top: 8px; border-radius: 8px; background: #111; color: #fff; border: 1px solid #444; }
  </style>
</head>
<body>
  <h2>1:1 Raw Studio Reconstruction (gemini-nano-banana-2.1)</h2>
  <div class="box">
    <input type="file" id="photo" accept="image/*" />
    <select id="ratio">
      <option value="3:4">3:4 Portrait</option>
      <option value="1:1">1:1 Square</option>
      <option value="9:16">9:16 Vertical</option>
      <option value="16:9">16:9 Wide</option>
    </select>
    <button id="go">Create Studio Photo</button>
    <p id="msg"></p>
    <img id="out" alt="Result" />
  </div>
  <script>
    const photo = document.getElementById("photo");
    const ratio = document.getElementById("ratio");
    const go = document.getElementById("go");
    const msg = document.getElementById("msg");
    const out = document.getElementById("out");

    go.onclick = async () => {
      if (!photo.files[0]) return (msg.textContent = "Pick a photo first.");
      go.disabled = true;
      msg.textContent = "Working...";
      out.style.display = "none";

      const fd = new FormData();
      fd.append("image", photo.files[0]);
      fd.append("aspectRatio", ratio.value);

      try {
        const r = await fetch("/api/reconstruct", { method: "POST", body: fd });
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Failed");
        out.src = \`data:\${d.mimeType};base64,\${d.base64}\`;
        out.style.display = "block";
        msg.textContent = "Done.";
      } catch (e) {
        msg.textContent = e.message;
      } finally {
        go.disabled = false;
      }
    };
  </script>
</body>
</html>`;

app.get("/", (req, res) => {
  res.type("html").send(HTML_PAGE);
});

app.post("/api/reconstruct", upload.single("image"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Please upload an image first." });
    }

    const { aspectRatio = "3:4" } = req.body;

    const imagePart = {
      inlineData: {
        data: req.file.buffer.toString("base64"),
        mimeType: req.file.mimetype,
      },
    };

    const response = await ai.models.generateContent({
      model: "gemini-nano-banana-2.1",
      contents: [imagePart, MASTER_RECONSTRUCTION_PROMPT],
      config: {
        responseModalities: ["IMAGE"],
        imageConfig: { aspectRatio },
      },
    });

    const parts = response.candidates?.[0]?.content?.parts || [];
    const imageOut = parts.find((p) => p.inlineData?.data);

    if (!imageOut) {
      const textMsg = parts.find((p) => p.text)?.text;
      return res.status(422).json({
        error: textMsg || "No image returned.",
      });
    }

    return res.json({
      mimeType: imageOut.inlineData.mimeType || "image/png",
      base64: imageOut.inlineData.data,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: err.message || "Error generating image." });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Running on port ${port}`));
