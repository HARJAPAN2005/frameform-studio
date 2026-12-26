export function requestFor({
  prompt,
  conversation,
  artifact,
  image,
  reference,
  video,
}) {
  if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2400)
    throw Error('Use a prompt of 1–2400 characters.')
  const content = [{ type: 'input_text', text: prompt.trim() }]
  if (reference) {
    const url = new URL(reference)
    if (url.protocol !== 'https:' || url.username || url.password)
      throw Error('Use an HTTPS link')
    content.push(
      video
        ? { type: 'input_file', file_url: url.href }
        : { type: 'input_image', image_url: url.href },
    )
  } else if (image) content.push({ type: 'input_image', image_url: image })
  else if (artifact)
    content.push({ type: 'fal.input_artifact', artifact_id: artifact })
  return {
    input: [{ role: 'user', content }],
    ...(conversation && { conversation }),
    fal: {
      on_ambiguity: 'ask',
      generation_settings_overrides: { reviewBeforeGenerating: true },
    },
  }
}

export function snapshot(r) {
  const media = []
  for (const a of r.final_artifacts?.length ? r.final_artifacts : r.artifacts) {
    const files = (a.files || []).filter(
      (f) =>
        /^https:\/\//.test(f.url) &&
        /^(image|video)\//.test(f.mime_type) &&
        (!a.media_type || f.mime_type.startsWith(a.media_type + '/')),
    )
    const file =
      files.find((f) => ['primary', 'original', 'output'].includes(f.role)) ||
      files[0]
    if (file)
      media.push({
        id: a.id,
        url: file.url,
        video: file.mime_type.startsWith('video/'),
      })
  }
  return {
    id: r.id,
    conversation: r.fal.conversation_id,
    phase: r.fal.phase,
    text:
      r.output_text ||
      r.output
        ?.flatMap((o) => o.content || [])
        .map((p) => p.fallback_text)
        .filter(Boolean)
        .join('\n') ||
      '',
    retrySubmission: !!r.fal.pending_submission,
    cost: r.usage?.cost,
    operations: r.output
      ?.filter((o) => o.type === 'fal.operation')
      .map((o) => o.status),
    media,
    pending: r.pending_inputs[0],
    error:
      r.error ||
      r.fal.pending_submission ||
      ['failed', 'incomplete', 'cancelled'].includes(r.status)
        ? 'The run stopped. Check the fal dashboard before retrying.'
        : null,
  }
}

export async function* run(client, body, signal) {
  const agent = client.agent
  const options = { signal, timeoutMs: 300000, idempotencyKey: body.key }
  let stream
  if (body.answer) {
    await agent.responses.answer(
      body.id,
      { input_request_id: body.request, answer: body.answer },
      options,
    )
    stream = agent.responses.stream(body.id, { signal, timeoutMs: 300000 })
  } else if (body.resume) {
    stream = agent.responses.stream(body.resume, { signal, timeoutMs: 300000 })
  } else {
    let image,
      reference = body.reference,
      video = body.video
    if (body.photo) {
      const movie = /^data:video\/(mp4|webm);base64,([A-Za-z0-9+/=]+)$/.exec(
        body.photo,
      )
      const match =
        /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(
          body.photo,
        )
      if (movie) {
        reference = await client.storage.upload(
          new File([Buffer.from(movie[2], 'base64')], 'reference.' + movie[1], {
            type: 'video/' + movie[1],
          }),
        )
        video = true
      } else {
        if (!match) throw Error('Invalid photo')
        const file = new File(
          [Buffer.from(match[2], 'base64')],
          'reference.' + match[1],
          { type: 'image/' + match[1] },
        )
        image = await client.storage.upload(file)
      }
    }
    stream = agent.stream(
      requestFor({ ...body, image, reference, video }),
      options,
    )
  }
  for await (const r of stream) yield snapshot(r)
}
