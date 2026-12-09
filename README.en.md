<div align="center">

<img src="ext/icons/128.png" width="96" height="96" alt="Centinel logo: a shield with a watching eye">

# Centinel

**A Chrome extension against phishing that explains why something is dangerous, signal by signal, the way a SOC analyst would.**

[![Tests](https://github.com/Airamc76/Centinel/actions/workflows/pruebas.yml/badge.svg)](https://github.com/Airamc76/Centinel/actions/workflows/pruebas.yml)
[![Release](https://img.shields.io/github/v/release/Airamc76/Centinel?color=0A5A61)](https://github.com/Airamc76/Centinel/releases/latest)
[![MIT license](https://img.shields.io/badge/license-MIT-0A5A61)](LICENSE)
![Manifest V3](https://img.shields.io/badge/Chrome-Manifest%20V3-0A5A61)
![No API keys](https://img.shields.io/badge/API%20keys-none-0A5A61)

[Español](README.md)

<img src="docs/img/panel.jpg" width="880" alt="Three views of the side panel: a fake sign-in page rated critical with one signal expanded, an analyzed email with recommendations, and the signal list with the button to copy the report">

</div>

> The extension interface and the code comments are in Spanish.

## Features

- **Explains instead of just blocking.** Every signal shows its points, the exact evidence and the MITRE ATT&CK technique.
- **Pages, links and emails.** Reads the message open in Gmail without downloading it; checks SPF, DKIM and DMARC from the original message, pasted text or `.eml` files.
- **One-click case report.** Markdown for the ticket and JSON for tooling, with defanged IOCs and recommended actions for the user and the security team.
- **Private by design.** Analysis runs in the browser. With every option off, nothing leaves your computer. Page and email content is never sent anywhere.
- **No API keys, accounts or paid services.**
- **Honest.** It never claims something is safe, and publishes its metrics and limits.

## Install

Chrome 116 or later. Not yet on the Chrome Web Store.

1. Download the zip from the [latest release](https://github.com/Airamc76/Centinel/releases/latest) and unzip it (or clone the repository).
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and pick the extension folder (`ext/` in the repository).

## Engineering

- Manifest V3, plain JavaScript, no framework, no bundler, no runtime dependencies.
- Minimal permissions (`activeTab`, `scripting`, `sidePanel`, `storage`, `contextMenus`). Broad host access is optional and off by default.
- Pure detector functions, unit tests with Node and end-to-end tests with the extension loaded in Chromium, including hostile inputs.
- Own MIME and HTML parser for emails, so nothing is loaded or executed while reading them.
- [Security review](docs/SEGURIDAD.md) (Spanish) with the findings fixed, the test for each one and the remaining risks. To report a vulnerability, see [SECURITY.md](SECURITY.md).

## Metrics

URL detectors alone, 5,000 phishing URLs and 5,000 legitimate domains not used to choose the rules:

| Alert threshold | Precision | Recall | False positive rate |
|---|---|---|---|
| Low or higher | 98.3% | 8.2% | 0.1% |
| Medium or higher | 99.0% | 4.1% | 0.0% |

Most phishing cannot be spotted from the address alone. With the optional keyless sources (measured on version 0.1.6):

| Sample | Cases | Rules only | With public lists | Lists plus Cloudflare security DNS |
|---|---|---|---|---|
| OpenPhish, very recent phishing | 296 | 3.4% | 4.7% | **86.8%** |
| PhishTank | 600 | 5.8% | 30.3% | **74.7%** |
| Tranco legitimate domains (false alarms) | 1,000 | 0.1% | 0.8% | 0.9% |

These numbers have caveats: lists and DNS filters may be fed by the same sources used to measure them. The full discussion is in the [Spanish README](README.md#métricas). Content and email detection have not been measured against real attacks.

## Known limitations

- Not an antivirus: it does not scan files or open attachments.
- It does not read cross-origin frames or text inside images.
- Email authentication results are read from the header, not re-verified.
- Gmail reading was tested against a replica of its page structure and on a real message in a Spanish-language Gmail account (December 2026); if Gmail changes its structure, it may stop finding the message.
- Not yet tested with a screen reader.

## Tests

```bash
npm test
npm install && npx playwright install chromium
npm run test:navegador
npm run practica      # safe practice pages at http://localhost:4200/
```

Author: **Airam Crespo** · [MIT](LICENSE) license

Built with AI assistance (Claude, by Anthropic), as the commit history shows. Airam set the scope and the privacy and security rules, and reviewed and tested the result.
