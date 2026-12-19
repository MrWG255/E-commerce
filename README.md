# Auto E-commerce

A bilingual demo of an e-commerce automation flow. The current Ad Studio turns a product signal into editable campaign drafts for a social post, short video, SEO blog and product listing. The demo is digital-product first, with examples for an AI meeting-notes service, a creator caption tool and a helpdesk assistant.

All products, numbers, accounts and orders are examples.

## Run it

Requires Python 3.

    python3 server.py

Then open <http://127.0.0.1:8000/ads.html>. `start-demo.bat` starts the same server on Windows.

The static files still work when opened directly, but the local server enables language loading and the optional AI writer.

## Ad Studio

1. Choose a recommended digital offer.
2. Edit the audience, promise, story angle, tone and optional next step.
3. Select **Generate campaign** to create local drafts.
4. Switch between social post, short video, SEO blog and product listing.
5. Edit, copy or save the draft locally.
6. Connect a destination when the message is ready.

The local generator works without credentials. It never publishes, contacts customers or charges anyone. Publishing remains behind the connection and approval steps.

## DeepSeek writer

Open the **Connections** page and add a DeepSeek API key. The local server validates the key against DeepSeek, keeps it in memory for the current run, and never puts it in browser storage. Ad Studio then sends the campaign brief to DeepSeek Flash and receives structured drafts for the social post, short video, SEO blog and product listing.

The first-person option creates a proposed scenario for the ad voice. Review it against real product facts before publishing.

The integration uses DeepSeek's OpenAI-compatible Chat Completions endpoint with bearer authentication and JSON output.

## Pages

- **Overview** — auto-flow status, today's trends, monthly score and recent actions.
- **Trend Radar** — example trend signals and product opportunities.
- **Ad Studio** — digital product picker, campaign brief editor and four draft formats.
- **Connections** — link social accounts and selling platforms, with permission notes.
- **Monthly Data** — revenue, daily trend, order sources, top sellers and insights.

## Language

The site is bilingual in English and simplified Chinese. Every static piece of copy lives in its own language file:

- `lang/en-us.json`
- `lang/zh-cn.json`

The header language switch is remembered in the browser. The Ad Studio campaign catalog and generated local examples also switch language.

## Notes

- Toggle light or dark mode with the moon or sun button in the header.
- On the Monthly Data page, hover or use the arrow keys on the charts, or switch to the number table.
- No third-party frontend libraries are required.
