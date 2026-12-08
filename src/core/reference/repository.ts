import type { Folder, NoteDetail, NoteEdit, NoteQuery, NoteRow, TagCount, Attachment } from './types'

export interface ReferenceRepository {
  list(query?: NoteQuery): Promise<NoteRow[]>
  get(id: string): Promise<NoteDetail>
  create(edit: NoteEdit): Promise<NoteDetail>
  update(id: string, edit: NoteEdit): Promise<NoteDetail>
  trash(id: string): Promise<void>
  folders(): Promise<Folder[]>
  createFolder(name: string): Promise<Folder>
  renameFolder(id: string, name: string): Promise<void>
  deleteFolder(id: string): Promise<void>
  tags(): Promise<TagCount[]>
  attach(noteId: string, sourcePath: string): Promise<Attachment>
  detach(attachmentId: string): Promise<void>
}