# MAI Chat

![main](https://github.com/FS-Frost/mai-chat/actions/workflows/main.yml/badge.svg)

https://fs-frost.github.io/mai-chat/

AI-powered chat to run LLMs on the browser.

- Runs **everything** (models, chat history, and settings) on your machine.
- Multimodel: Qwen 2.5, Llama 3.2, Phi, Gemma, Mistral, and more.
- English and Spanish interface, following the system language (switchable in Settings). The assistant replies in the active language.
- Light and dark themes, following the system by default.
- Manage downloaded models: see which models are stored in the browser and delete them to free disk space and GPU memory.
- Local knowledge (RAG) from files and folders, file attachments, voice dictation and read-aloud.
- Installable as [PWA](https://developer.mozilla.org/en-US/docs/Web/Progressive_web_apps).

<img src="static/img/preview.png" alt="Preview" />

## Requirements

A browser with [WebGPU](https://caniuse.com/webgpu): Chrome or Edge 113+ on desktop, Chrome 121+ on Android, or Safari 26+. The first time you use a model it is downloaded once (hundreds of MB to a few GB) and cached in the browser.

## Built with

- [WebLLM](https://github.com/mlc-ai/web-llm)
- [SvelteKit](https://kit.svelte.dev/)
- [Tailwind CSS](https://tailwindcss.com/) and [daisyUI](https://daisyui.com/)
- [Zod](https://github.com/colinhacks/zod)

## Install dependencies

```sh
bun install
```

## Run on localhost

```sh
bun dev
```

## Type check and build

```sh
bun run check
bun run build
```

Pushing to `main` deploys the build to GitHub Pages.
