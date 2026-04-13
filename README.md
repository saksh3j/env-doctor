# 🩺 env-doctor

**Stop env bugs before they reach production.**

[![npm version](https://img.shields.io/npm/v/env-doctor.svg)](https://www.npmjs.com/package/env-doctor)
[![npm downloads](https://img.shields.io/npm/dm/env-doctor.svg)](https://www.npmjs.com/package/env-doctor)
[![license](https://img.shields.io/npm/l/env-doctor.svg)](./LICENSE)

> Most production issues aren’t code bugs.
> They’re misconfigured environment variables.

`env-doctor` is a fast, developer-first CLI + API that scans your project, validates `.env` usage, and catches silent configuration bugs before they break your app.

---

## 🔥 Why Developers Install This

You’ve seen this before:

* App works locally ✅
* Deploy fails ❌
* Root cause → missing or wrong env variable 😵

`env-doctor` fixes that.

It scans your code + `.env` and tells you exactly what’s broken — instantly.

---

## ⚡ Features

* 🔍 Detect missing env variables (used but not defined)
* 🧹 Find unused variables cluttering your `.env`
* 📦 Scan `process.env.*` usage across your codebase
* ⚡ Generate `.env.example` automatically
* 🛠 CI mode (`--ci`) to fail builds early
* 📊 JSON output for automation (`--json`)
* 🔐 Secret detection (API keys, tokens, passwords)
* 🧠 Clean CLI output with actionable suggestions
* 🪶 Lightweight, fast, zero nonsense

---

## 📦 Installation

```bash
npm install env-doctor
```

---

## ⚡ Usage

### Run a scan

```bash
npx env-doctor
```

### CI mode (fail build on errors)

```bash
npx env-doctor --ci
```

### JSON output (for pipelines/tools)

```bash
npx env-doctor --json
```

### Generate `.env.example`

```bash
npx env-doctor --generate-example
```

### Scan custom path

```bash
npx env-doctor --path ./apps/web
```

---

## 🧪 Example Output

```text
🩺 Env Doctor Report
────────────────────
✔ Valid: 5
❌ Missing: 2
⚠️ Unused: 1

Missing
- DATABASE_URL
- API_KEY

Unused
- LEGACY_TOKEN

Suggestions
- Add DATABASE_URL=<value> to your .env
- Add API_KEY=<value> to your .env
- Remove LEGACY_TOKEN if not needed
```

---

## 🎯 Why Use env-doctor?

* 🚫 Prevent production crashes caused by env issues
* ⏱ Save hours of debugging
* 🧹 Keep config clean and maintainable
* 👥 Help teams onboard faster
* 🚀 Improve CI reliability

If your project uses `.env`, you need this.

---

## 🛠 API Usage

```ts
import { validateProject, formatReport } from "env-doctor";

const result = validateProject(process.cwd());

console.log(formatReport(result, { fix: true }));
```

---

## 💡 Pro Tip

Run `env-doctor` in CI:

```bash
npx env-doctor --ci
```

Catch config issues **before deploy**, not after.

---

## 🤝 Contributing

PRs, ideas, and improvements are welcome.

Focus areas:

* detection accuracy
* framework presets
* CLI UX
* performance

---

## 👨‍💻 Author

Built by:

* **saksh3j**
* **saksham jain**

Follow and explore more work:

* GitHub: saksham jain github
* LinkedIn: saksham jain linkedin

---

## 🔍 About

This project is part of a growing collection of **developer-first tools** built by **saksham jain**.

If you're exploring:

* saksh3j npm packages
* saksham jain developer tools
* saksham 424 open source

then `env-doctor` is designed to be a tool you’ll actually use daily.
