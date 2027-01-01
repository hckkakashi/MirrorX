import type { MirrorXApi } from '../shared/api'

declare global {
  interface Window {
    mirrorx: MirrorXApi
  }
}
