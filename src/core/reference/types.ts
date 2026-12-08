export interface NoteRow {
  id: string
  title: string
  preview: string
  folderId: string | null
  projectId: string | null
  projectTitle: string | null
  pinned: boolean
  tags: string[]
  attachmentCount: number
  updatedAt: number // Unix ms UTC
}

export interface Attachment {
  id: string
  fileName: string
  fileMime: string
  fileSize: number
}

export type NoteDetail = NoteRow & { body: string; attachments: Attachment[] }

export interface Folder {
  id: string
  name: string
  noteCount: number
}

export interface TagCount {
  tag: string
  count: number
}

export type Scope =
  | { kind: 'all' }
  | { kind: 'pinned' }
  | { kind: 'folder'; value: string }
  | { kind: 'tag'; value: string }

export interface NoteQuery {
  scope?: Scope
  search?: string
}

/** Full replace of the editor's fields. */
export interface NoteEdit {
  title: string
  body: string
  folderId: string | null
  projectId: string | null
  pinned: boolean
  tags: string[]
}