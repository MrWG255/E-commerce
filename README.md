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
3. Select **Generate campaign** to create drafts with the connected writer or view local examples.
4. Switch between social post, short video, SEO blog and product listing.
5. Edit, copy or save the draft locally.
6. Connect a destination when the message is ready.

Without a connection, the post and blog are labeled examples for the selected product and voice. The local video and listing can use your edited brief. The demo never publishes or contacts customers.

## DeepSeek writer

Open the **Connections** page and add a DeepSeek API key. The local server validates the key against DeepSeek, keeps it in memory for the current run, and never puts it in browser storage. Ad Studio then sends the campaign brief to DeepSeek Flash and receives structured drafts for the social post, short video, SEO blog and product listing.

The brief gives DeepSeek context for what the product can do. The prompt asks for original post and blog titles and bodies without the supplied wording, product name, audience label or offer. Only the video and listing may include the name and offer.

**First-person scenario** asks for an imagined experience with a specific task, an initial attempt, a revision and a point that needs human judgment. **Brand voice** walks the reader through a task in the second person. The post and blog should use different examples. Review the details before sharing and keep imagined experiences clearly hypothetical.

The server checks post and blog text for repeated fields, longer matching phrases, some distinctive names and codes, links and a first-person marker when requested. These checks can miss paraphrases and flag coincidental matches. A rejected response leaves the editor unchanged. Generating again makes a new request to DeepSeek.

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
