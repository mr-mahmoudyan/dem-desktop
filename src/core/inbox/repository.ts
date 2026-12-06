import type { ClarifyInput, InboxItem, InboxListQuery } from './types'

export interface InboxRepository {
  list(query?: InboxListQuery): Promise<InboxItem[]>
  countOpen(): Promise<number>
  captureText(text: string): Promise<InboxItem>
  captureFile(sourcePath: string): Promise<InboxItem>
  clarify(input: ClarifyInput): Promise<InboxItem>
  trash(id: string): Promise<void>
  restore(id: string): Promise<void>
}
