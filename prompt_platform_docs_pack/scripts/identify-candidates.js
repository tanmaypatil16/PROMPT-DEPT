/* eslint-disable @typescript-eslint/no-require-imports */
const fs = require("node:fs");

const file = "scripts/generated/github-prompts.json";
if (fs.existsSync(file)) {
  const data = JSON.parse(fs.readFileSync(file, "utf8"));

  // Select 10 diverse website/UI prompts and 10 diverse visual/illustration prompts
  const sitePrompts = data.filter((d) => d.source_url && d.source_url.includes("siteprompt"));
  const imagePrompts = data.filter((d) => d.source_url && !d.source_url.includes("siteprompt"));

  console.log(`SitePrompts: ${sitePrompts.length}, ImagePrompts: ${imagePrompts.length}`);

  const candidates = [
    // 10 top website/UI prompts
    ...sitePrompts.slice(0, 10).map((p) => ({
      slug: p.slug,
      title: p.title,
      type: "Website / UI Design",
      hasVideoRef: Boolean(p.prompt_text && p.prompt_text.includes(".mp4")),
    })),
    // 10 top creative image prompts
    ...imagePrompts.slice(0, 10).map((p) => ({
      slug: p.slug,
      title: p.title,
      type: "Creative / Image Direction",
      hasVideoRef: false,
    })),
  ];

  console.log("20 Diverse Candidates across categories:");
  console.log(JSON.stringify(candidates, null, 2));
}
