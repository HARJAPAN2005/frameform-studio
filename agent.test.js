import test from 'node:test'
import assert from 'node:assert/strict'
import { requestFor, run, snapshot } from './agent.js'
import { createFalClient } from '@fal-ai/client'
const view = {
  id: 'r1',
  status: 'completed',
  fal: { conversation_id: 'c1', phase: 'finished' },
  artifacts: [],
  pending_inputs: [],
  output_text: 'Done',
}
test('installed alpha exposes streaming, uploads and decisions', () => {
  const c = createFalClient()
  for (const f of [
    c.agent.stream,
    c.agent.responses.answer,
    c.agent.responses.stream,
    c.storage.upload,
  ])
    assert.equal(typeof f, 'function')
})
test('reject blank or oversize input', () => {
  for (const prompt of [' ', 'a'.repeat(2401)])
    assert.throws(() => requestFor({ prompt }))
})
test('refine in conversation with media reference', () => {
  const req = requestFor({
    prompt: 'lighter',
    conversation: 'c1',
    artifact: 'a1',
  })
  assert.equal(req.conversation, 'c1')
  assert.deepEqual(req.input[0].content[1], {
    type: 'fal.input_artifact',
    artifact_id: 'a1',
  })
})
test('new upload supersedes previous artifact', async () => {
  const c = {
    storage: {
      upload: async (f) => {
        assert.equal(f.type, 'image/png')
        return 'https://example.com/file'
      },
    },
    agent: {
      async *stream(req) {
        assert.equal(req.input[0].content[1].type, 'input_image')
        yield view
      },
    },
  }
  for await (const result of run(c, {
    prompt: 'edit',
    photo: 'data:image/png;base64,AAAA',
    artifact: 'a1',
  }))
    assert.equal(result.text, 'Done')
})
test('ignore thumbnail and non-HTTPS media', () => {
  const files = [
    { url: 'https://example.com/thumb', mime_type: 'image/jpeg' },
    { url: 'http://example.com/bad', mime_type: 'video/mp4' },
    { url: 'https://example.com/movie', mime_type: 'video/mp4' },
  ]
  assert.deepEqual(
    snapshot({ ...view, artifacts: [{ id: 'a', media_type: 'video', files }] })
      .media,
    [{ id: 'a', url: files[2].url, video: true }],
  )
})
for (const kind of ['answers', 'approval'])
  test(kind + ' resumes existing response', async () => {
    const calls = []
    const c = {
      agent: {
        responses: {
          answer: async (id, data) => calls.push([id, data.answer.kind]),
          async *stream(id) {
            calls.push(id)
            yield view
          },
        },
      },
    }
    for await (const result of run(c, {
      id: 'r1',
      request: 'q1',
      answer: { kind },
    }))
      assert.equal(result.id, 'r1')
    assert.deepEqual(calls, [['r1', kind], 'r1'])
  })
test('reconnect without creating a new task', async () => {
  const c = {
    agent: {
      responses: {
        async *stream(id) {
          assert.equal(id, 'r1')
          yield view
        },
      },
    },
  }
  for await (const result of run(c, { resume: 'r1' }))
    assert.equal(result.phase, 'finished')
})
test('surface pending input and failed state', () => {
  assert.equal(
    snapshot({ ...view, pending_inputs: [{ id: 'q1' }] }).pending.id,
    'q1',
  )
  assert.ok(snapshot({ ...view, status: 'failed' }).error)
})
import { guided } from './guided.js'
test('actual SDK with in-memory HTTP transport, no network calls', async () => {
  const step = async (input) =>
    (await Array.fromAsync(guided({ key: crypto.randomUUID(), ...input })))[0]
  const first = await step({ prompt: 'Create a studio photo' })
  assert.equal(first.pending.kind, 'clarification')
  const review = await step({
    id: first.id,
    request: first.pending.id,
    answer: {
      kind: 'answers',
      answers: [{ question_id: 'style', selected_option_ids: ['hard'] }],
    },
  })
  assert.equal(review.pending.kind, 'approval')
  for (const decision of ['approve', 'reject']) {
    const result = await step({
      id: review.id,
      request: review.pending.id,
      answer: { kind: 'approval', decision },
    })
    assert.equal(result.phase, decision === 'approve' ? 'running' : 'finished')
  }
  assert.equal((await step({ resume: first.id })).media[0].url, '/product.webp')
})
test('live request asks for review and handles HTTPS video references', () => {
  const req = requestFor({
    prompt: 'shorten this clip',
    reference: 'https://example.org/clip.mp4',
    video: true,
  })
  assert.equal(
    req.fal.generation_settings_overrides.reviewBeforeGenerating,
    true,
  )
  assert.equal(req.input[0].content[1].type, 'input_file')
  assert.throws(() =>
    requestFor({ prompt: 'edit', reference: 'file:///private' }),
  )
})
test('uploaded video uses file content', async () => {
  const c = {
    storage: {
      upload: async (f) => {
        assert.equal(f.type, 'video/mp4')
        return 'https://example.org/video.mp4'
      },
    },
    agent: {
      async *stream(req) {
        assert.equal(req.input[0].content[1].type, 'input_file')
        yield view
      },
    },
  }
  for await (const result of run(c, {
    prompt: 'edit',
    photo: 'data:video/mp4;base64,AAAA',
  }))
    assert.equal(result.text, 'Done')
})
