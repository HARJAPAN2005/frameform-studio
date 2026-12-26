// Exercise the installed SDK with a deterministic in-memory HTTP transport.
// Never hand this client a credential, a live URL or a user upload.
import { createFalClient } from '@fal-ai/client'
import { run } from './agent.js'
const question = {
  id: 'lighting',
  kind: 'clarification',
  prompt: 'Choose the lighting for your perfume campaign.',
  questions: [
    {
      id: 'style',
      multiple: false,
      allow_text: false,
      text: 'Lighting',
      options: [
        { id: 'soft', label: 'Soft daylight' },
        { id: 'hard', label: 'Hard shadows' },
      ],
    },
  ],
}
const approval = {
  id: 'review',
  kind: 'approval',
  prompt: 'Show the sample image? This guided demo costs nothing.',
  target: { item_id: 'plan', revision: 1 },
  accepted_answers: ['approve', 'reject'],
}
export async function* guided(body) {
  const rejected = body.answer?.decision === 'reject'
  const paused = body.answer?.decision === 'approve'
  const pending =
    body.resume || rejected || paused ? null : body.answer ? approval : question
  const output = []
  const message = paused
    ? 'Simulated connection drop. Click Reconnect to retrieve the sample.'
    : rejected
      ? 'Request declined. No generation started.'
      : body.resume
        ? 'Sample photograph · preloaded for this walkthrough.'
        : ''
  if (message)
    output.push({
      id: 'msg',
      type: 'message',
      role: 'assistant',
      status: 'completed',
      content: [{ type: 'output_text', text: message, annotations: [] }],
    })
  if (pending)
    output.push({ ...pending, type: 'fal.input_request', status: 'pending' })
  if (body.resume)
    output.push({
      id: 'sample',
      type: 'fal.artifact',
      kind: 'media',
      media_type: 'image',
      revision: 1,
      files: [
        {
          url: 'https://sample.invalid/product.webp',
          mime_type: 'image/webp',
          role: 'primary',
        },
      ],
    })
  const envelope = {
    id: 'demo',
    status: pending || paused ? 'in_progress' : 'completed',
    output,
    error: null,
    usage: null,
    fal: {
      conversation_id: 'example',
      phase: pending ? 'waiting_for_input' : paused ? 'running' : 'finished',
      sequence_number: body.resume ? 4 : paused ? 3 : body.answer ? 2 : 1,
      pending_input_ids: pending ? [pending.id] : [],
      final_artifact_ids: body.resume ? ['sample'] : [],
    },
  }
  const client = createFalClient({
    credentials: 'local-fixture',
    fetch: async () => Response.json(envelope),
  })
  for await (const event of run(client, {
    ...body,
    photo: null,
    image: null,
  })) {
    for (const m of event.media) m.url = '/product.webp'
    yield event
    if (paused) break
  }
}
