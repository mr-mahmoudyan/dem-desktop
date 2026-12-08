import { invoke } from '@tauri-apps/api/core'
import type { ReferenceRepository } from '@/core/reference/repository'
import type { Attachment, Folder, NoteDetail, NoteEdit, NoteQuery, NoteRow, TagCount } from '@/core/reference/types'

export const referenceRepository: ReferenceRepository = {
  list: (query: NoteQuery = {}) => invoke<NoteRow[]>('note_list', { query }),
  get: (id) => invoke<NoteDetail>('note_get', { id }),
  create: (edit: NoteEdit) => invoke<NoteDetail>('note_create', { edit }),
  update: (id, edit: NoteEdit) => invoke<NoteDetail>('note_update', { id, edit }),
  trash: (id) => invoke<void>('note_trash', { id }),
  folders: () => invoke<Folder[]>('folder_list'),
  createFolder: (name) => invoke<Folder>('folder_create', { name }),
  renameFolder: (id, name) => invoke<void>('folder_rename', { id, name }),
  deleteFolder: (id) => invoke<void>('folder_delete', { id }),
  tags: () => invoke<TagCount[]>('tag_list'),
  attach: (noteId, sourcePath) => invoke<Attachment>('note_attach', { noteId, sourcePath }),
  detach: (attachmentId) => invoke<void>('note_detach', { attachmentId }),
}