# AI Reading Notes for Better Notes

Licensed under [AGPL-3.0-only](LICENSE), version 3 only.

[简体中文](README.md) · [Checks and release procedure](RELEASE.md)

Create a child note from a Zotero attachment using your current Better Notes item template. This independent extension requires a compatible Chat Completions service. API usage may incur charges.

## Before you use AI-generated notes

**Use the notes to guide your reading. Rely on the original paper when interpreting or citing it.**

The plugin extracts PDF text, organizes template prompts and inserts the responses into your note. Your chosen AI model generates the summaries, interpretations and evaluations. Their quality depends on the model, the extracted text, the prompts and the available context. The plugin does not independently verify each claim.

Even a convincing answer can omit study conditions, misread data or present an inference as the authors’ conclusion. This version reads extractable text and captions but cannot interpret images directly. **Read the relevant passages and inspect the original figures and tables before relying on a claim, method, number or quotation.**

## First note

1. Use a separate Zotero 11 test profile. Enable Better Notes and verify that an `[Item]` template works. The integration expects getTemplateKeys, getTemplateText and runItemTemplate.
2. Download the XPI from a trusted release or build locally with `python build.py`. In Tools → Plugins → gear → Install Plugin From File, select the XPI. Restart if needed.
3. Open Tools → AI 阅读笔记设置. Enter the HTTPS base URL (or a loopback HTTP service), then the key. Select a model or enter its ID manually. Review consent, save and test. Changing the endpoint clears the key field.
4. Right-click an item → AI 生成阅读笔记. Select a PDF with searchable text and an item template. Confirm any research context, select fields and generate. Compare the editable bullet points with the paper before saving. Saving creates a new child note.
5. If no fields appear, add a heading and an empty paragraph in Better Notes. For scans, run OCR first. For context errors, reduce the direct input limit. Long PDFs can require multiple billed requests.

## Data flow

Model discovery sends credentials to the configured service. Connection testing sends a short test prompt. Generation can transmit the PDF text, title, DOI, abstract, selected field instructions and confirmed research context. No image interpretation or built-in OCR. Only use trusted templates and authorized material. Check provider retention rules. Keys are session-only unless saved via the login manager. Preferences and notes can persist locally and notes may sync. Never include sensitive content in issue reports.

See [review notes](RELEASE.md) for test scope and licensing. No affiliation with Zotero, Better Notes or model vendors.
