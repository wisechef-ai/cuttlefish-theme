// The unit tests' host: the acceptance fakes, re-exported.
import { flush, makeCtx } from '../acceptance/fake/harness.mjs' // installs the fake DOM, the Worker and the SDK loader
import { document, dom, setReducedMotion } from '../acceptance/fake/dom.mjs'
import { workers } from '../acceptance/fake/worker.mjs'
import * as sdk from '../acceptance/fake/sdk.mjs'

globalThis.__fakeSdk = sdk

export { document, dom, flush, makeCtx, sdk, setReducedMotion, workers }
export { expand } from '../acceptance/fake/react.mjs'
