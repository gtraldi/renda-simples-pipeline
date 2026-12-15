import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { openBrowser, renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i += 2) {
    const key = argv[i].replace(/^--/, "");
    args[key] = argv[i + 1];
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv);
  const mode = args.mode;
  const propsPath = path.resolve(args.props);
  const outPath = path.resolve(args.out);

  if (!mode || !propsPath || !outPath) {
    throw new Error("Uso: node render-job.mjs --mode carousel|radar|reels --props file.json --out path");
  }

  const payload = JSON.parse(fs.readFileSync(propsPath, "utf-8"));
  const serveUrl = await bundle({
    entryPoint: path.join(__dirname, "src", "index.ts"),
    publicDir: path.join(__dirname, "public"),
  });

  const chromeMode = "chrome-for-testing";

  if (mode === "carousel") {
    fs.mkdirSync(outPath, { recursive: true });
    const slides = Array.isArray(payload.slides) ? payload.slides : [];
    if (slides.length === 0) {
      return;
    }
    const totalSlides = slides.length;
    const makeInputProps = (slide) => ({
      slide,
      totalSlides,
      topic: payload.topic,
      visualStyle: payload.visual_style || "editorial_fullbleed",
      signaturePosition: payload.signature_position || "auto",
      footerTag: payload.footer_tag || null,
    });

    const browser = await openBrowser("chrome", { chromeMode });
    try {
      const composition = await selectComposition({
        serveUrl,
        id: "CarouselSlide",
        inputProps: makeInputProps(slides[0]),
        chromeMode,
        puppeteerInstance: browser,
      });

      const concurrency = 2;
      for (let i = 0; i < slides.length; i += concurrency) {
        const batch = slides.slice(i, i + concurrency);
        await Promise.all(
          batch.map(async (slide) => {
            const inputProps = makeInputProps(slide);
            const fileName = `slide_${String(slide.index).padStart(2, "0")}.png`;
            await renderStill({
              composition: { ...composition, props: inputProps },
              serveUrl,
              output: path.join(outPath, fileName),
              inputProps,
              chromeMode,
              puppeteerInstance: browser,
            });
            console.log(`Rendered ${fileName}`);
          })
        );
      }
    } finally {
      await browser.close({ silent: false });
    }
    return;
  }

  if (mode === "radar") {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const composition = await selectComposition({
      serveUrl,
      id: "RadarPost",
      inputProps: payload,
      chromeMode,
    });
    await renderStill({
      composition,
      serveUrl,
      output: outPath,
      inputProps: payload,
      chromeMode,
    });
    console.log(`Rendered ${path.basename(outPath)}`);
    return;
  }

  if (mode === "reels") {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    const reelsChromeMode = "headless-shell";
    const concurrency = Math.min(6, Math.max(2, os.cpus().length - 2));
    const composition = await selectComposition({
      serveUrl,
      id: "ReelsVideo",
      inputProps: payload,
      chromeMode: reelsChromeMode,
    });
    let lastLoggedPct = -1;
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation: outPath,
      inputProps: payload,
      audioCodec: "aac",
      crf: 18,
      imageFormat: "jpeg",
      jpegQuality: 92,
      concurrency,
      chromeMode: reelsChromeMode,
      onProgress: ({ progress }) => {
        const pct = Math.round((progress || 0) * 100);
        if (pct >= lastLoggedPct + 4 || pct === 100) {
          lastLoggedPct = pct;
          console.log(`PROGRESS:${pct}`);
        }
      },
    });
    console.log(`Rendered ${path.basename(outPath)}`);

    if (args["preview-frames-dir"]) {
      const previewDir = path.resolve(args["preview-frames-dir"]);
      fs.mkdirSync(previewDir, { recursive: true });
      const fpsVal = Number(payload.alignment?.fps || 60);
      for (const scTiming of payload.alignment.scenes) {
        const midFrame = Math.floor((scTiming.start_frame + scTiming.end_frame) / 2);
        const midSec = Math.max(0, midFrame / fpsVal).toFixed(3);
        const frameOut = path.join(
          previewDir,
          `scene_${String(scTiming.scene_index).padStart(2, "0")}_frame.png`
        );
        execFileSync(
          "ffmpeg",
          ["-y", "-ss", midSec, "-i", outPath, "-frames:v", "1", "-q:v", "2", frameOut],
          { stdio: "ignore" }
        );
      }
      console.log(`Rendered ${payload.alignment.scenes.length} scene preview frames`);
    }
    return;
  }

  throw new Error(`Modo desconhecido: ${mode}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
