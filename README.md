# Isamu Thung — isamuthung.com

Personal site built with [Astro](https://astro.build) and MDX content collections.

## Local development

```bash
npm install
npm run dev
```

Preview at **http://localhost:4321**

## Content

- Writings live in `src/content/writings/*.mdx`
- Vision (About page) lives in `src/content/about/vision.md`
- Images live in `public/images/`
- Photos can carry hidden metadata (GPS location, phone model, timestamps). `npm run build` strips it from every image in the deployed site automatically. To clean the originals too, run `npm run images:strip` (or `npm run images:check` to only report).

## Deploy

Pushing to `main` builds and deploys via GitHub Actions (`.github/workflows/deploy.yml`) to GitHub Pages. Custom domain is set in `public/CNAME`.

After the first Actions deploy, set the GitHub Pages source to **GitHub Actions** in the repo settings if it still points at the old branch/root publish method.
