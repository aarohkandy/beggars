# beggars

A small chat page that lets someone use Claude on your Anthropic API key without access to your account. The key stays on the server. A monthly spend limit on the key's workspace caps what the page can cost you.

## Set it up

1. **Make a workspace with a spend limit.** In the [Claude Console](https://platform.claude.com/settings/workspaces), create a workspace for this page. Open [Spend limits](https://platform.claude.com/spending/spend-limits), pick that workspace under **Workspace limits**, and set a **Monthly spend limit**.
2. **Create an API key scoped to that workspace.** The limit applies to the workspace, so the key has to belong to it.
3. **Deploy on Vercel.** Import this repository at [vercel.com/new](https://vercel.com/new) and keep the framework preset as **Other**. Add an environment variable named `ANTHROPIC_API_KEY` that holds the key, then deploy.
4. **Share the Vercel URL.** Anyone who has the URL can chat until the workspace reaches its limit. After that the page shows the API's limit message until the month resets.

To cut someone off, delete the key in the Console or remove the environment variable in Vercel and redeploy.

## How it works

| File | Job |
|---|---|
| `public/index.html` | The whole page. Chats are saved in the visitor's browser and nowhere else. |
| `api/chat.js` | The only server code. It holds the key, checks each request, and streams Claude's reply. |
| `vercel.json` | Lets the Stop button cancel the request, so a stopped reply stops costing tokens. |
| `dev.mjs` | Runs the same page and function on your own machine. |

The page offers Opus 5.5, Sonnet 5.5, and Haiku 5.5. To change that, edit the `MODELS` list at the top of `api/chat.js`.

## Run it locally

```bash
npm install
ANTHROPIC_API_KEY=your-key npm run dev
```

Then open http://localhost:3000.
