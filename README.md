# Frameform Studio

## V1 · shipped scope
1. Prompt to image or video using the fal Agent SDK. The server streams snapshots, presents questions and waits for explicit approval decisions. Live mode needs credentials and credits. Paid generation is unverified.
2. Refine a result in its conversation or upload a PNG, JPEG or WebP up to 4 MB. Live mode also accepts MP4 and WebM files up to 12 MB and public HTTPS image or video links. Use a .webm or .mp4 URL for video. View image and video outputs inline and open original media.
3. Save chats in this browser, reopen them and reconnect to an interrupted response by ID.
4. Local preview lets anyone try a real photo edit without a login or credits. This is a separate Canvas filter path with a limited vocabulary. It cannot generate new subjects or video.

5. [Try the guided agent demo](https://frameform-studio.onrender.com/#guided) without signing in. Send the fixed brief, choose lighting, approve the sample, then reconnect. The real SDK processes scripted HTTP responses in memory. No model runs and the result is a preloaded photograph. [Local editor](https://frameform-studio.onrender.com) offers a separate free workflow.

## V2 · next in order
1. Summarise spending across chats so creators can decide whether to iterate.
2. Save originals to user-owned storage so expired fal links do not break projects.
3. Add per-user sessions and budgets so a team can share a deployment without sharing account access.
4. Add reusable presets to speed up repeat campaigns.

Read [the one-page rationale](WRITEUP.md).

## Run
Use Node 24 and npm. No build step or database service is required.

    npm ci
    npm test
    npm start

Open http://localhost:3000. Choose Landscape, send the suggested edit, type “brighter with more contrast”, then try Refine on an earlier output. Local keywords include warm, cool, bright, dark, contrast, vivid, sepia and monochrome. Use a current Chromium browser with Canvas filters and IndexedDB. Local mode does not contact fal.

## Enable live generation
Use a dedicated fal account with credits and an AGENT permission key. Review [the SDK guide](https://fal.ai/docs/documentation/agent/sdk/quickstart) and configure spending controls first. Set both environment variables on the server through your hosting dashboard or a local, untracked .env file.

- FAL_KEY — fal credential, server only
- STUDIO_PASS — private random passphrase of at least 16 characters, separate from the fal key
- PORT — optional, defaults to 3000

For a local .env run node --env-file=.env server.js. For Render choose a Node web service, Node 24, npm ci and npm start. Leave both secrets unset for the public preview. Never put them in the repository. Live mode is for a single trusted operator over HTTPS or localhost. Anyone with the pass can spend credits and use the associated account. There is no tenant isolation. The pass is kept in page memory only.

Click fal Agent, enter the studio pass and request “Generate one studio photo of a cobalt ceramic mug on sand.” Answer any questions and check the media. Refine with “Keep the framing and make the mug coral.” Verify the second result, reopen the chat and inspect costs in fal. A video request can cost more. Closing the page stops observation and may leave a billable job running. Reconnect before retrying.

## Design and limits
Vanilla browser JavaScript keeps the UI small. server.js serves an allowlist of assets and a single authenticated NDJSON endpoint. agent.js maps user input, streamed SDK views and artifact IDs. The client displays costs when provided. Live requests enable reviewBeforeGenerating. A separate /guided route uses guided.js to inject a local fetch implementation into a credential-free test client. This route can never select the live client. The client stores prompts, reference files or URLs and media URLs in IndexedDB. Delete current chat removes only the browser copy. Live uploads go to fal storage and URLs may expire. Save important outputs separately. The alpha SDK is pinned. If upload permission fails, check the account permissions and test text-only generation first.

## Verification
npm test exercises the installed SDK surface and adapter with fixtures. Browser checks covered sample edits, export and re-upload, saved history at desktop and phone widths, and simulated clarification, approval and reconnect events. The test suite also runs the installed SDK against an in-memory transport through clarification, approval, rejection and recovery. No paid fal call was made. The example sheet is AI-generated artwork, separate from the SDK tests.
