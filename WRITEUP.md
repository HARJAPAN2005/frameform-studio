# Frameform Studio
Harjapan Singh Bhatia · Product Engineering

## V1 · From a brief to a second draft
I chose prompt-based image and video requests, inline progress and results, questions, explicit approvals, photo references, follow-up edits and browser history. A separate local editor supports a credit-free walkthrough. The fal path is implemented but has not been tested with paid generation.

## V2 · In priority order
1. Show the estimated price before a run and the final cost afterwards so users can budget for another draft.
2. Archive selected originals so a creator can return after a temporary media link expires.
3. Separate accounts and budgets so multiple creators can work privately.
4. Add video references and saved recipes so teams can repeat a successful look.

## The decision that shaped the interface
A creator may know what looks wrong before they know how to describe the final image. I designed for someone who wants to try a cooler mountain scene, compare it with a brighter version and go back to the first composition. A sample fills in a prompt and attaches a reference in one click. Each result keeps its own Refine action so the next instruction can target an earlier version.

## Where I spent the time
I prioritised keeping the conversation intact when the agent asks a question or the network drops. The client records a response ID as soon as it arrives. Reconnect observes that same run, reducing the risk of a second charge. Browser storage avoids an account setup step, at the cost of device-specific history. I deferred model menus because the first decision should be what to create.

## What testing taught me
A dropped stream and a failed generation look similar on screen but need different actions. I simulated the disconnect after an approval and checked that the browser requested the existing response. I also tested real local edits, export, re-upload and chat restoration. The next validation is a funded prompt and follow-up edit to confirm media delivery, latency and cost.
