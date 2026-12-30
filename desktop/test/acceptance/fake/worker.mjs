// ACCEPTANCE CONTRACT — a FAKE Worker: it records every drawing job and answers with a tiny blob.
// Object URLs are counted too, so a test can say "dispose gave everything back".
export const workers = { made: [], auto: true, urls: new Set() }

export function installWorker() {
  globalThis.Worker = class {
    constructor() { this.jobs = []; this.live = true; workers.made.push(this) }
    postMessage(job) { this.jobs.push(job); if (workers.auto) queueMicrotask(() => this.answer(job)) }
    answer(job, data = { blob: new Blob([String(job.id)]) }) { if (this.live) this.onmessage?.({ data: { id: job.id, ...data } }) }
    terminate() { this.live = false }
  }
  const make = URL.createObjectURL.bind(URL), drop = URL.revokeObjectURL.bind(URL)
  URL.createObjectURL = blob => { const url = make(blob); workers.urls.add(url); return url }
  URL.revokeObjectURL = url => { workers.urls.delete(url); drop(url) }
}
