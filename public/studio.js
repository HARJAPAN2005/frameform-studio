const $ = (s) => document.querySelector(s)
const prompt = $('textarea'),
  status = $('#status'),
  mode = $('#mode')
const demo = location.hash === '#guided'
const live = demo || (await (await fetch('/mode')).json()).live
$('#guide').onclick = () => {
  location.hash = demo ? '' : 'guided'
  location.reload()
}
if (demo) $('#guide').textContent = 'Exit demo'
const brief = 'Create a studio photo of an orange fragrance bottle'
const db = await new Promise((resolve, reject) => {
  const open = indexedDB.open('frameform', 1)
  open.onupgradeneeded = () =>
    open.result.createObjectStore('chats', { keyPath: 'key' })
  open.onsuccess = () => resolve(open.result)
  open.onerror = () => reject(open.error)
})
const store = () => db.transaction('chats', 'readwrite').objectStore('chats')
const fresh = () => ({ key: crypto.randomUUID(), turns: [], live, demo })
let chat = fresh(),
  photo = '',
  busy = false,
  pass = ''
const samples = ['Product', 'Landscape', 'Portrait']
const edits = [
  'Make the colors warmer and boost contrast',
  'Give the mountains a cool blue tone',
  'Turn this into a black and white portrait',
]
function element(parent, tag, text, cls) {
  const el = document.createElement(tag)
  if (text) el.textContent = text
  if (cls) el.className = cls
  parent.append(el)
  return el
}
function button(parent, text, action) {
  const b = element(parent, 'button', text)
  b.type = 'button'
  b.onclick = action
  return b
}
function info() {
  $('#title').textContent = live ? 'Connect to fal' : 'Local photo editor'
  $('#detail').textContent = live
    ? 'Enter the private studio pass. Prompts and references go to fal and may incur charges. Use a dedicated account.'
    : 'This preview runs in your browser without fal. Try warm, cool, brighter, darker, contrast, vivid, sepia or black and white. Combine edits in one prompt. AI image and video creation require a configured server.'
  $('#pass').hidden = !live
  $('dialog').showModal()
}
mode.onclick = info
if (live && !demo) {
  $('input[type=file]').accept += ',video/mp4,video/webm'
  $('#url').hidden = false
  $('#url').onclick = () => {
    const link = window.prompt('Public HTTPS image or MP4 / WebM URL')
    if (!link) return
    try {
      const u = new URL(link)
      if (u.protocol !== 'https:' || u.username || u.password) throw Error()
      attach(u.href)
    } catch {
      status.textContent = 'Choose a public HTTPS media link.'
    }
  }
}
$('dialog').onclose = () => {
  pass = $('#pass').value || pass
  $('#pass').value = ''
}
if (live) {
  mode.textContent = 'fal Agent'
  mode.className = 'live'
  $('#intro').textContent =
    'Describe an image or video, or attach a photo to refine.'
  $('#type').textContent = 'Image or video · Uses credits'
  prompt.placeholder = 'Describe a scene…'
}
function startGuide() {
  if (!demo) return
  mode.textContent = 'Simulated'
  mode.className = ''
  mode.onclick = () =>
    alert(
      'Scripted SDK responses with sample media. No external calls or charges.',
    )
  $('#intro').textContent =
    'Follow the sample brief. All agent responses and media here are simulated.'
  $('#type').textContent = 'Guided example · No charges'
  $('#add').hidden = true
  $('#ideas').hidden = true
  prompt.value = brief
  prompt.readOnly = true
}
startGuide()
function history() {
  const req = store().getAll()
  req.onsuccess = () => {
    $('nav').replaceChildren()
    for (const c of req.result
      .filter((c) => c.live === live && !!c.demo === demo)
      .sort((a, b) => b.time - a.time)) {
      const b = button($('nav'), c.turns[0].prompt, () => select(c))
      if (c.key === chat.key) b.className = 'selected'
    }
  }
}
function save() {
  chat.time = Date.now()
  store().put(chat).onerror = () =>
    (status.textContent = 'Could not save this chat. Check browser storage.')
  history()
}
function attach(url = '') {
  photo = url
  const box = $('#attachment')
  box.replaceChildren()
  if (photo) {
    if (photo.startsWith('https:'))
      element(box, 'span', new URL(photo).hostname)
    else
      element(box, photo.startsWith('data:video') ? 'video' : 'img').src = photo
    button(box, 'Remove', () => attach())
  }
}
function select(c) {
  if (busy) return
  chat = c
  attach()
  prompt.value = ''
  status.textContent = ''
  if (matchMedia('(max-width:760px)').matches)
    document.body.classList.remove('closed')
  render()
  if (!c.turns.length) startGuide()
  history()
  window.scrollTo(0, document.body.scrollHeight)
}
$('#toggle').onclick = () => document.body.classList.toggle('closed')
$('main').addEventListener('click', (e) => {
  if (e.target !== $('#toggle') && matchMedia('(max-width:760px)').matches)
    document.body.classList.remove('closed')
})
$('#new').onclick = () => select(fresh())
$('#delete').onclick = () => {
  if (
    !busy &&
    chat.turns.length &&
    confirm('Delete this chat from this browser?')
  ) {
    store().delete(chat.key)
    select(fresh())
  }
}
async function canvas(url, sample, filter = 'none') {
  const img = new Image()
  img.src = url
  await img.decode()
  const c = document.createElement('canvas')
  const width = sample == null ? img.width : img.width / 3
  const scale = Math.min(1, 1600 / Math.max(width, img.height))
  c.width = width * scale
  c.height = img.height * scale
  const ctx = c.getContext('2d')
  ctx.filter = filter
  ctx.drawImage(
    img,
    (sample || 0) * width,
    0,
    width,
    img.height,
    0,
    0,
    c.width,
    c.height,
  )
  return c.toDataURL('image/webp', 0.93)
}
samples.forEach((name, i) => {
  const b = button($('.grid'), '', async () => {
    if (busy) return
    attach(await canvas('/examples.webp', i))
    prompt.value = edits[i]
    prompt.focus()
  })
  element(b, 'span')
  element(b, 'strong', name)
})
const upload = $('input[type=file]')
$('#add').onclick = () => upload.click()
upload.onchange = async () => {
  const file = upload.files[0]
  if (!file) return
  upload.value = ''
  if (live && ['video/mp4', 'video/webm'].includes(file.type)) {
    if (file.size > 12000000) {
      status.textContent = 'Choose a video under 12 MB.'
      return
    }
    const reader = new FileReader()
    reader.onload = () => attach(reader.result)
    reader.readAsDataURL(file)
    return
  }
  if (file.size > 4000000 || !/^image\/(png|jpeg|webp)$/.test(file.type)) {
    status.textContent = 'Choose a PNG, JPEG or WebP up to 4 MB.'
    return
  }
  const url = URL.createObjectURL(file)
  try {
    attach(await canvas(url))
    status.textContent = ''
    prompt.focus()
  } catch {
    status.textContent = 'Cannot read this photo.'
  } finally {
    URL.revokeObjectURL(url)
  }
}
const filters = [
  [/warm|sunset|golden/i, 'sepia(32%) saturate(135%)'],
  [/cool|blue/i, 'sepia(28%) hue-rotate(165deg) saturate(120%)'],
  [/black (and|&) white|monochrome|gr[ae]y/i, 'grayscale(1)'],
  [/bright|lighter/i, 'brightness(1.2)'],
  [/dark/i, 'brightness(.72)'],
  [/contrast/i, 'contrast(1.25)'],
  [/vivid|vibrant/i, 'saturate(1.55)'],
  [/sepia/i, 'sepia(.85)'],
]
function ask(box, t) {
  const p = t.pending
  element(box, 'p', p.prompt)
  const send = (answer) =>
    submit({ id: t.id, request: p.id, answer, key: crypto.randomUUID() }, t)
  if (p.kind === 'approval') {
    for (const decision of p.accepted_answers)
      button(box, decision, () => send({ kind: 'approval', decision }))
    return
  }
  const getters = p.questions.map((q) => {
    element(box, 'strong', q.text)
    const inputs = q.options.map((o) => {
      const label = element(box, 'label')
      const input = element(label, 'input')
      input.type = q.multiple ? 'checkbox' : 'radio'
      input.value = o.id
      input.name = q.id
      label.append(o.label)
      return input
    })
    const extra = q.allow_text ? element(box, 'input') : null
    if (extra) {
      extra.type = 'text'
      extra.maxLength = 2000
      extra.placeholder = 'Your answer'
    }
    return () => ({
      question_id: q.id,
      selected_option_ids: inputs.filter((x) => x.checked).map((x) => x.value),
      text: extra?.value.trim() || undefined,
    })
  })
  button(box, 'Continue', () => {
    const answers = getters.map((fn) => fn())
    if (answers.some((a) => !a.text && !a.selected_option_ids.length)) {
      status.textContent = 'Answer each question first.'
      return
    }
    send({ kind: 'answers', answers })
  })
}
function render() {
  $('#thread').replaceChildren()
  $('#welcome').hidden = $('#ideas').hidden = !!chat.turns.length
  for (const t of chat.turns) {
    const user = element($('#thread'), 'article', t.prompt, 'user')
    if (t.photo)
      element(
        user,
        t.photo.startsWith('data:video') ? 'video' : 'img',
        null,
        'thumb',
      ).src = t.photo
    if (t.reference)
      element(user, 'small', ' · ' + new URL(t.reference).hostname)
    const box = element($('#thread'), 'article', t.text)
    for (const m of t.media || []) {
      const el = element(box, m.video ? 'video' : 'img')
      if (m.video) el.controls = true
      el.src = m.url
      el.onerror = () => {
        el.replaceWith('Media unavailable or expired.')
      }
      const link = element(box, 'a', live ? 'Open original ↗' : 'Download')
      link.href = m.url
      if (live) {
        link.target = '_blank'
        link.rel = 'noopener noreferrer'
      } else link.download = 'frameform.webp'
      if (!demo)
        button(box, 'Refine', () => {
          if (busy) return
          if (live) {
            attach()
            chat.artifact = m.id
          } else attach(m.url)
          prompt.focus()
          status.textContent = 'Describe the change you want.'
        })
    }
    if (t.cost?.settled != null)
      element(box, 'p', 'Settled · $' + Number(t.cost.settled).toFixed(4))
    else if (t.cost?.estimated != null)
      element(box, 'p', 'Estimate · $' + Number(t.cost.estimated).toFixed(4))
    if (t.error) element(box, 'p', t.error)
    if (t === chat.turns.at(-1) && !busy) {
      if (t.retryAnswer)
        button(box, 'Retry same answer', () => submit(t.retryAnswer, t))
      else if (t.pending) ask(box, t)
      if (live && t.id && !t.pending && t.phase !== 'finished')
        button(box, 'Reconnect', () => submit({ resume: t.id, key: t.key }, t))
      else if (live && !t.id) button(box, 'Retry request', () => submit(t, t))
    }
  }
  if (demo) {
    $('#ideas').hidden = true
    $('#composer').hidden = !!chat.turns.length
  }
  $('#send').disabled = busy || !!chat.turns.at(-1)?.pending
  $('#add').disabled = busy
  prompt.disabled = busy
}
async function stream(body, t) {
  const res = await fetch(demo ? '/guided' : '/run', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + pass,
    },
    body: JSON.stringify(body),
  })
  if (!res.ok) {
    if (res.status === 403) pass = ''
    throw Error(
      res.status === 429
        ? 'Studio busy. Retry shortly.'
        : res.status === 403
          ? 'Check your studio pass.'
          : 'Request failed. Check your connection or reference.',
    )
  }
  let buffer = '',
    seen = false
  for await (const chunk of res.body.pipeThrough(new TextDecoderStream())) {
    buffer += chunk
    const lines = buffer.split('\n')
    buffer = lines.pop()
    for (const line of lines) {
      const event = JSON.parse(line)
      if (event.error && !event.id) throw Error(event.error)
      if (!seen) {
        t.pending = null
        seen = true
      }
      if (!event.retrySubmission) delete t.retryAnswer
      Object.assign(t, event)
      t.pending = event.pending
      chat.conversation = event.conversation
      if (event.media.length) chat.artifact = event.media.at(-1).id
      else if (t.photo || t.reference) delete chat.artifact
      status.textContent =
        event.phase === 'queued'
          ? 'Queued…'
          : event.operations?.length
            ? 'Generation · ' + event.operations.join(', ')
            : 'Working with fal…'
      render()
      if (!t.saved) {
        t.saved = true
        save()
      }
    }
  }
  if (demo && t.phase === 'running') return
  if (!seen || (!t.pending && t.phase !== 'finished' && !t.error))
    throw Error('Stream interrupted. Reconnect to check progress.')
}
async function submit(body, t) {
  if (busy) return
  if (live && !demo && !pass) {
    info()
    return
  }
  busy = true
  if (!t) {
    t = { ...body }
    chat.turns.push(t)
    attach()
    prompt.value = ''
  }
  if (body.answer) t.retryAnswer = body
  t.error = null
  status.textContent = 'Starting…'
  render()
  save()
  try {
    if (live) await stream(body, t)
    else {
      const filter = filters
        .filter(([re]) => re.test(body.prompt))
        .map((pair) => pair[1])
        .join(' ')
      t.media = [{ url: await canvas(body.photo, null, filter) }]
      t.text =
        'Local edit · ' +
        filter.replaceAll(/\([^)]*\)/g, '').replaceAll(' ', ' + ')
    }
  } catch (e) {
    t.error = e.message
  } finally {
    busy = false
    status.textContent = ''
    render()
    save()
    requestAnimationFrame(() => window.scrollTo(0, document.body.scrollHeight))
  }
}
$('form').onsubmit = (e) => {
  e.preventDefault()
  const text = prompt.value.trim()
  if (!text || busy || chat.turns.at(-1)?.pending) return
  const source =
    photo || (!live && chat.turns.at(-1)?.media?.[0]?.url) || undefined
  if (!live && !source) {
    status.textContent = 'Local preview needs a sample or uploaded photo.'
    return
  }
  if (!live && !filters.some(([re]) => re.test(text))) {
    status.textContent =
      'Local edits support warm, cool, brighter, darker, contrast, vivid, sepia and black and white.'
    return
  }
  submit({
    key: crypto.randomUUID(),
    prompt: text,
    photo: source?.startsWith('https:') ? undefined : source,
    reference: source?.startsWith('https:') ? source : undefined,
    video: /\.(mp4|webm)(\?|$)/i.test(source?.slice(0, 2048) || ''),
    conversation: chat.conversation,
    artifact: chat.artifact,
  })
}
prompt.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault()
    $('#composer').requestSubmit()
  }
}
history()
