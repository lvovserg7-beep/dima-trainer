import type { PhraseKey } from './audio'
import type { ChildId } from './shared'

export const children: Record<ChildId, { name: string; phrase: PhraseKey; picture: string; background: string; girl: boolean }> = {
  dima: { name: 'Дима', phrase: 'childDima', picture: 'images/child-dima.svg', background: 'bg-[#e3eefb]', girl: false },
  veronika: { name: 'Вероника', phrase: 'childVeronika', picture: 'images/child-veronika.svg', background: 'bg-[#f6e6f2]', girl: true },
}
export const childIds = Object.keys(children) as ChildId[]
